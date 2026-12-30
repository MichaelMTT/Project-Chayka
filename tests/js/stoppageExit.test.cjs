const test = require("node:test");
const assert = require("node:assert/strict");
async function game(older = false) {
  const { LiveMatch } = older
    ? await import("../../src/renderer/sim/engine/frozen/live-0.21.0/live.mts")
    : await import("../../src/renderer/engine/live.mts");
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { setupFor } = await import("../../src/renderer/sim/franchise/lines.mts");
  const l = createLeague({ ...defaultConfig(), seed: 100 });
  const s = setupFor(l, l.schedule[0]);
  s.seed = 7001;
  for (const t of s.teams) t.adapts = false;
  const m = new LiveMatch(s, true);
  m.setTactics(0, { ...s.teams[0].tactics, entry: "Carry in" });
  return m;
}
function path(frames, id) {
  return frames
    .filter((f) => f.onIce.includes(id))
    .map((f) => {
      const i = f.onIce.indexOf(id) * 4;
      return [f.motion[i], f.motion[i + 1]];
    });
}
test("7001 sends p888 to the penalty box and p716 to the home bench at the same whistle", async () => {
  const old = await game(true),
    m = await game();
  for (const g of [old, m]) g.run(312, () => {});
  assert.deepEqual(m.events, old.events);
  assert.deepEqual(m.frames.at(-1), old.frames.at(-1));
  assert.ok(m.teams[1].box.has("p888"));
  const clock = m.clock;
  for (const g of [old, m]) {
    while (g.phase === "dead" && g.tick < 500) g.run(g.tick + 1, () => {});
    assert.equal(g.phase, "play");
  }
  const frames = m.frames.slice(312);
  for (const [id, x, y] of [
    ["p888", 6, 42.5],
    ["p716", -22, -42.5],
  ]) {
    const prior = path(old.frames.slice(312), id).at(-1);
    assert.ok(Math.hypot(prior[0] - x, prior[1] - y) > 5);
    const points = path(frames, id);
    assert.ok(points.length > 5);
    for (let k = 1; k < points.length; k++)
      assert.ok(Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]) < 4);
    const [a, b] = points.at(-1);
    assert.ok(Math.hypot(a - x, b - y) <= 2.5);
    assert.ok(!frames.at(-1).onIce.includes(id));
  }
  assert.ok(frames.every((f) => f.clock === clock / 10 && f.carrier === null));
  assert.ok(frames.at(-1).running);
  assert.equal(m.teams[1].ice.length, 4);
  assert.equal(m.teams[1].box.list[0].left, 120);
});
test("a late change outlasts both the old exit timeout and the lineup grace period", async () => {
  const m = await game(),
    t = m.teams[0];
  const p = t.ice[0];
  t.line = 1;
  m.deploy(t, true);
  assert.ok(m.leaving.has(p));
  Object.assign(p, { x: 83, y: 25, vx: 12, vy: 0, down: 20 });
  m.dead.left = 1;
  const clock = m.clock;
  m.run(61, () => {});
  assert.ok(m.leaving.has(p));
  assert.equal(m.phase, "dead");
  assert.equal(m.clock, clock);
  m.run(150, () => {});
  const draw = m.frames.find((f) => f.running);
  assert.ok(draw && !draw.onIce.includes(p.id));
  assert.equal(draw.clock, clock / 10);
});
test("the returning skater accelerates inward from the same penalty door", async () => {
  const m = await game(),
    t = m.teams[0],
    p = t.ice[0];
  t.box.add({ player: p.id, minutes: 2, short: true });
  m.stop({ x: 0, y: 0 }, 7);
  m.run(120, () => {});
  assert.ok(!p.on && !m.leaving.has(p));
  t.box.list[0].left = 0.1;
  m.step();
  assert.equal(t.ice.length, 5);
  assert.deepEqual([p.x, p.y], [-6, 41]);
  assert.ok(p.ty < p.y && p.vy < 0);
});
