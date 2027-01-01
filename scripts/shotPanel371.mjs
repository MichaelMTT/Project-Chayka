import { startOf } from "./realism-situation-moments-169.mjs";
import { observeGame } from "./releaseLab371.mjs";
import { infer } from "./shotPrior371.mjs";
const out = [];
for (let i = 0; i < 12; i++) {
  const setup = startOf({
    seed: 37180 + i,
    setup: {
      shift: [
        {},
        {
          lines: [
            [0, 0],
            [5, -3],
            [-4, 3],
          ][i % 3],
        },
      ],
    },
  });
  const player = setup.teams[0].lines.forwards[0][0];
  const prior = infer(player, { protocol: "synthetic-neutral-look-v1", looks: 4000, shots: 480 });
  const pair = [];
  for (const input of [null, prior.input]) {
    const g = await observeGame(setup, [], input);
    const { looks, chosen, immediate, feeds, late } = g.looks[player];
    if ((input && looks !== g.opportunities) || g.exposure.differences)
      throw Error("Scope mismatch");
    pair.push({
      looks,
      chosen,
      immediate,
      feeds,
      late,
      rate: chosen / looks,
      attempts: g.rows.length,
      scoreboard: g.score[0] + g.score[1],
      goals: g.rows.filter((r) => r.outcome === "goal").length,
      shootouts: Number(g.report.finish === "SO"),
      penalties: g.events.filter((e) => e.type === "penalty").length,
      seconds: g.exposure.ticks / 10,
    });
  }
  out.push(pair);
  if (!i) console.log(JSON.stringify(prior));
}
for (const key of Object.keys(out[0][0])) {
  const totals = [0, 1].map((j) => out.reduce((sum, p) => sum + p[j][key], 0));
  const changes = out.map((p) => p[1][key] - p[0][key]),
    mean = (totals[1] - totals[0]) / out.length;
  const half = 2.201 * Math.sqrt(changes.reduce((n, v) => n + (v - mean) ** 2, 0) / 132);
  console.log(key, totals, mean, half);
}
