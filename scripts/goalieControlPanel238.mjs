// Preregistered synthetic sensitivity, not a skill scale. Six independent
// league seeds x four tactical pairings. No tuning against these outcomes.
import { setup } from "./deviationPanel238.mjs";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { play, record, replay } from "./vectorLab238.mjs";
import { digest } from "./realism-moments-169.mjs";
import assert from "node:assert/strict";
for (let l = 0; l < 6; l++) {
  const league = createLeague({ ...defaultConfig(), seed: 1401 + l });
  for (let j = 0; j < 4; j++) {
    const i = l * 4 + j,
      s = setup(league, i);
    s.seed = 745100 + i;
    for (const v of [null, 60, 90]) {
      const vector =
        v === null
          ? undefined
          : {
              version: 2,
              players: s.teams[0].lines.goalies.map((player) => ({
                player,
                skills: {
                  "goalie.puckHandling": {
                    kind: "fictional-prior",
                    low: v - 12,
                    value: v,
                    high: Math.min(99, v + 12),
                  },
                },
              })),
            };
      const g = await play(s, [], vector);
      if (i === 0) assert.equal(digest(g), digest(await replay(record(s, [], vector))));
      const a = g.retrievals?.[0] ?? [];
      console.log(
        JSON.stringify({
          i,
          v,
          n: a.length,
          won: a.filter((x) => x.won).length,
          flips: a.filter((x) => x.won !== x.baseline).length,
          goals: g.score.reduce((a, b) => a + b, 0),
          attempts: g.rows.length,
          penalties: g.events.filter((e) => e.type === "penalty").length,
          hash: digest(g),
        }),
      );
    }
  }
}
