const { played } = require("../../src/renderer/engine/curve.mts");
const test = require("node:test"),
  assert = require("node:assert/strict");
const lab = require("../../scripts/vectorLab238.mjs");
const { digest, setupOf } = require("../../scripts/realism-moments-169.mjs");
test("replacing stick checking with each skater's unchanged post-curve quality reproduces all shifts", async () => {
  const s = setupOf("base", 563288),
    players = s.teams.flatMap((t) =>
      t.players
        .filter((p) => p.position !== "G")
        .map((p) => {
          const value = played(p.ratings, p.position).defence;
          return {
            player: p.id,
            skills: {
              "skater.stickChecking": {
                kind: "fictional-prior",
                value,
                low: value - 1,
                high: value + 1,
              },
            },
          };
        }),
    );
  const base = await lab.play(s),
    same = await lab.play(s, [], { version: 2, players });
  assert.ok(same.reads["skater.stickChecking"] > 0);
  assert.equal(digest(base), digest(same));
  for (const k of ["report", "shifts", "contests", "fouls"]) assert.deepEqual(base[k], same[k]);
});
