import { play } from "./vectorLab238.mjs";
import { startOf } from "./realism-situation-moments-169.mjs";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import assert from "node:assert/strict";
const arms = [
  null,
  "skater.stickChecking",
  "skater.puckControl",
  "skater.interception",
  "goalie.positioning",
];
const fresh = process.argv.includes("--fresh"),
  n = fresh ? 40 : 12;
const leagues = fresh
  ? [518, 519, 520, 521].map((seed) => createLeague({ ...defaultConfig(), seed }))
  : [];
const results = [],
  warnings = [];
for (let i = 0; i < n; i++) {
  const l = leagues[i % 4];
  const s = fresh
    ? structuredClone(setupFor(l, l.schedule[i * 7]))
    : startOf({
        seed: 38240 + i,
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
  if (fresh) {
    s.seed = 512010 + i;
    s.rules = { playoff: false, injuries: false };
    for (const t of s.teams) t.adapts = false;
  }
  const row = [];
  for (const key of arms) {
    const players = s.teams[0].players
      .filter((p) => (p.position === "G") === key?.startsWith("goalie."))
      .map((p) => ({
        player: p.id,
        skills: { [key]: { kind: "fictional-prior", value: 65, low: 53, high: 77 } },
      }));
    const g = await play(structuredClone(s), [], key ? { version: 2, players } : undefined);
    if (g.exposure.differences || g.exposure.releaseChanges || g.exposure.postHornTicks) {
      const w = [
        s.seed,
        key,
        g.exposure.differences,
        g.exposure.releaseChanges,
        g.exposure.postHornTicks,
      ];
      warnings.push(w);
      console.log("warning", w);
    }
    const r = {
      total: g.events.filter((e) => e.type === "penalty").length,
      goals: g.rows.filter((x) => x.outcome === "goal").length,
      shots: g.rows.filter((x) => ["goal", "saved"].includes(x.outcome)).length,
    };
    g.fouls.forEach((f, i) => {
      const a = g.contests[i].stick;
      assert.equal(f.failed, a.tested - a.won);
      assert.ok(f.served <= f.queued && f.queued <= f.hits);
      for (const [k, v] of Object.entries({ tested: a.tested, ...f }))
        r[(i ? "away" : "home") + k] = v;
    });
    r.other = r.total - r.homeserved - r.awayserved;
    assert.ok(r.other >= 0);
    row.push(r);
  }
  results.push(row);
  if (i % 5 === 4) console.log("pairs", i + 1);
}
for (const k of Object.keys(results[0][0])) {
  const totals = arms.map((_, j) => results.reduce((a, b) => a + b[j][k], 0));
  const delta = totals.map((v, j) => {
    const m = (v - totals[0]) / n;
    const half =
      (fresh ? 2.023 : 2.201) *
      Math.sqrt(results.reduce((a, b) => a + (b[j][k] - b[0][k] - m) ** 2, 0) / (n * (n - 1)));
    return m.toFixed(2) + "±" + half.toFixed(2);
  });
  console.log(k, totals.map((v) => +v.toFixed(2)).join(" "), delta.slice(1).join(" "));
}
assert.equal(warnings.length, 0, "Inspect exposure warnings above. All pairs retained.");
