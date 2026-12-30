/** The sculpted head: reads the packed shapes and bends them to a look. No drawing here. */
export type Figure = {
  /** 0 a man's build, 1 a woman's. */
  woman: 0 | 1;
  /** How much of the second and third set of features is mixed in, 0..1 together. */
  blend: [number, number];
  age: number;
  /** -1 slight .. 1 heavy, and how muscular 0..1. */
  weight: number;
  muscle: number;
  /** Named sliders, -1..1. */
  shape: Record<string, number>;
};

type Range = [kind: "<f4" | "<u2" | "<i2" | "<u1", at: number, size: number];
type Wear = {
  refs: Range;
  w: Range;
  off: Range;
  scale: ([number, number, number] | null)[];
  v: Range;
  uv: Range;
  i: Range;
};
type Pack = {
  count: number;
  base: Range;
  rest: Range;
  ear: Range;
  shapes: Record<string, { size: number; at: Range; by: Range }>;
  body: { v: Range; uv: Range; i: Range; hide: Range };
  wears: Record<string, Wear>;
};
/** Twelve numbers a vertex: place, normal, texture, place on the plain head, ear. */
export const stride = 12;
export type Mesh = { verts: Float32Array; index: Uint32Array };

const kinds = { "<f4": Float32Array, "<u2": Uint16Array, "<i2": Int16Array, "<u1": Uint8Array };

export class HeadModel {
  private pack: Pack;
  private data: ArrayBuffer;
  private cut = new Map<string, Uint32Array>();
  base: Float32Array;
  rest: Float32Array;

  constructor(file: ArrayBuffer) {
    const n = new DataView(file).getUint32(0, true);
    this.pack = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as Pack;
    this.data = file.slice(4 + n);
    this.base = this.read(this.pack.base) as Float32Array;
    this.rest = this.read(this.pack.rest) as Float32Array;
  }

  private read([kind, at, size]: Range) {
    return new kinds[kind](this.data, at, size);
  }

  has(wear: string) {
    return wear in this.pack.wears;
  }

  /** Every vertex of the body, bent to this figure. */
  bend(f: Figure) {
    const p = Float32Array.from(this.base);
    const add = (name: string, by: number) => {
      const s = this.pack.shapes[name];
      if (!s || Math.abs(by) < 0.001) return;
      const at = this.read(s.at),
        d = this.read(s.by),
        k = (by * s.size) / 32767;
      for (let i = 0; i < at.length; i++)
        for (let a = 0; a < 3; a++) p[at[i] * 3 + a] += d[i * 3 + a] * k;
    };
    const old = Math.min(1, Math.max(0, (f.age - 25) / 65)),
      [b, c] = f.blend;
    for (const [sex, ws] of [
      ["m", 1 - f.woman],
      ["f", f.woman],
    ] as const)
      for (const [age, wa] of [
        ["young", 1 - old],
        ["old", old],
      ] as const) {
        const w = ws * wa;
        add(`${sex}-a-${age}`, w * (1 - b - c));
        add(`${sex}-b-${age}`, w * b);
        add(`${sex}-c-${age}`, w * c);
        for (const [m, wm] of [
          ["ave", 1 - f.muscle],
          ["max", f.muscle],
        ] as const) {
          add(`${sex}-${m}-ave-${age}`, w * wm * (1 - Math.abs(f.weight)));
          add(`${sex}-${m}-${f.weight > 0 ? "max" : "min"}-${age}`, w * wm * Math.abs(f.weight));
        }
      }
    for (const [name, v] of Object.entries(f.shape)) add(name + (v < 0 ? "-" : "+"), Math.abs(v));
    return p;
  }

  /** The skin, without what the clothes cover (`bit`: 1 suit, 2 sweater). */
  body(p: Float32Array, bit: number): Mesh {
    const { v, uv, i, hide } = this.pack.body;
    return this.mesh(p, this.rest, `body${bit}`, v, uv, i, this.read(hide), bit);
  }

  /** Something worn, hung on the bent body. */
  wear(p: Float32Array, name: string): Mesh & { places: Float32Array } {
    const w = this.pack.wears[name],
      refs = this.read(w.refs),
      by = this.read(w.w),
      off = this.read(w.off),
      n = refs.length / 3,
      hang = (from: Float32Array) => {
        const out = new Float32Array(n * 3);
        const k = w.scale.map((s, a) =>
          s ? Math.abs(from[s[0] * 3 + a] - from[s[1] * 3 + a]) / s[2] : 1,
        );
        for (let i = 0; i < n; i++)
          for (let a = 0; a < 3; a++) {
            let x = off[i * 3 + a] * k[a];
            for (let j = 0; j < 3; j++) x += from[refs[i * 3 + j] * 3 + a] * by[i * 3 + j];
            out[i * 3 + a] = x;
          }
        return out;
      };
    const places = hang(p);
    return { ...this.mesh(places, hang(this.rest), name, w.v, w.uv, w.i), places };
  }

  private mesh(
    p: Float32Array,
    rest: Float32Array,
    key: string,
    vr: Range,
    uvr: Range,
    ir: Range,
    hide?: ArrayLike<number>,
    bit = 0,
  ): Mesh {
    const v = this.read(vr),
      uv = this.read(uvr),
      ear = this.read(this.pack.ear);
    let index = this.cut.get(key);
    if (!index) {
      const all = this.read(ir);
      index = Uint32Array.from(hide ? all.filter((_, i) => !(hide[(i / 3) | 0] & bit)) : all);
      this.cut.set(key, index);
    }
    const whole = this.read(ir),
      nn = new Float32Array(p.length);
    // normals from every triangle, so the edge under the collar shades like the rest
    for (let i = 0; i < whole.length; i += 3) {
      const a = v[whole[i]] * 3,
        b = v[whole[i + 1]] * 3,
        c = v[whole[i + 2]] * 3;
      const x1 = p[b] - p[a],
        y1 = p[b + 1] - p[a + 1],
        z1 = p[b + 2] - p[a + 2],
        x2 = p[c] - p[a],
        y2 = p[c + 1] - p[a + 1],
        z2 = p[c + 2] - p[a + 2];
      const x = y1 * z2 - z1 * y2,
        y = z1 * x2 - x1 * z2,
        z = x1 * y2 - y1 * x2;
      for (const q of [a, b, c]) {
        nn[q] += x;
        nn[q + 1] += y;
        nn[q + 2] += z;
      }
    }
    const verts = new Float32Array(v.length * stride);
    for (let i = 0; i < v.length; i++) {
      const q = v[i] * 3,
        o = i * stride,
        l = Math.hypot(nn[q], nn[q + 1], nn[q + 2]) || 1;
      for (let a = 0; a < 3; a++) {
        verts[o + a] = p[q + a];
        verts[o + 3 + a] = nn[q + a] / l;
        verts[o + 8 + a] = rest[q + a];
      }
      verts[o + 6] = uv[i * 2] / 65535;
      verts[o + 7] = uv[i * 2 + 1] / 65535;
      verts[o + 11] = hide ? ear[v[i]] / 255 : 0;
    }
    return { verts, index };
  }
}
