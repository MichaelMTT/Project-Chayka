// Gate C: whole games, one club's keepers at 55 and at 95. node scripts/keeper238/matched.mjs [--json=file]
import { writeFileSync } from "node:fs";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { engine } from "../../src/renderer/sim/engine/registry.mts";
import { prepare, route } from "../../trials/keeper238-0.4/transport238.mts";
import { synthetic } from "../sprintSkills238.mts";
import { games } from "./shots.mjs";
import { interval, spread, sum } from "./stats.mjs";

if (!isMainThread) {
  const out = [];
  for (const seed of workerData.seeds) {
    const row = { seed };
    for (const { setup } of games(seed, seed))
      for (const side of [0, 1])
        for (const rating of [55, 95]) {
          const s = structuredClone(setup);
          for (const p of s.teams[side].players)
            if (p.position === "G") p.ratings.goaltending = rating;
          const input = prepare(s, synthetic(s, { seed, arm: "cohort" }));
          for (const [name, r] of [
            ["candidate", await route.result(input, [])],
            ["stock", await engine().result(s, [])],
          ]) {
            const q = (row[name + rating] ??= { games: 0 });
            const add = (k, n) => (q[k] = (q[k] ?? 0) + n);
            const [mine, foe] = [r.final.teams[side], r.final.teams[1 - side]];
            const goals = (i) =>
              r.events.filter((e) => e.type === "goal" && e.side === ["home", "away"][i]).length;
            add("games", 1);
            add("against", goals(1 - side));
            add("scored", goals(side));
            add("shotsAgainst", foe.shots);
            add("shotsFor", mine.shots);
            add("hits", mine.hits + foe.hits);
            add("pim", mine.pim + foe.pim);
            add("powerPlayAgainst", foe.ppGoals);
          }
        }
    out.push(row);
  }
  parentPort.postMessage(out);
} else {
  const rows = await spread(new URL(import.meta.url), 9640001, 9640064);
  const per = (arm, k) => (x) => sum(x, (r) => r[arm][k]) / sum(x, (r) => r[arm].games);
  const out = {
    version: route.info.version,
    gamesInEachArm: sum(rows, (r) => r.candidate55.games),
  };
  const keys = Object.keys(rows[0].candidate55).filter((k) => k !== "games");
  for (const e of ["candidate", "stock"]) {
    out[e] = {};
    for (const k of keys) {
      const rise = (x) => per(e + 95, k)(x) - per(e + 55, k)(x);
      out[e][k] = {
        at55: per(e + 55, k)(rows),
        at95: per(e + 95, k)(rows),
        change: rise(rows),
        range: interval(rows, rise),
      };
    }
  }
  const share = out.candidate.against.change / out.stock.against.change;
  const gates = {
    "C1 fewer goals against": out.candidate.against.range[1] < 0,
    "C2 share of 0.35.0": share >= 0.5 && share <= 1.5,
  };
  for (const k of ["shotsAgainst", "shotsFor", "hits", "pim"])
    gates["C3 " + k] = Math.abs(out.candidate[k].change / out.candidate[k].at55) < 0.1;
  Object.assign(out, { share, gates, passed: Object.values(gates).every(Boolean) });
  const text = JSON.stringify(out, (_, v) => (typeof v === "number" ? +v.toFixed(4) : v), 1);
  const file = process.argv.find((x) => x.startsWith("--json="))?.slice(7);
  if (file) writeFileSync(file, text + "\n");
  console.log(text);
}
