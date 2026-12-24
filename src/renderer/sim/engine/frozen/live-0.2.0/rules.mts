/** Frozen: Blue Line Live 0.2.0, kept so games recorded on it replay. Do not edit. */
/** Coordinates are rink percentages. Integrate velocities in 1/60 second substeps. */
export function drift(p: { x: number; y: number; vx: number; vy: number }, steps = 15) {
  for (let i = 0; i < steps; i++) {
    p.x += p.vx / 60;
    p.y += p.vy / 60;
    p.vx *= 0.993;
    p.vy *= 0.993;
    // Rounded corners: project onto the nearest point of the inset rectangle in feet.
    const cx = Math.max(14, Math.min(86, p.x)),
      cy = Math.max(28 / 0.85, Math.min(100 - 28 / 0.85, p.y));
    const dx = (p.x - cx) * 2,
      dy = (p.y - cy) * 0.85,
      d = Math.hypot(dx, dy);
    if (d > 28) {
      const nx = dx / d,
        ny = dy / d;
      p.x = cx + 14 * nx;
      p.y = cy + (28 * ny) / 0.85;
      const normal = Math.max(0, 2 * p.vx * nx + 0.85 * p.vy * ny);
      p.vx -= (1.73 * normal * nx) / 2;
      p.vy -= (1.73 * normal * ny) / 0.85;
    }
  }
}
export type Minor = { id: string; until: number };
export function strengthCounts(own: number, opp: number, ot: boolean) {
  return ot ? 3 + Math.max(0, opp - own) : 5 - own;
}
export function crossesLine(from: number, to: number, dir: number) {
  return (from - 50) * dir <= 12.5 && (to - 50) * dir > 12.5;
}
export function strategy(diff: number, shots: number, remaining: number) {
  if (remaining <= 600 && diff < 0) return "press";
  if (remaining <= 360 && diff > 0) return "protect";
  if (shots <= -8 && diff <= 0) return "press";
  return "normal";
}
