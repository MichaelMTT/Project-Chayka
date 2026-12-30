const test = require("node:test");
const assert = require("node:assert/strict");

async function shift(ot, home, away) {
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const { setup } = require("../fixtures/engine/blue-line-live-0.20.0-power-play.json");
  const input = structuredClone(setup);
  if (ot) input.rules.overtime = { skaters: ot, shootout: true };
  const m = new LiveMatch(input, true);
  if (ot) m.period = 4;
  for (const t of m.teams) {
    const reserves = t.roster.filter((p) => !p.on && !p.goalie);
    for (let i = 0; i < (t.i ? away : home); i++)
      t.box.add({ player: reserves[i].id, minutes: 2, short: true });
  }
  m.stop({ x: 0, y: 0 }, 5);
  m.leaving.clear();
  m.phase = "play";
  for (const t of m.teams)
    for (const p of t.ice)
      Object.assign(p, { shiftStart: -1000, x: 0, y: 12, vx: 0, vy: 0, down: 0, busy: 0 });
  return m;
}
function request(m, t) {
  m.with = t.side;
  m.puck.x = 65 * m.dir(t.i);
  const ids = t.ice.map((p) => p.id).sort();
  m.rotate(t, false);
  assert.deepEqual(t.ice.map((p) => p.id).sort(), ids);
  const r = m.routes.get(t)?.[0];
  assert.ok(r);
  return r;
}
for (const [name, ot, h, a, i, count] of [
  ["power play", 0, 0, 1, 0, 5],
  ["penalty kill", 0, 0, 1, 1, 4],
  ["three-man kill", 0, 2, 0, 0, 3],
  ["four aside", 0, 1, 1, 1, 4],
  ["three aside OT", 3, 0, 0, 0, 3],
  ["four aside OT", 4, 0, 0, 1, 4],
  ["five on three OT", 3, 0, 2, 0, 5],
])
  test(name + " waits for an individual gate and keeps its legal strength", async () => {
    const m = await shift(ot, h, a),
      t = m.teams[i];
    assert.equal(t.ice.length, count);
    const { off, on } = request(m, t);
    const x = (i ? 1 : -1) * [27, 17.5, 8, 22, 12.5][off.slot];
    for (let k = 0; k < 80 && off.on; k++) {
      m.tick++;
      const { x: oldX, y: oldY } = off;
      m.skate();
      assert.ok(Math.hypot(oldX - off.x, oldY - off.y) < 4);
      m.exchange();
      m.snap();
      const f = m.frames.at(-1);
      assert.equal(t.ice.length, count);
      assert.equal(new Set(t.ice.map((p) => p.slot)).size, count);
      assert.equal(f.onIce.includes(on.id), !off.on);
      assert.equal(new Set(f.onIce).size, f.onIce.length);
    }
    assert.ok(on.on && !off.on && m.leaving.has(off));
    assert.ok(Math.hypot(off.x - x, off.y + 42.5) <= 5);
    assert.deepEqual([on.x, on.y], [x, -41]);
    assert.equal(m.frames.at(-1).onIce.at(-1), off.id);
  });
test("OT expiry adds the boxed skater, cancels both plans and resets strength only at the whistle", async () => {
  const m = await shift(3, 0, 1),
    [a, b] = m.teams;
  request(m, a);
  request(m, b);
  const sentence = b.box.list[0];
  sentence.left = 0.1;
  m.tick = 1;
  m.play();
  assert.equal(m.routes.size, 0);
  assert.deepEqual(
    m.teams.map((t) => t.ice.length),
    [4, 4],
  );
  const returning = b.byId.get(sentence.player);
  assert.ok(returning.on && returning.y === 41);
  request(m, b);
  assert.equal(b.ice.length, 4);
  m.stop({ x: 0, y: 0 }, 6);
  assert.equal(m.routes.size, 0);
  assert.deepEqual(
    m.teams.map((t) => t.ice.length),
    [3, 3],
  );
});
test("a live kill abandons a route for possession, danger, a whistle or a goalie change", async () => {
  for (const event of ["carrier", "danger", "whistle", "pull"]) {
    const m = await shift(0, 1, 0),
      t = m.teams[0],
      { off, on } = request(m, t);
    if (event === "carrier") m.holder = off;
    if (event === "danger") m.puck.x = -60 * m.dir(t.i);
    if (event === "whistle") {
      t.noChange = true;
      m.stop({ x: 20, y: 22 }, 6);
    }
    if (event === "pull") m.setNet(1, true);
    m.exchange();
    assert.equal(m.routes.size, 0, event);
    assert.ok(off.on && !on.on, event);
    if (event === "carrier") assert.equal(m.holder, off);
  }
});
