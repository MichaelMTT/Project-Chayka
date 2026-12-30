// node scripts/runtime-math-sample.mjs [game count]. Interleave old/new runs
// and reverse their order every pair. No recorded games or external data.
import { engineFor } from "../src/renderer/sim/engine/registry.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
const league = createLeague({ ...defaultConfig(), seed: 100 });
const games = Number(process.argv[2] ?? 512);
if (!Number.isInteger(games) || games < 2 || games > league.schedule.length)
  throw Error("Choose 2 to " + league.schedule.length + " games.");
const engines = ["0.21.0", "0.23.0"].map((version) => engineFor({ id: "blue-line-live", version }));
const rows = [];
for (let i = -4; i < games; i++) {
  const setup = setupFor(league, league.schedule[Math.max(0, i)]);
  setup.seed = 7001 + i;
  const pair = [];
  for (const j of i % 2 ? [1, 0] : [0, 1]) {
    const start = performance.now();
    const report = await engines[j].result(setup);
    const ms = performance.now() - start;
    const total = (key) => report.final.teams.reduce((sum, t) => sum + t[key], 0);
    pair[j] = {
      goals: report.score[0] + report.score[1],
      shots: total("shots"),
      pp: total("ppGoals"),
      chances: total("ppChances"),
      ms,
    };
  }
  if (i >= 0) rows.push(pair);
}
for (const [j, engine] of engines.entries()) {
  const sum = (k) => rows.reduce((s, pair) => s + pair[j][k], 0);
  const pp = (100 * sum("pp")) / sum("chances");
  console.log(engine.info.version, {
    games,
    goals: sum("goals") / games,
    shots: sum("shots") / games,
    ppGoals: sum("pp"),
    chances: sum("chances"),
    pp,
    pk: 100 - pp,
    ms: sum("ms") / games,
  });
}
for (const key of ["goals", "shots", "ms"]) {
  const deltas = rows.map(([before, after]) => after[key] - before[key]);
  const mean = deltas.reduce((s, v) => s + v, 0) / games;
  const se = Math.sqrt(deltas.reduce((s, v) => s + (v - mean) ** 2, 0) / (games * (games - 1)));
  console.log(key, { meanDifference: mean, pairedStandardError: se });
}
