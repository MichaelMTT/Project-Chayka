const test = require("node:test");
const assert = require("node:assert/strict");
const fixture = require("../fixtures/realism/169-moments.json");
// These record what 0.35.0 does, good or bad. They are not wishes. A new engine version keeps them
// true by leaving the old one frozen. What a new engine should do is in docs/validation/169-freeze.md.
const load = () => import("../../scripts/realism-moments-169.mjs");

test("accepted coaching commands survive a serialized 0.35.0 tape", async () => {
  const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
  const { digest } = await load();
  const setup = require("./replayLineup.cjs")(7001);
  const e = engineFor(fixture.engine);
  const watch = await e.open(setup),
    log = [];
  const start = await watch.advance(10);
  for (const command of [
    { type: "tactics", tactics: { shooting: "Shoot more" } },
    { type: "timeout" },
  ]) {
    const r = await watch.send("home", command);
    assert.equal(r.status, "accepted");
    log.push({ at: r.at, side: r.side, command });
  }
  assert.equal((await watch.send("home", { type: "timeout" })).status, "rejected");
  const rest = await watch.advance(Infinity),
    report = watch.report();
  watch.close();
  const stored = JSON.parse(JSON.stringify({ setup, log, engine: fixture.engine }));
  const again = await engineFor(stored.engine).open(stored.setup, stored.log);
  const replayed = await again.advance(Infinity);
  assert.deepEqual(again.report(), report);
  again.close();
  assert.equal(
    digest({ ...replayed, score: report.score }),
    digest({
      frames: start.frames.concat(rest.frames),
      events: start.events.concat(rest.events),
      score: report.score,
    }),
  );
  assert.deepEqual(await e.result(stored.setup, stored.log), {
    ...report,
    events: report.events.filter((e) => e.type !== "pass"),
  });
});

test("the audited moments play back exactly on the engine that made them", async (t) => {
  const { replay, digest, observe } = await load();
  const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
  assert.deepEqual(fixture.engine, { id: "blue-line-live", version: "0.35.0" });
  assert.equal(fixture.moments.length, 14);
  for (const m of fixture.moments)
    await t.test(`${m.finding} ${m.id}`, async () => {
      const game = await replay(fixture.engine, m);
      assert.deepEqual(game.score, m.score);
      assert.deepEqual(observe[m.kind](game, m), m.shows);
      assert.equal(digest(game), m.digest);
      // Watched sessions record routine passes. Headless intentionally omits them.
      const events = game.report.events.filter((e) => e.type !== "pass");
      assert.ok(events.length < game.report.events.length);
      assert.deepEqual(await engineFor(fixture.engine).result(game.setup, []), {
        ...game.report,
        events,
      });
    });
});
test("watching an audited game in steps records the same game", async () => {
  const { replay, digest } = await load();
  const m = fixture.moments[0];
  assert.equal(digest(await replay(fixture.engine, m, 7.3)), m.digest);
});
