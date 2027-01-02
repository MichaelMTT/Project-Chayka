// What a keeper's grades do to the same shots in draw204, next to what the released 0.35.0 formula
// gives the broad rating. Measures the frozen candidate only. node scripts/keeper238/audit.mjs
import { LiveMatch } from "../../candidates/draw204/live.mts";
import { needed } from "../close238/needed.mjs";
import { games, packet, replay } from "./shots.mjs";

const channels =
  "tracking glove+blocker+lowCoverage positioning lateralSpeed recovery reboundControl endurance puckHandling composure";
const all = (v) =>
  Object.fromEntries(
    channels
      .split(" ")
      .map((k) => [k + "=" + v, { grades: Object.fromEntries(k.split("+").map((x) => [x, v])) }]),
  );
const variants = {
  base: {},
  ...all(20),
  ...all(35),
  ...all(65),
  q55: { quality: 55 },
  q95: { quality: 94.6 },
};
const qualities = [55, 65, 75, 85.48, 90, 94.6];
const edges = [15, 25, 40, Infinity];
const rows = edges.map(() => ({ n: 0, real: 0, agree: 0, goals: {}, stock: {} }));
for (const { seed, setup } of games(9610001, 9610016))
  replay(LiveMatch, packet(setup, seed), variants, ({ m, a, view, press, rebound, answers }) => {
    const r = rows[edges.findIndex((e) => view.distance < e)];
    r.n++;
    r.real += a.outcome === "goal";
    r.agree += answers.base.saved === (a.outcome === "saved");
    for (const [k, h] of Object.entries(answers)) r.goals[k] = (r.goals[k] ?? 0) + !h.saved;
    const g = a.keeper,
      mine = g.effective;
    for (const q of qualities) {
      g.effective = { ...mine, goaltending: q };
      r.stock[q] = (r.stock[q] ?? 0) + needed(m, a, press, view, rebound);
    }
    g.effective = mine;
  });
const pct = (v) => (100 * v).toFixed(1).padStart(6);
const n = rows.reduce((s, r) => s + r.n, 0);
console.log(
  "shots on target",
  n,
  "stand-in agrees",
  pct(rows.reduce((s, r) => s + r.agree, 0) / n),
);
console.log("goals %".padEnd(36), "under 15   -25   -40    40+   all");
const line = (name, f) =>
  console.log(
    name.padEnd(36),
    ...rows.map((r) => pct(f(r) / r.n)),
    pct(rows.reduce((s, r) => s + f(r), 0) / n),
  );
line("as played", (r) => r.real);
for (const k of Object.keys(variants)) line(k, (r) => r.goals[k]);
for (const q of qualities) line("0.35.0 formula, quality " + q, (r) => r.stock[q]);
