const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");

for (const [kind, end] of [
  ["0.25.0-playoff", 5012.1],
  ["0.21.0-overtime", 4156.9],
  ["0.25.0-shootout", null],
]) {
  test("#169 replay shows the last frame before returning: " + kind, async (t) => {
    const saved = require("../fixtures/engine/blue-line-live-" + kind + ".json");
    const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
    const { MatchController } = await import("../../src/renderer/sim/match/controller.mts");
    const c = await MatchController.open(engineFor(saved.engine), structuredClone(saved.setup), {
      mode: "Instant",
      log: structuredClone(saved.log),
      autoReplay: false,
    });
    t.after(() => c.close());
    c.play(true);
    for (let i = 0; i < 100 && !c.over; i++) c.tick(0.25);
    assert.ok(c.over);
    const last = c.tape.events.at(-1),
      winner = c.tape.events.findLast((e) => e.type === (end ? "goal" : "shootout"));
    assert.equal(last.type, "final");
    if (end) {
      assert.equal(winner.t, end);
      assert.equal(last.t, end);
    }
    const hash = () => createHash("sha256").update(JSON.stringify(c.tape.events)).digest("hex");
    assert.equal(hash(), saved.events.sha256);
    const report = structuredClone(c.report);
    const shown = [];
    c.subscribe(() => {
      if (c.replay && c.time === c.tape.end) shown.push(c.replay.event.id);
    });
    for (const [dt, speed] of [
      [1 / 30, 1],
      [1 / 60, 4],
      [0.1, 16],
    ]) {
      c.seek(0);
      c.setSpeed(speed);
      c.watch(winner);
      const start = shown.length;
      for (let n = 0; n < 900 && c.replay && c.time < c.tape.end; n++) c.tick(dt);
      assert.equal(c.time, c.tape.end);
      assert.equal(c.replay.event, winner);
      assert.equal(c.shot().frame, c.tape.frames.at(-1));
      assert.equal(c.state(), c.tape.states.at(-1));
      assert.deepEqual(
        c.state().teams.map((t) => t.score),
        saved.report.score,
      );
      assert.equal(c.events().at(-1), last);
      assert.equal(c.events().filter((e) => e.id === winner.id).length, 1);
      assert.deepEqual(shown.slice(start), [winner.id]);
      for (let i = 0; i < 90 && c.replay; i++) c.tick(dt);
      assert.equal(c.replay, null);
      assert.equal(c.time, 0);
      assert.equal(c.playing, false);
    }
    c.seek(1);
    c.watchAll([winner, c.tape.events[1]]);
    c.tick(20);
    assert.equal(c.time, c.tape.end);
    c.tick(1);
    assert.equal(c.replay.event, c.tape.events[1]);
    c.play(false);
    assert.equal(c.time, 1);
    assert.equal(c.playing, false);
    c.watch(winner);
    c.tick(20);
    c.seek(2);
    assert.equal(c.replay, null);
    assert.equal(c.time, 2);
    c.watch(winner);
    c.tick(20);
    await c.skip();
    assert.equal(c.replay, null);
    c.seek(Infinity);
    assert.ok(c.over);
    assert.deepEqual(c.report, report);
    assert.equal(hash(), saved.events.sha256);
  });
}
