const test = require("node:test"),
  assert = require("node:assert/strict");
const { LiveMatch } = require("../../src/renderer/engine/live.mts");
const { ClockMatch } = require("../../scripts/clockBoundary169.mjs");
const { setupOf } = require("../../scripts/realism-moments-169.mjs");

function fixture(Type, kind, clock = 1, period = 2, tracking = true) {
  const m = new Type(setupOf("base", 23812), tracking);
  while (m.phase !== "play" && m.tick < 500) m.run(m.tick + 1, () => {});
  assert.equal(m.phase, "play");
  m.period = period;
  m.clock = clock;
  if (period === 3) m.teams[0].score = 1;
  const p = m.teams[0].ice[0];
  m.holder = p;
  const original = m.carry;
  m.carry = function () {
    this.carry = original;
    if (kind === "penalty") this.foul(p, this.teams[1].ice[0], "Cross-checking");
    else if (kind === "whistle") this.whistle("Puck out of play.", null, { x: 0, y: 0 });
  };
  const start = m.events.length;
  m.run(m.tick + 1, () => {});
  return { m, start };
}
for (const tracking of [true, false])
  test(
    "final tick penalty carries into next period without a zero-clock faceoff, tracking " +
      tracking,
    () => {
      const { m, start } = fixture(ClockMatch, "penalty", 1, 2, tracking);
      const old = fixture(LiveMatch, "penalty", 1, 2, tracking);
      assert.equal(old.m.pending, false);
      assert.equal(m.pending, true);
      assert.equal(m.teams[0].box.short, 1);
      const events = m.events.slice(start);
      assert.deepEqual(
        events.filter((e) => e.type === "penalty"),
        old.m.events.slice(old.start).filter((e) => e.type === "penalty"),
      );
      assert.equal(events.filter((e) => e.type === "penalty").length, 1);
      assert.equal(events.filter((e) => e.type === "period-end").length, 1);
      const toi = (g) => g.teams.map((t) => t.roster.map((p) => p.stat.toi));
      const time = toi(m);
      assert.deepEqual(time, toi(old.m));
      m.run(m.tick + 1, () => {});
      assert.equal(m.period, 3);
      assert.equal(m.teams[0].box.short, 1);
      assert.deepEqual(time, toi(m));
      assert.equal(m.events.slice(start).filter((e) => e.type === "faceoff").length, 0);
      const horns = [];
      const original = old.m.buzzer;
      old.m.buzzer = function () {
        horns.push(this.clock);
        return original.call(this);
      };
      old.m.run(old.m.tick + 300, () => {});
      assert.ok(old.m.events.slice(old.start).some((e) => e.type === "faceoff" && e.clock === 0));
      assert.deepEqual(horns, [-1]);
      m.run(m.tick + 200, () => {});
      const draw = m.events.slice(start).find((e) => e.type === "faceoff");
      assert.equal(draw.period, 3);
      assert.ok(draw.clock > 0);
      assert.ok(old.m.events.some((e) => e.type === "period-end"));
    },
  );
test("ordinary horn and normal mid-period stoppages are unchanged, decisive final whistle ends game once", () => {
  for (const [kind, ticks] of [
    ["normal", 1],
    ["whistle", 2],
    ["penalty", 2],
  ]) {
    const a = fixture(ClockMatch, kind, ticks).m,
      b = fixture(LiveMatch, kind, ticks).m;
    assert.deepEqual(a.events, b.events);
    assert.equal(a.pending, b.pending);
  }
  const { m, start } = fixture(ClockMatch, "whistle", 1, 3);
  assert.equal(m.done, true);
  assert.equal(m.events.slice(start).filter((e) => e.type === "final").length, 1);
});
