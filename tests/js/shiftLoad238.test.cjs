// Isolate the skater load term, before any puck interaction or contact.
// This is a counterfactual using the stock tick's own drain, not a gameplay hook.
const test = require("node:test"),
  assert = require("node:assert/strict");
const { LiveMatch } = require("../../src/renderer/engine/live.mts");
const setup = require("./replayLineup.cjs");
const { syntheticProbe } = require("../../scripts/skillMechanisms.mjs");
function load(effort, delta, initial = 90) {
  const input = setup(238),
    m = new LiveMatch(input, false),
    t = m.teams[0],
    p = t.ice[0];
  const other = t.ice[1],
    bench = t.roster.find((q) => !q.on && !q.goalie);
  const route = syntheticProbe(
    { id: "skater.endurance", origin: "synthetic", delta },
    { scope: "skater", opportunity: "loaded shift" },
  );
  assert.equal(!!route, !!delta);
  m.holder = p;
  m.phase = "play";
  m.skate = () => {};
  m.think = () => {};
  m.clock = 10000;
  const stop = new Error("contact boundary");
  m.carry = () => {
    throw stop;
  };
  p.energy = initial;
  p.effort = effort;
  bench.energy = 60;
  const snapshot = () => [p.top, p.stat.toi, other.energy, t.goalie.energy, bench.energy, p.speed];
  const before = snapshot();
  for (let i = 1; i <= 400; i++) {
    m.tick = i;
    const start = p.energy;
    assert.throws(
      () => m.play(),
      (e) => e === stop,
    );
    // Only estimate a drain when the untruncated decrement was observable.
    if (route && p.energy > 5) p.energy = Math.max(5, p.energy + (start - p.energy) * route.delta);
  }
  const end = snapshot(),
    energy = p.energy;
  p.on = false;
  m.rest(t, 1);
  return { before, end, energy, recovery: p.energy - energy };
}
test("skater load probe preserves workload, top, recovery, teammates and goalie", () => {
  for (const effort of [0.8, 1]) {
    const [low, neutral, high] = [-0.05, 0, 0.05].map((d) => load(effort, d));
    assert.ok(low.energy < neutral.energy && neutral.energy < high.energy);
    for (const row of [low, high]) {
      assert.deepEqual(row.before, neutral.before);
      assert.deepEqual(row.end, neutral.end);
      assert.equal(row.recovery, 1);
    }
    assert.ok(Math.abs(high.energy + low.energy - 2 * neutral.energy) < 1e-9);
  }
  assert.ok(load(0.8, 0).energy > load(1, 0).energy);
  for (const d of [-0.05, 0, 0.05]) assert.equal(load(1, d, 5).energy, 5);
});
