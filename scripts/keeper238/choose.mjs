// The one choice the protocol allows. node scripts/keeper238/choose.mjs
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { LiveMatch } from "../../candidates/draw204/live.mts";
import { played } from "../../src/renderer/engine/curve.mts";
import { needed } from "../close238/needed.mjs";
import { allowed } from "./build.mjs";
import { games, packet, replay } from "./shots.mjs";
import { odds, spread, sum } from "./stats.mjs";

const qualities = [55, 94.6];
const usual = played({ goaltending: 88 }, "G").goaltending;
if (!isMainThread) {
  // On draw204 the three parts of the reach, moved together, are what each k would do.
  const variants = {};
  for (const k of allowed)
    for (const q of qualities) {
      const v = 50 + k * (q - usual);
      variants[k + "/" + q] = { grades: { glove: v, blocker: v, lowCoverage: v } };
    }
  const out = [];
  for (const seed of workerData.seeds) {
    const row = { seed, n: 0 };
    for (const { setup } of games(seed, seed))
      replay(
        LiveMatch,
        packet(setup, seed),
        variants,
        ({ m, a, view, press, rebound, answers }) => {
          row.n++;
          for (const [k, h] of Object.entries(answers)) row[k] = (row[k] ?? 0) + !h.saved;
          const g = a.keeper,
            mine = g.effective;
          for (const q of qualities) {
            g.effective = { ...mine, goaltending: q };
            row["f" + q] = (row["f" + q] ?? 0) + needed(m, a, press, view, rebound);
          }
          g.effective = mine;
        },
      );
    out.push(row);
  }
  parentPort.postMessage(out);
} else {
  const rows = await spread(new URL(import.meta.url), 9620001, 9620016),
    n = sum(rows, (r) => r.n);
  const change = (low, high) =>
    odds(sum(rows, (r) => r[low]) / n) - odds(sum(rows, (r) => r[high]) / n);
  const target = change("f55", "f94.6");
  console.log("shots", n, "0.35.0 formula, log odds 55 less 94.6:", target.toFixed(3));
  const list = allowed.map((k) => ({ k, change: change(k + "/55", k + "/94.6") }));
  for (const { k, change: c } of list) console.log(k, c.toFixed(3), (c / target).toFixed(2));
  const best = list.reduce((a, b) =>
    Math.abs(b.change - target) < Math.abs(a.change - target) ? b : a,
  );
  console.log("chosen", best.k);
}
