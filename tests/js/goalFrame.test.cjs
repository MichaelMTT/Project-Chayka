const test = require("node:test");
const assert = require("node:assert/strict");
const fixture = require("./replayLineup.cjs");
const path = "../../src/renderer/";
const inside = (p) => Math.abs(p.x) > 89 && Math.abs(p.x) < 92.3 && Math.abs(p.y) < 3;
async function setup(seed) {
  const { completeUnits } = await import(path + "sim/franchise/unitLines.mts");
  const s = fixture(seed);
  for (const t of s.teams) t.lines = completeUnits(t.lines);
  return s;
}

test("skaters turn both ways around both goals without stalling, cutting through the posts or losing a clear route", async () => {
  const { LiveMatch } = await import(path + "engine/live.mts");
  const { aroundGoal } = await import(path + "engine/rules.mts");
  const m = new LiveMatch(await setup(7001), false);
  const p = m.teams[0].roster.find((q) => !q.goalie);
  for (const side of [-1, 1]) {
    for (const x of [75, 85, 88, 90, 94, 97])
      for (const y of [-16, -6, -2, 0, 4, 8, 14])
        for (const tx of [75, 86, 90, 95, 97])
          for (const ty of [-17, -8, -2, 0, 4, 6, 13]) {
            if ((x === 90 && Math.abs(y) < 4.4) || (tx === 90 && Math.abs(ty) < 4.4)) continue;
            Object.assign(p, { x: side * x, y, vx: 0, vy: 0, tx: side * tx, ty, effort: 1 });
            const remaining = () => Math.hypot(p.x - p.tx, p.y - p.ty);
            for (let i = 0; i < 50 && remaining() > 1; i++) {
              const a = p.x,
                b = p.y;
              m.push(p, 26, 25);
              assert.ok(Math.hypot(a - p.x, b - p.y) <= 2.601);
              // Inspect the path between ticks as well as the engine sample.
              for (const u of [0.25, 0.5, 0.75, 1])
                assert.ok(!inside({ x: a + (p.x - a) * u, y: b + (p.y - b) * u }));
            }
            assert.ok(remaining() <= 1, JSON.stringify({ side, x, y, tx, ty }));
          }
    assert.equal(aroundGoal({ x: side * 96, y: -15 }, side * 96, 15), undefined);
    assert.equal(aroundGoal({ x: side * 82, y: 8 }, side * 95, 8), undefined);
  }
});

test("contact slides along the frame and a second skater cannot shove a stationary carrier through it", async () => {
  const { slideAtGoal } = await import(path + "engine/rules.mts");
  for (const side of [-1, 1]) {
    const p = { x: side * 91, y: 2, vx: 5, vy: -20 };
    slideAtGoal(p, side * 90, 4.5);
    assert.deepEqual(p, { x: side * 91, y: 4.4, vx: 5, vy: 0 });
  }
  const { LiveMatch } = await import(path + "engine/live.mts");
  const m = new LiveMatch(await setup(7001), false);
  m.run(200, () => {});
  const [p, q] = m.teams[0].ice;
  m.holder = p;
  for (const a of [p, q])
    Object.assign(a, { x: a === p ? 88 : 87.5, y: 0, vx: 0, vy: 0, effort: 0 });
  m.skate();
  assert.equal(m.holder, p);
  assert.equal(p.x, 88);
  assert.ok(q.x < 87.5);
});

test("same 0.33 lead-ins keep the skater outside the goal at 5v5 and on the power play", async () => {
  const { LiveMatch: Old } = await import(path + "sim/engine/frozen/live-0.33.0/live.mts");
  const { LiveMatch } = await import(path + "engine/live.mts");
  const { LiveMatch: Routed } = await import(path + "sim/engine/frozen/live-0.34.0/live.mts");
  for (const [seed, start, id, strength] of [
    [7001, 372, "p714", "5v5"],
    [7002, 504, "p888", "5v5"],
    [7002, 4350, "p876", "4v5"],
  ]) {
    for (const current of [false, true]) {
      const game = new Old(await setup(seed), false);
      game.run(start, () => {});
      assert.equal(game.strength(), strength);
      if (current) {
        Object.setPrototypeOf(game, Routed.prototype);
        game.push = LiveMatch.prototype.push;
        game.skate = LiveMatch.prototype.skate;
      }
      const p = game.teams.flatMap((t) => t.ice).find((q) => q.id === id);
      let hits = 0;
      for (let i = 0; i < 60; i++) {
        game.step();
        if (inside(p)) hits++;
        if (current) for (const t of game.teams) assert.ok(!t.ice.some(inside));
      }
      assert.equal(hits > 0, !current, seed + " " + id);
    }
  }
});
