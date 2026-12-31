const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const load = async () => ({
  ...(await import(sim + "engine/liveEngine.mts")),
  ...(await import(sim + "engine/registry.mts")),
  ...(await import(sim + "engine/digest.mts")),
  ...(await import(sim + "match/controller.mts")),
  ...(await import("../../scripts/simlab.mjs")),
});

function atBreak(c, period) {
  assert.equal(c.intermission?.period, period);
  assert.equal(c.intermission.type, "period-end");
  assert.equal(c.time, c.intermission.t);
  assert.equal(c.state().period, period);
  assert.equal(c.state().clock, 0);
  assert.equal(c.playing, false);
  assert.equal(c.over, false);
  assert.ok(!c.events().some((e) => e.type === "period-start" && e.period > period));
}

test("live period simulation stops at the horn and preserves coaching and playback settings", async (t) => {
  const x = await load();
  const setup = x.labGame("league", 3);
  const c = await x.MatchController.open(x.liveEngine, setup, {
    mode: "Full match",
    speed: 8,
    autoReplay: false,
    whistles: true,
  });
  t.after(() => c.close());
  const tactic = { type: "tactics", tactics: { shooting: "Shoot on sight" } };
  const request = c.advanceTo("period");
  await c.advanceTo("period");
  const startOrder = await c.send("home", tactic);
  await request;
  assert.equal(startOrder.status, "accepted");
  assert.equal(startOrder.at, 0);
  atBreak(c, 1);
  assert.equal(c.seen, c.time);
  assert.equal(c.ahead, c.time);
  const firstHorn = c.time;

  const cancellation = c.advanceTo("period");
  c.cancelAdvance();
  await cancellation;
  atBreak(c, 1);
  c.tick(20);
  assert.equal(c.time, firstHorn);
  assert.equal(c.advanceTarget, undefined);
  const breakOrder = await c.send("home", {
    type: "tactics",
    tactics: { shooting: "Selective" },
  });
  assert.equal(breakOrder.status, "accepted");
  assert.equal(breakOrder.at, firstHorn);
  assert.equal(breakOrder.period, 1);
  assert.equal(breakOrder.clock, 0);
  assert.deepEqual(c.effect(breakOrder), { t: firstHorn, period: 1, clock: 0 });

  await c.advanceTo("period");
  atBreak(c, 2);
  assert.equal(c.mode, "Full match");
  assert.equal(c.speed, 8);
  assert.equal(c.whistles, true);
  await c.advanceTo("end");
  assert.equal(c.intermission, null);
  assert.equal(c.over, true);
  assert.equal(c.error, "");
  assert.equal(x.digest(c.report), x.digest(await x.liveEngine.result(setup, c.log)));
  assert.notEqual(
    x.digest(c.report),
    x.digest(await x.liveEngine.result(setup, c.log.slice(0, 1))),
  );
});

for (const legacy of [true, false])
  test(
    (legacy ? "Frozen 0.32" : "Current") +
      " period simulation stops before double overtime even when the whole game is already buffered",
    async (t) => {
      const x = await load();
      const { engine, setup } = legacy
        ? await require("./pre033Inputs.cjs")(5001)
        : { engine: x.liveEngine, setup: x.labGame("playoffs", 34) };
      const c = await x.MatchController.open(engine, setup, { mode: "Instant" });
      t.after(() => c.close());
      assert.equal(c.tape.done, true);
      assert.equal(c.seen, 0);
      for (const period of [1, 2, 3, 4]) {
        await c.advanceTo("period");
        atBreak(c, period);
      }
      await c.advanceTo("period");
      assert.equal(c.over, true);
      assert.equal(c.state().period, 5);
      assert.equal(c.report.finish, "OT");
      assert.equal(x.digest(c.report), x.digest(await engine.result(setup)));
      assert.equal(c.events().at(-1).type, "final");
      assert.equal(c.mode, "Instant");
    },
  );

for (const [fixture, periods, finish] of [
  ["0.21.0-overtime", [1, 2, 3], "OT"],
  ["0.25.0-shootout", [1, 2, 3, 4], "SO"],
  ["0.25.0-playoff", [1, 2, 3], "OT"],
]) {
  test(`recorded ${fixture} jumps to each break and the true final without changing the report`, async (t) => {
    const x = await load();
    const saved = require(`../fixtures/engine/blue-line-live-${fixture}.json`);
    const c = await x.MatchController.open(x.engineFor(saved.engine), saved.setup, {
      log: saved.log,
      mode: "Full match",
      autoReplay: false,
    });
    t.after(() => c.close());
    for (const period of periods) {
      await c.advanceTo("period");
      atBreak(c, period);
    }
    await c.advanceTo("period");
    assert.equal(c.over, true);
    assert.equal(c.time, c.tape.end);
    assert.equal(c.intermission, null);
    assert.equal(c.events().at(-1).type, "final");
    assert.equal(c.report.finish, finish);
    assert.deepEqual(c.report.score, saved.report.score);

    const report = structuredClone(c.report);
    c.seek(0);
    await c.advanceTo("period");
    atBreak(c, 1);
    await c.advanceTo("end");
    assert.deepEqual(c.report, report);
  });
}
