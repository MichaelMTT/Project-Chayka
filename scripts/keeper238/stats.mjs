// Shared by the same-shot and matched-game checks
import { Worker } from "node:worker_threads";
/** Spreads league seeds over four threads of `file` and returns the rows in seed order. */
export async function spread(file, first, last, data = {}) {
  const parts = await Promise.all(
    [0, 1, 2, 3].map(
      (w) =>
        new Promise((ok, no) => {
          const seeds = [];
          for (let s = first + w; s <= last; s += 4) seeds.push(s);
          new Worker(file, { workerData: { ...data, seeds } }).on("message", ok).on("error", no);
        }),
    ),
  );
  return parts.flat().sort((a, b) => a.seed - b.seed);
}
/** 95% interval of f, resampling whole leagues. Its own generator, so it never varies. */
export function interval(rows, f) {
  let s = 238;
  const next = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const list = Array.from({ length: 2000 }, () =>
    f(rows.map(() => rows[Math.floor(next() * rows.length)])),
  ).sort((a, b) => a - b);
  return [list[50], list[1949]];
}
export const odds = (p) => Math.log(p / (1 - p));
export const sum = (rows, f) => rows.reduce((n, r) => n + (f(r) ?? 0), 0);
