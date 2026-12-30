/** Draws a head with WebGL. Give it a canvas; it hands back finished pictures. */
import { locks } from "./locks";
import { HeadModel, stride, type Figure, type Mesh } from "./model";
import { depthFragment, fragment, vertex } from "./shaders";

export type Cut = {
  /** Lengths on top, at the sides and at the back; how high the sides are cut; in head units (about 2.5 cm). */
  cut: [number, number, number, number];
  /** Back or forward, across, where the part is, and how much it stands up. */
  comb: [number, number, number, number];
  /** Swept past the ears, weight, and how wavy. */
  flow?: [number, number, number];
  /** Curl, locks, and how fine the hairs are. */
  curl?: [number, number, number];
  /** One of the worn hairpieces, for long hair. */
  piece?: string;
};
export type Beard = {
  length: [cheeks: number, chin: number, lip: number, low: number];
  shadow: number;
};
export type Drawn = Figure & {
  tone: string;
  dark: boolean;
  eye: string;
  hair: Cut | null;
  hairColor: string;
  /** Share of grey hairs, and the hairline: receding, temples, crown, sideburns. */
  grey: number;
  line: [number, number, number, number];
  beard: Beard;
  brow: string;
  wears: "suit" | "sweater";
  cloth: string;
  trim: string;
  glasses?: string;
};
export type View = { width: number; height: number; turn?: number; tilt?: number; close?: number };

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = (a: V3): V3 => {
    const l = Math.hypot(...a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  cross = (a: V3, b: V3): V3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  times = (a: number[], b: number[]) => {
    const o: number[] = [];
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        o.push(
          a[r] * b[c * 4] +
            a[4 + r] * b[c * 4 + 1] +
            a[8 + r] * b[c * 4 + 2] +
            a[12 + r] * b[c * 4 + 3],
        );
    return o;
  },
  lookAt = (e: V3, c: V3) => {
    const f = unit(sub(e, c)),
      r = unit(cross([0, 1, 0], f)),
      u = cross(f, r);
    return [
      r[0],
      u[0],
      f[0],
      0,
      r[1],
      u[1],
      f[1],
      0,
      r[2],
      u[2],
      f[2],
      0,
      -dot(r, e),
      -dot(u, e),
      -dot(f, e),
      1,
    ];
  },
  linear = (hex: string): V3 =>
    [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as V3;
/** What the shader calls each thing. */
const kind = {
  skin: 0,
  sweater: 1,
  suit: 2,
  brow: 3,
  piece: 5,
  lash: 6,
  eye: 7,
  hair: 8,
  beard: 9,
  glasses: 10,
  lock: 11,
};
type Part = { kind: number; mesh: Mesh; tex?: string; tex2?: string; shells?: number };
type Texture = { t: WebGLTexture; mean: V3 };

export class HeadPainter {
  private gl: WebGL2RenderingContext;
  private main: WebGLProgram;
  private deep: WebGLProgram;
  private at = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private frame: WebGLFramebuffer;
  private shade: WebGLTexture;
  private pictures = new Map<string, Promise<Texture>>();
  private vao: WebGLVertexArrayObject;
  private vb: WebGLBuffer;
  private ib: WebGLBuffer;

  constructor(
    private canvas: OffscreenCanvas,
    private model: HeadModel,
    private picture: (name: string) => Promise<ImageBitmap>,
  ) {
    const gl = canvas.getContext("webgl2", {
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
    });
    if (!gl) throw new Error("No WebGL");
    this.gl = gl;
    gl.getExtension("EXT_texture_filter_anisotropic");
    this.main = this.program(fragment);
    this.deep = this.program(depthFragment);
    this.shade = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shade);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1024, 1024);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shade, 0);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vb = gl.createBuffer();
    this.ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
    [
      [3, 0],
      [3, 3],
      [2, 6],
      [4, 8],
    ].forEach(([n, from], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, from * 4);
    });
  }

  private program(source: string) {
    const gl = this.gl,
      p = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, source],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(p) ?? "link");
    this.at.set(p, new Map());
    return p;
  }

  private place(p: WebGLProgram, name: string) {
    const known = this.at.get(p)!;
    if (!known.has(name)) known.set(name, this.gl.getUniformLocation(p, name));
    return known.get(name)!;
  }

  private texture(name: string) {
    let t = this.pictures.get(name);
    if (!t) {
      t = this.picture(name).then((im) => {
        const gl = this.gl,
          tex = gl.createTexture();
        // the average colour of the middle, so a skin picture can be given any tone
        const c = new OffscreenCanvas(16, 16).getContext("2d")!;
        c.drawImage(
          im,
          im.width * 0.35,
          im.height * 0.35,
          im.width * 0.4,
          im.height * 0.3,
          0,
          0,
          16,
          16,
        );
        const d = c.getImageData(0, 0, 16, 16).data,
          mean: V3 = [0, 0, 0];
        for (let i = 0; i < d.length; i++) if (i % 4 < 3) mean[i % 4] += (d[i] / 255) ** 2.2 / 256;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameterf(gl.TEXTURE_2D, 0x84fe, 8);
        im.close();
        return { t: tex, mean };
      });
      this.pictures.set(name, t);
    }
    return t;
  }

  /** The triangles of the skin where hair or a beard may grow. */
  private patch(skin: Mesh, beard: boolean): Mesh {
    const { verts: v, index } = skin,
      keep: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const o = index[i] * stride,
        y = v[o + 9],
        z = v[o + 10];
      if (beard ? y > 6.8 && y < 8.25 && z > 0.45 : y > 7.2 && (z < 1.15 || y > 8.6))
        keep.push(index[i], index[i + 1], index[i + 2]);
    }
    return { verts: v, index: Uint32Array.from(keep) };
  }

  async draw(d: Drawn, view: View): Promise<ImageBitmap> {
    const gl = this.gl,
      m = this.model,
      p = m.bend(d),
      bit = { suit: 1, sweater: 2 }[d.wears],
      skin = m.body(p, bit),
      eye = m.wear(p, "eye"),
      middle: V3 = [0, 0, 0];
    for (let i = 0; i < eye.places.length; i++)
      middle[i % 3] += (eye.places[i] * 3) / eye.places.length;
    const [from, to, mix] =
        d.age < 42
          ? ["young", "middleage", Math.max(0, (d.age - 24) / 18)]
          : ["middleage", "old", Math.min(1, (d.age - 42) / 28)],
      look = (d.dark ? "-dark" : "-light") + (d.woman ? "-f" : "");
    const parts: Part[] = [
      { kind: kind.skin, mesh: skin, tex: from + look, tex2: to + look },
      { kind: kind[d.wears], mesh: m.wear(p, d.wears), tex: "suit" },
      { kind: kind.eye, mesh: eye, tex: "eye" },
    ];
    if (d.hair?.piece)
      parts.push({ kind: kind.piece, mesh: m.wear(p, d.hair.piece), tex: d.hair.piece });
    if (d.hair && !d.hair.piece && Math.max(...d.hair.cut.slice(0, 3)) > 0.012)
      parts.push({
        kind: kind.hair,
        mesh: this.patch(skin, false),
        shells: Math.max(...d.hair.cut.slice(0, 3)) > 0.3 ? 40 : 24,
      });
    if (Math.max(...d.beard.length.slice(0, 3)) > 0.012)
      parts.push({ kind: kind.beard, mesh: this.patch(skin, true), shells: 24 });
    const combed = locks(skin, d);
    if (combed) parts.push({ kind: kind.lock, mesh: combed });
    if (d.glasses) parts.push({ kind: kind.glasses, mesh: spectacles(eye.places) });
    parts.push({ kind: kind.brow, mesh: m.wear(p, "brow" + d.brow), tex: "brow" + d.brow });
    parts.push({ kind: kind.lash, mesh: m.wear(p, "lash"), tex: "lash" });
    const texs = new Map<string, Texture>();
    for (const q of parts)
      for (const n of [q.tex, q.tex2]) if (n) texs.set(n, await this.texture(n));

    // framed like the photos: head in the middle, shoulders cut by the lower edge
    const over = view.height >= 600 ? 1.5 : 1.65,
      W = Math.round(view.width * over),
      Hh = Math.round(view.height * over);
    if (this.canvas.width !== W || this.canvas.height !== Hh) {
      this.canvas.width = W;
      this.canvas.height = Hh;
    }
    const at: V3 = [0, middle[1] - 0.42, middle[2] - 0.75],
      turn = view.turn ?? 0,
      tilt = view.tilt ?? 0.02,
      far = 13 / (view.close ?? 1);
    const cam: V3 = [
      at[0] + Math.sin(turn) * Math.cos(tilt) * far,
      at[1] + Math.sin(tilt) * far,
      at[2] + Math.cos(turn) * Math.cos(tilt) * far,
    ];
    const k = 1 / Math.tan(0.155),
      near = 3,
      end = 34,
      VP = times(
        [
          k / (W / Hh),
          0,
          0,
          0,
          0,
          k,
          0,
          0,
          0,
          0,
          (end + near) / (near - end),
          -1,
          0,
          0,
          (2 * end * near) / (near - end),
          0,
        ],
        lookAt(cam, at),
      ),
      // the light stays with the viewer, as in a photo studio
      ta = turn * 0.6 - 0.67,
      sun = unit([Math.sin(ta), 0.72, Math.cos(ta)]),
      s = 3.4,
      L = times(
        [1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / 23, 0, 0, 0, -25 / 23, 1],
        lookAt([at[0] + sun[0] * 12, at[1] + sun[1] * 12, at[2] + sun[2] * 12], at),
      );
    const hair = d.hair ?? { cut: [0, 0, 0, 8.9], comb: [0, 0, 0, 0.5] },
      flow = hair.flow ?? [0, 0, 0],
      curl = hair.curl ?? [0, 0.6, 1];

    const paint = (q: Part, prog: WebGLProgram, pass = 0) => {
      const u = (n: string) => this.place(prog, n),
        three = (n: string, v: V3) => gl.uniform3fv(u(n), v);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(u("VP"), false, VP);
      gl.uniformMatrix4fv(u("L"), false, L);
      gl.uniform1f(u("light"), prog === this.deep ? 1 : 0);
      gl.uniform1i(u("kind"), q.kind);
      gl.uniform1i(u("pass"), pass);
      gl.uniform1i(u("tex"), 0);
      gl.uniform1i(u("sm"), 1);
      gl.uniform1i(u("tex2"), 2);
      three("cam", cam);
      three("key", sun);
      three("hair", linear(d.hairColor));
      three("grey", [0.5, 0.49, 0.47]);
      three("tone", linear(d.tone));
      three("field", linear(q.kind === kind.glasses ? d.glasses! : d.cloth));
      three("trim", linear(d.trim));
      three("tie", linear(d.trim));
      three("iris", linear(d.eye));
      gl.uniform1f(u("agemix"), mix);
      gl.uniform1f(u("greying"), d.grey);
      gl.uniform1f(u("stubble"), d.beard.shadow);
      gl.uniform1f(u("neckY"), q.kind === kind.eye ? middle[1] : 6.95);
      const full = !!d.hair?.piece;
      gl.uniform4fv(u("cut"), full ? [0.05, 0.05, 0.05, 8.9] : hair.cut);
      gl.uniform4fv(u("line"), d.line);
      gl.uniform4fv(u("comb"), hair.comb);
      gl.uniform3fv(u("flow"), flow);
      gl.uniform3fv(u("curl"), q.kind === kind.beard ? [0.25, 0.55, 1.15] : curl);
      gl.uniform4fv(u("beardA"), d.beard.length);
      const shells = q.shells ? (prog === this.deep ? 14 : q.shells) : 1;
      gl.uniform1i(u("shells"), shells);
      const one = q.tex && texs.get(q.tex),
        two = q.tex2 && texs.get(q.tex2);
      if (one) three("avg", one.mean);
      if (two) three("avg2", two.mean);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, prog === this.deep ? null : this.shade);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, two ? two.t : null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, one ? one.t : null);
      gl.drawElementsInstanced(gl.TRIANGLES, q.mesh.index.length, gl.UNSIGNED_INT, 0, shells);
    };
    const load = (q: Part) => {
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      gl.bufferData(gl.ARRAY_BUFFER, q.mesh.verts, gl.STREAM_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, q.mesh.index, gl.STREAM_DRAW);
    };
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    gl.viewport(0, 0, 1024, 1024);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2, 4);
    for (const q of parts)
      if (q.kind !== kind.lock && q.kind !== kind.lash && q.kind !== kind.brow) {
        load(q);
        paint(q, this.deep);
      }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, Hh);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const q of parts) {
      load(q);
      const soft = q.kind === kind.brow || q.kind === kind.lash;
      if (!soft) paint(q, this.main, 0);
      if (soft || q.kind === kind.eye || q.kind === kind.piece) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        paint(q, this.main, 1);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }
    const done = this.canvas.transferToImageBitmap();
    const small = await createImageBitmap(done, {
      resizeWidth: view.width,
      resizeHeight: view.height,
      resizeQuality: "high",
    });
    done.close();
    return small;
  }
}

/** Two rims, a bridge and the arms, set around the eyes. */
function spectacles(eyes: Float32Array): Mesh {
  const lo: V3 = [9, 9, 9],
    hi: V3 = [-9, -9, -9];
  for (let i = 0; i < eyes.length; i += 3)
    if (eyes[i] > 0)
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], eyes[i + a]);
        hi[a] = Math.max(hi[a], eyes[i + a]);
      }
  const x = (lo[0] + hi[0]) / 2,
    y = (lo[1] + hi[1]) / 2 - 0.03,
    z = hi[2] + 0.13,
    lines: V3[][] = [];
  for (const side of [-1, 1]) {
    const rim: V3[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a),
        px = Math.sign(c) * Math.abs(c) ** 0.62 * 0.235,
        py = Math.sign(s) * Math.abs(s) ** 0.62 * 0.15;
      rim.push([side * (x + px), y + py, z - Math.max(0, px) * 0.32]);
    }
    lines.push(rim);
    const out = x + 0.235;
    lines.push([
      [side * out, y + 0.08, z - 0.075],
      [side * (out + 0.12), y + 0.08, z - 0.2],
      [side * (out + 0.16), y + 0.05, z - 0.75],
    ]);
  }
  lines.push([
    [-(x - 0.235), y + 0.05, z],
    [0, y + 0.085, z + 0.04],
    [x - 0.235, y + 0.05, z],
  ]);
  const verts: number[] = [],
    index: number[] = [];
  for (const l of lines) {
    const start = verts.length / stride;
    l.forEach((c, i) => {
      const t = unit(sub(l[Math.min(l.length - 1, i + 1)], l[Math.max(0, i - 1)])),
        u = unit(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
        w = cross(t, u);
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2,
          n: V3 = [0, 1, 2].map((q) => u[q] * Math.cos(a) + w[q] * Math.sin(a)) as V3;
        verts.push(...c.map((v, q) => v + n[q] * 0.017), ...n, 0, 0, ...c, 0);
      }
      if (i)
        for (let j = 0; j < 6; j++) {
          const a = start + (i - 1) * 6 + j,
            b = start + (i - 1) * 6 + ((j + 1) % 6);
          index.push(a, b, a + 6, b, b + 6, a + 6);
        }
    });
  }
  return { verts: Float32Array.from(verts), index: Uint32Array.from(index) };
}
