import type { PlayerSheet, Position } from "../sim/engine/contract.mts";

type Ratings = PlayerSheet["ratings"];
/**
 * What a rating is worth. Ratings are spread the way NHL 27 spreads them: a first line averages 88,
 * then 84, 80 and 77. The steps between ordinary players look bigger than the difference they make on
 * the ice. The match engine, salaries, trades and growth all go through this one curve, so quality is
 * the number they compare. Changing it needs a new engine version.
 */
const points = [
  // quality, rating
  [0, 0],
  [65, 65],
  [75, 75.7],
  [77.5, 80],
  [80.3, 84],
  [86, 88.4],
  [92, 92.8],
  [97, 97],
  [100, 100],
] as const;
const along = (v: number, from: 0 | 1, to: 0 | 1) => {
  let i = 1;
  while (i < points.length - 1 && v > points[i][from]) i++;
  const a = points[i - 1],
    b = points[i];
  return a[to] + ((v - a[from]) * (b[to] - a[to])) / (b[from] - a[from]);
};
export const qualityOf = (rating: number) => along(rating, 1, 0);
export const ratingFor = (quality: number) => along(quality, 0, 1);

/** Which ratings make up the overall at each position */
export const weights: Record<"C" | "W" | "D" | "G", Partial<Ratings>> = {
  C: {
    skating: 0.19,
    shooting: 0.19,
    passing: 0.22,
    puck: 0.17,
    defence: 0.11,
    physical: 0.04,
    faceoffs: 0.08,
  },
  W: { skating: 0.22, shooting: 0.27, passing: 0.17, puck: 0.19, defence: 0.09, physical: 0.06 },
  D: { skating: 0.2, shooting: 0.07, passing: 0.18, puck: 0.11, defence: 0.32, physical: 0.12 },
  G: { goaltending: 1 },
};
export const group = (p: Position) =>
  p === "G" ? "G" : p === "C" ? "C" : /D$/.test(p) ? "D" : "W";
/** The overall before rounding */
export function average(r: Ratings, position: Position) {
  let sum = 0;
  for (const [k, w] of Object.entries(weights[group(position)])) sum += r[k as keyof Ratings] * w;
  return sum;
}
/** Every rating a player uses at his position, moved by the same amount. What he is good at stays. */
export function moved(r: Ratings, position: Position, by: number): Ratings {
  const out = { ...r };
  for (const k of Object.keys(out) as (keyof Ratings)[])
    if ((position === "G") === (k === "goaltending"))
      out[k] = Math.max(0, Math.min(99, out[k] + by));
  return out;
}
/** A player rated before the curve existed, when the overall and the quality were the same number */
export function converted(r: Ratings, position: Position) {
  const old = Math.round(average(r, position));
  return moved(r, position, Math.round(ratingFor(old)) - old);
}
/** The ratings as the match engine plays them */
export function played(r: Ratings, position: Position) {
  const now = average(r, position);
  return moved(r, position, qualityOf(now) - now);
}
