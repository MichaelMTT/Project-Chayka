const assert = require("node:assert/strict");
const test = require("node:test");
const { setup } = require("../fixtures/engine/blue-line-live-0.28.0-takeaway.json");
const current = import("../../src/renderer/engine/live.mts");
test("#154 a neutral-zone interception does not count as a third own-zone loss", async () => {
  const { LiveMatch: Prior } =
    await import("../../src/renderer/sim/engine/frozen/live-0.25.0/live.mts");
  const { LiveMatch } = await current;
  const games = [Prior, LiveMatch].map((Engine) => new Engine(structuredClone(setup), false));
  for (const m of games) m.run(23099, () => {});
  const [old, live] = games;
  assert.deepEqual(live.events, old.events);
  const lost = live.events.filter(
    (e) => e.type === "takeaway" && e.period === 2 && e.side === "home",
  );
  assert.deepEqual(
    lost.map((e) => [e.t, Math.round(e.x * live.dir(1))]),
    [
      [1431.8, -86],
      [1452.5, -7],
      [2292.1, -36],
    ],
  );
  assert.equal(old.teams[1].robbed, 3);
  assert.equal(live.teams[1].robbed, 2);
  for (const game of games) game.run(23100, () => {});
  assert.equal(old.teams[1].tactics.breakout, "Reverse");
  assert.match(old.events.at(-1).text, /reverse breakout/);
  assert.equal(live.teams[1].tactics.breakout, "Stretch pass");
  assert.ok(!live.events.some((e) => e.t === 2310 && e.side === "away" && e.type === "coaching"));
});
test("#154 mirrored blue lines use puck position and preserve genuine pressure responses", async () => {
  const { LiveMatch } = await current;
  for (const side of [0, 1])
    for (const period of [1, 2]) {
      const m = new LiveMatch(structuredClone(setup), false);
      m.period = period;
      const t = m.teams[side],
        other = m.teams[1 - side],
        from = t.ice[0],
        by = other.ice[0],
        d = m.dir(side);
      for (const [pos, who, expected] of [
        [-25, -60, 0],
        [-24, -65, 0],
        [-26, 0, 1],
        [-55, 0, 2],
        [-60, 15, 3],
      ]) {
        m.puck.x = pos * d;
        from.x = who * d;
        m.takeaway(by, from);
        assert.equal(m.events.at(-1).x, m.puck.x);
        assert.equal(t.robbed, expected);
        assert.equal(other.robbed, 0);
        m.bench();
        assert.equal(t.tactics.breakout, expected === 3 ? "Reverse" : "Stretch pass");
      }
      assert.equal(by.stat.takeaways, 5);
      m.setTactics(other.i, { ...other.own, forecheck: "1-2-2" });
      m.bench();
      assert.equal(t.tactics.breakout, "Stretch pass");
    }
});
test("#154 an identical pressure signal respects a user-controlled breakout", async () => {
  const { LiveMatch } = await current;
  const m = new LiveMatch(structuredClone(setup), false);
  const team = m.teams[1];
  team.adapts = false;
  team.robbed = 3;
  m.setTactics(1, { ...team.own, breakout: "Up the boards" });
  m.bench();
  assert.equal(team.tactics.breakout, "Up the boards");
  team.adapts = true;
  m.bench();
  assert.equal(team.tactics.breakout, "Reverse");
  m.openPeriod();
  assert.equal(team.robbed, 0);
  assert.equal(team.tactics.breakout, "Up the boards");
});
