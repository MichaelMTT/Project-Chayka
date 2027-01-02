// Gate B: the same shots, another keeper. node scripts/keeper238/same.mjs [--json=file]
import { writeFileSync } from "node:fs";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { LiveMatch } from "../../trials/keeper238-0.4/live.mts";
import { route } from "../../trials/keeper238-0.4/transport238.mts";
import { needed } from "../close238/needed.mjs";
import { games, packet, replay } from "./shots.mjs";
import { interval, odds, spread, sum } from "./stats.mjs";

const edges = [15, 25, 40, Infinity];
const levels = { 55: 55, 88: 85.48, 95: 94.6 };
const skills = ["tracking", "glove", "blocker", "lowCoverage"];
if (!isMainThread) {
  const variants = { base: {} };
  for (const [r, quality] of Object.entries(levels)) {
    variants[r] = { quality };
    for (const k of skills)
      for (const v of [30, 70]) variants[[r, k, v]] = { quality, grades: { [k]: v } };
  }
  const out = [];
  for (const seed of workerData.seeds) {
    const row = { seed, groups: {}, skills: {}, back: 0, stray: 0, agree: 0, n: 0 };
    for (const { setup } of games(seed, seed))
      replay(
        LiveMatch,
        packet(setup, seed),
        variants,
        ({ m, a, view, press, rebound, answers }) => {
          const mine = m.teams[a.by.i],
            foe = m.teams[a.keeper.i];
          const edge = mine.count - foe.count;
          const g = a.keeper,
            own = g.effective;
          const formula = [55, 94.6].map((q) => {
            g.effective = { ...own, goaltending: q };
            return needed(m, a, press, view, rebound);
          });
          g.effective = own;
          for (const k of [
            "all",
            "band " + edges.findIndex((e) => view.distance < e),
            "net " + (a.to.x > 0 ? "right" : "left"),
            edge ? (edge > 0 ? "power play" : "short-handed") : "even",
            a.screened ? "screened" : "clear",
            rebound ? "rebound" : "first",
            m.period > 3 ? "overtime" : "regulation",
          ]) {
            const r = (row.groups[k] ??= { n: 0, 55: 0, 95: 0, f55: 0, f95: 0 });
            r.n++;
            r[55] += !answers[55].saved;
            r[95] += !answers[95].saved;
            r.f55 += formula[0];
            r.f95 += formula[1];
          }
          row.n++;
          row.agree += answers.base.saved === (a.outcome === "saved");
          row.back += answers[55].saved && !answers[95].saved;
          for (const r of Object.keys(levels))
            for (const k of skills) {
              const [low, high] = [30, 70].map((v) => answers[[r, k, v]]);
              const q = (row.skills[[r, k]] ??= { low: 0, high: 0 });
              q.low += !low.saved;
              q.high += !high.saved;
              // The reach skills act only where the puck meets their own part.
              if (k !== "tracking" && low.saved !== high.saved && low.key !== k && high.key !== k)
                row.stray++;
            }
        },
      );
    out.push(row);
  }
  parentPort.postMessage(out);
} else {
  const rows = await spread(new URL(import.meta.url), 9630001, 9630032);
  const total = (f) => (list) => sum(list, f);
  const out = { version: route.info.version, shots: sum(rows, (r) => r.n), groups: {}, skills: {} };
  out.standInAgrees = sum(rows, (r) => r.agree) / out.shots;
  const gates = {};
  for (const k of [...new Set(rows.flatMap((r) => Object.keys(r.groups)))].sort()) {
    const at = (f) => total((r) => r.groups[k]?.[f]);
    const fall = (x) => (at(55)(x) - at(95)(x)) / at("n")(x);
    const change = (x, l, h) => odds(at(l)(x) / at("n")(x)) - odds(at(h)(x) / at("n")(x));
    const r = (out.groups[k] = {
      shots: at("n")(rows),
      goals55: at(55)(rows) / at("n")(rows),
      goals95: at(95)(rows) / at("n")(rows),
      fall: fall(rows),
      range: interval(rows, fall),
      share: change(rows, 55, 95) / change(rows, "f55", "f95"),
    });
    if (k === "all" || /^band/.test(k)) gates["B1 " + k] = r.range[0] > 0;
    if (/^net|^even|^power|^short/.test(k)) gates["B1 " + k] = r.fall > 0;
  }
  gates["B2 no save lost"] = sum(rows, (r) => r.back) === 0;
  gates["B3 share of the formula"] = out.groups.all.share >= 0.67 && out.groups.all.share <= 1.5;
  for (const k of Object.keys(rows[0].skills)) {
    const fall = (x) =>
      (total((r) => r.skills[k].low)(x) - total((r) => r.skills[k].high)(x)) / total((r) => r.n)(x);
    out.skills[k] = { fall: fall(rows), range: interval(rows, fall) };
    gates["B4 " + k] = out.skills[k].range[0] > 0;
  }
  gates["B4 own part only"] = sum(rows, (r) => r.stray) === 0;
  Object.assign(out, { gates, passed: Object.values(gates).every(Boolean) });
  const text = JSON.stringify(out, (_, v) => (typeof v === "number" ? +v.toFixed(4) : v), 1);
  const file = process.argv.find((x) => x.startsWith("--json="))?.slice(7);
  if (file) writeFileSync(file, text + "\n");
  console.log(text);
}
