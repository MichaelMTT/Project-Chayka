import { stride, type Mesh } from "./model";
import type { Drawn } from "./draw";

type Point = [number, number, number];
const unit = ([x, y, z]: Point): Point => {
  const d = Math.hypot(x, y, z) || 1;
  return [x / d, y / d, z / d];
};

// Original, combed ribbons. Fit the guide curves to the sculpt, not to the screen.
// The fragment shader splits each strip into finer strands and breaks up its edge.
export function locks(skin: Mesh, d: Drawn): Mesh | null {
  const cut = d.hair;
  if (!cut || cut.piece || cut.cut[0] < 0.28 || (cut.curl?.[0] ?? 0) >= 1) return null;

  const v = skin.verts;
  let top = 0,
    front = 0,
    side = 0;
  for (let i = 0; i < v.length; i += stride) {
    if (v[i + 9] < 8.48) continue;
    top = Math.max(top, v[i + 1]);
    front = Math.max(front, v[i + 2]);
    side = Math.max(side, Math.abs(v[i]));
  }
  const verts: number[] = [],
    index: number[] = [];
  // Local variation is fixed for the cut, independent of career random numbers.
  let seed = 12467;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  function strip(
    a: Point,
    b: Point,
    c: Point,
    e: Point,
    width: number,
    normal: Point,
    segments = 14,
  ) {
    const start = verts.length / stride,
      id = random();
    for (let i = 0; i <= segments; i++) {
      const u = i / segments,
        h = 1 - u;
      const p: Point = [0, 0, 0],
        dir: Point = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        p[k] = h * h * h * a[k] + 3 * h * h * u * b[k] + 3 * h * u * u * c[k] + u * u * u * e[k];
        dir[k] = h * h * (b[k] - a[k]) + 2 * h * u * (c[k] - b[k]) + u * u * (e[k] - c[k]);
      }
      const t = unit(dir),
        [x, y, z] = normal;
      const r = unit([t[1] * z - t[2] * y, t[2] * x - t[0] * z, t[0] * y - t[1] * x]);
      const w = width * Math.sin(Math.PI * u) ** 0.63;
      for (const sign of [-1, 1]) {
        const o = w * sign;
        verts.push(p[0] + o * r[0], p[1] + o * r[1], p[2] + o * r[2], ...normal, sign, u, ...t, id);
      }
      if (i) {
        const j = start + i * 2;
        index.push(j - 2, j - 1, j, j, j - 1, j + 1);
      }
    }
  }
  const [back, sweep, part, lift] = cut.comb,
    length = cut.cut[0];
  {
    const messy = !!cut.flow?.[2],
      swept = back > 0;
    const tall = length * lift * 0.52;
    for (let i = 0; i < 75; i++) {
      const u = random() * 2 - 1,
        x = side * u * 0.86;
      const edge = Math.abs(u);
      const root = top - 0.52 - 0.14 * u * u + d.line[0] * 0.47 + 0.11 * d.line[1] * edge;
      const z = front - 0.046 - 0.43 * u * u - 0.12 * d.line[0];
      // Keep the part on the crown. A wide sweep beyond the temple can float above the ear.
      const run = part !== 0 ? Math.sign(x - part) * sweep * 0.3 : sweep * 0.68;
      const gap = (random() - 0.5) * (messy ? 0.34 : 0.25);
      const q = (run + gap) * (1 - edge * 0.86),
        h = tall * (0.62 + 0.58 * random()) + 0.025;
      const end: Point = swept
        ? [x * 0.85 + q, top - 0.085 - 0.34 * u * u, z - 0.7 - random() * 0.42]
        : [x * 0.88 + q, root + 0.115 + gap * 0.46 + back * 0.1, z + 0.116 + gap * 0.23];
      const start: Point = swept
        ? [x, root + gap * 0.17, z - 0.09]
        : [x, top - 0.16 - u * u * 0.35, z - 0.53];
      strip(
        start,
        [x + q * 0.72, top + h - 0.4 * u * u, z + (swept ? 0.28 : 0.04)],
        [
          x + q * 0.94,
          top + h + 0.032 - 0.46 * u * u - (part ? q * q : 0),
          z + (swept ? -0.21 : 0.31),
        ],
        end,
        0.018 + random() * 0.063,
        [0.43 * u, 0.43, 1],
      );
    }
  }
  return index.length ? { verts: Float32Array.from(verts), index: Uint32Array.from(index) } : null;
}
