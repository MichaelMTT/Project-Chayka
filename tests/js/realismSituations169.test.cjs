const test = require("node:test");
const assert = require("node:assert/strict");
const fixture = require("../fixtures/realism/169-situations.json");
// These record what 0.35.0 does, good or bad. They are not wishes. What a new engine should do is in
// docs/validation/169-engine-situations.md.
const load = () => import("../../scripts/realism-situation-moments-169.mjs");

test("the audited situations play back exactly on the engine that made them", async (t) => {
  const { replay, digest, observe, excerpt, setupHash } = await load();
  assert.deepEqual(fixture.engine, { id: "blue-line-live", version: "0.35.0" });
  assert.equal(fixture.moments.length, 19);
  const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
  for (const m of fixture.moments)
    await t.test(`${m.finding} ${m.id}`, async () => {
      const game = await replay(fixture.engine, m);
      assert.equal(setupHash(game.setup), m.setupHash, "the setup itself has changed");
      const f = game.frames.find((q) => Math.round(q.t * 10) === m.tick);
      assert.deepEqual([f.period, f.clock], [m.period, m.clock]);
      assert.deepEqual(game.score, m.score);
      assert.deepEqual(observe[m.kind](game, m), m.shows);
      assert.deepEqual(excerpt(game, m), m.events);
      assert.equal(digest(game), m.digest);
      // Only watched sessions include routine passes.
      assert.deepEqual(await engineFor(fixture.engine).result(game.setup, game.log), {
        ...game.report,
        events: game.report.events.filter((e) => e.type !== "pass"),
      });
    });
});
test("sending the recorded commands live gives the same receipts and the same game", async () => {
  const { coached, digest } = await load();
  const commanded = fixture.moments.filter((m) => m.commands.length);
  assert.equal(commanded.length, 2);
  for (const m of commanded) {
    const game = await coached(fixture.engine, m);
    assert.deepEqual(
      game.receipts.map(({ at, side, command, status, applies, period, clock }) => ({
        at,
        side,
        command,
        status,
        applies,
        period,
        clock,
      })),
      m.commands,
    );
    assert.equal(digest(game), m.digest);
  }
});
