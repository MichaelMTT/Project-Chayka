import { stride, type Mesh } from "./model";
import type { Drawn } from "./draw";

type Point = [number, number];
type Curve = [Point, Point, Point, Point];

// A portrait-only layer. The sculpt provides shape, shadows and the base hair.
// Anchor the brush to the projected temples and forehead, including slider edits.
export function locks(image: ImageBitmap, skin: Mesh, d: Drawn, m: number[]): ImageBitmap {
  const cut = d.hair;
  if (!cut || (!cut.piece && cut.cut[0] < 0.28)) return image;
  const { width, height } = image;
  const v = skin.verts;
  let radius = 0,
    crown = height,
    brow = 0,
    best = Infinity;
  for (let i = 0; i < v.length; i += stride) {
    const y = v[i + 9];
    if (y < 8.32) continue;
    const at = (k: number) => v[i] * m[k] + v[i + 1] * m[k + 4] + v[i + 2] * m[k + 8] + m[k + 12];
    const w = at(3),
      py = height * 0.5 * (1 - at(1) / w);
    if (y < 8.7) radius = Math.max(radius, Math.abs((width * 0.5 * at(0)) / w));
    crown = Math.min(crown, py);
    const dist = Math.abs(y - 8.82) + Math.abs(v[i + 8]) + Math.max(0, 1.3 - v[i + 10]);
    if (dist < best) {
      brow = py;
      best = dist;
    }
  }
  if (!radius || brow <= crown) return image;
  const canvas = new OffscreenCanvas(width, height),
    ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  image.close();
  ctx.translate(width * 0.5, brow);
  ctx.scale(radius, radius);
  const rise = (brow - crown) / radius;
  const [back, sweep, part, lift] = cut.comb;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(d.hairColor.slice(i, i + 2), 16));
  const grey = d.grey ** 1.45;
  const tone = (level: number, shine = 0, alpha = 1) => {
    const channel = (x: number, s: number) =>
      Math.round(Math.min(255, (x * (1 - grey) + 173 * grey) * level + s * shine));
    return "rgba(" + [channel(r, 244), channel(g, 216), channel(b, 192), alpha].join(",") + ")";
  };
  let seed = 9137;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  const jitter = () => random() - 0.5;

  // Tapered, curved locks. Shared light bands and a few fine flyaways give
  // separate strands a common direction without a flat cutoff at the hairline.
  function brush(curve: Curve, half: number, light: number, opacity = 1) {
    const steps = height < 400 ? 10 : 18;
    const guide = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps,
        s = 1 - t;
      const [a, b, c, d] = curve;
      const coord = (k: number) =>
        a[k] * s * s * s + 3 * b[k] * s * s * t + 3 * c[k] * s * t * t + d[k] * t * t * t;
      const dir = (k: number) =>
        (b[k] - a[k]) * s * s + 2 * (c[k] - b[k]) * s * t + (d[k] - c[k]) * t * t;
      const dx = dir(0),
        dy = dir(1);
      const scale = (half * Math.sin(t * Math.PI) ** 0.68) / (Math.hypot(dx, dy) || 1);
      return { x: coord(0), y: coord(1), nx: -dy * scale, ny: dx * scale };
    });
    const [start, , , end] = curve;
    const grad = ctx.createLinearGradient(...start, ...end);
    grad.addColorStop(0, tone(0.32));
    grad.addColorStop(0.34, tone(0.88 * light, 0.042 * light));
    grad.addColorStop(0.66, tone(0.59 * light, 0.026));
    grad.addColorStop(1, tone(0.36));
    ctx.globalAlpha = opacity * 0.37;
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (const p of guide) ctx.lineTo(p.x + p.nx, p.y + p.ny);
    for (let i = steps; i >= 0; i--) {
      const p = guide[i];
      ctx.lineTo(p.x - p.nx, p.y - p.ny);
    }
    ctx.fill();
    ctx.globalAlpha = opacity;
    // Fewer filaments in thumbnails must not change the placement of later locks.
    const nextSeed = seed;
    const fibers = height < 400 ? 12 : Math.ceil(half * 330) + 16;
    for (let i = 0; i < fibers; i++) {
      const offset = jitter() * 2.4,
        bend = jitter() * 0.52;
      const dx = jitter() * half * 0.66,
        dy = jitter() * half * 1.04;
      const gleam = random() ** 4,
        weight = random();
      ctx.lineWidth = (0.002 + weight * 0.007) * (height < 400 ? 2 : 1);
      ctx.strokeStyle = tone(0.25 + random() * 0.81, gleam * 0.26, 0.16 + weight * 0.46);
      ctx.beginPath();
      for (let j = 0; j <= steps; j++) {
        const p = guide[j],
          q = offset + bend * Math.sin((j * Math.PI * 2) / steps);
        const k = j / steps;
        ctx.lineTo(p.x + p.nx * q + dx * (1 - 2 * k), p.y + p.ny * q + dy * (1 - 2 * k));
      }
      ctx.stroke();
    }
    seed = nextSeed;
  }
  const line = -d.line[0] * 0.59;
  if (cut.piece) {
    // Asymmetric part, layers following the temples and falling over the shoulders.
    const long = cut.piece === "long01";
    for (const side of [-1, 1]) {
      for (let i = 0; i < 13; i++) {
        const t = i / 12;
        const x = side * (1.14 - 0.26 * t + jitter() * 0.06);
        const start = -rise - 0.059 + t * 0.61;
        brush(
          [
            [-0.19 + 0.07 * t + jitter() * 0.038, start],
            [side * (0.52 + 0.15 * t), start - 0.34 + jitter() * 0.1],
            [x, start + 0.23],
            [x, 0.98 - 0.5 * t + jitter() * 0.24],
          ],
          0.064 + 0.06 * random(),
          0.95 + jitter() * 0.45,
          0.86,
        );
      }
      if (long)
        for (let i = 0; i < 13; i++) {
          const x = side * (1.19 - 0.021 * i),
            f = jitter() * 0.15;
          brush(
            [
              [x * 0.86, 0.03 + f],
              [x * 1.23, 0.8 + f],
              [x * 0.74, 1.56 + f],
              [x * 1.22 + f, 2.67 + jitter() * 0.78],
            ],
            0.038 + random() * 0.052,
            0.78 + jitter() * 0.45,
            0.79,
          );
        }
    }
  } else if ((cut.curl?.[0] ?? 0) >= 1) {
    // Pick out uneven coils on the shell, leaving the underlying silhouette visible.
    for (let i = 0; i < 115; i++) {
      const x = jitter() * 1.85;
      const low = line - 0.04 + 0.19 * x * x - 0.14 * d.line[1] * Math.abs(x);
      const y = low - random() * Math.max(0.04, rise + low + 0.065 - 0.45 * x * x);
      const u = 0.047 + random() * 0.107,
        dir = jitter() < 0 ? -1 : 1;
      brush(
        [
          [x, y],
          [x - u * dir, y - u * 0.88],
          [x + u * dir, y - u * 1.26],
          [x + u * dir * 0.52, y + 0.018],
        ],
        u * 0.34,
        0.85 + random() * 0.77,
        0.58,
      );
    }
  } else {
    const loose = back < 0,
      volume = cut.cut[0] * lift;
    const peak = -rise - volume * 0.76;
    // Sweep back from the hairline or forward from the part. The sides
    // converge on the temples as the user brings the hairline back.
    for (let i = 0; i < 28; i++) {
      const x = (i / 27 - 0.5) * 1.68 + jitter() * 0.064;
      const bend = (part ? Math.sign(x - part) : 1) * sweep * 0.54 * (1 - 0.72 * Math.abs(x));
      const base = line + 0.14 * x * x - 0.21 * d.line[1] * Math.abs(x) + jitter() * 0.048;
      if (!loose && d.line[1] > 0.65 && Math.abs(x) < d.line[1] - 0.61) continue;
      const top = peak + 0.43 * x * x + jitter() * 0.1;
      const start: Point = [x, base - 0.125 + jitter() * 0.057],
        end: Point = [x * 0.86 + bend * 0.66, top + 0.075 + jitter() * 0.083];
      if (!loose)
        brush(
          [start, [x + bend * 0.46, base - 0.32], [x * 0.91 + bend * 0.59, top - 0.077], end],
          0.048 + random() * 0.082,
          0.97 + jitter() * 0.38,
          0.89,
        );
      else
        brush(
          [
            end,
            [x + bend + 0.09, top - 0.09],
            [x - 0.34, base - 0.19],
            [x + 0.025 + jitter() * 0.28, base + 0.062 + jitter() * 0.21],
          ],
          0.05 + random() * 0.085,
          0.96 + jitter() * 0.36,
          0.9,
        );
    }
    if (loose) {
      for (let i = 0; i < 12; i++) {
        const x = i * 0.073 - 0.61,
          y = peak + 0.12 + random() * 0.29;
        brush(
          [
            [x + 0.67, y + 0.12],
            [x + 0.62, y - 0.36],
            [x + 0.09, y + 0.3],
            [x - 0.15, y + 0.047 + jitter() * 0.26],
          ],
          0.067 + random() * 0.055,
          1.06 + jitter() * 0.32,
          0.77,
        );
      }
    }
  }
  return canvas.transferToImageBitmap();
}
