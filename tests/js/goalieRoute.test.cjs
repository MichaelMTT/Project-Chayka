const assert = require("node:assert/strict");
const test = require("node:test");
async function match(seed = 7001, prior = false) {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { setupFor } = await import("../../src/renderer/sim/franchise/lines.mts");
  const { LiveMatch } = prior
    ? await import("../../src/renderer/sim/engine/frozen/live-0.25.0/live.mts")
    : await import("../../src/renderer/engine/live.mts");
  const l = createLeague({ ...defaultConfig(), seed: 100 });
  const s = setupFor(l, l.schedule[0]);
  s.seed = seed;
  for (const t of s.teams) t.adapts = false;
  const m = new LiveMatch(s, true);
  m.setTactics(0, { ...s.teams[0].tactics, entry: "Dump and chase" });
  return m;
}
const at = (m, tick) => m.run(tick, () => {});
function membership(m) {
  const f = m.frames.at(-1);
  const ps = m.teams.flatMap((t) => {
    assert.equal(t.ice.length, t.count + Number(t.pulled));
    assert.equal(t.ice.filter((p) => p.slot === 5).length, Number(t.pulled));
    return t.pulled ? t.ice : [...t.ice, t.goalie];
  });
  assert.equal(f.activeCount, ps.length);
  assert.deepEqual(
    f.onIce.slice(0, f.activeCount),
    ps.map((p) => p.id),
  );
  assert.equal(new Set(f.onIce).size, f.onIce.length);
  if (f.carrier) assert.ok(ps.some((p) => p.id === f.carrier));
  for (const [j, p] of ps.entries())
    assert.deepEqual(
      [...f.motion.slice(j * 4, j * 4 + 4)],
      [p.x, p.y, p.vx, p.vy].map(Math.fround),
    );
}
const gap = (p) => Math.hypot(p.x - (p.i ? 18 : -18), p.y + 42.5);
test("#218 short-handed live pull and return exchange only at the bench", async () => {
  const old = await match(7001, true);
  at(old, 40420);
  assert.equal(old.teams[1].pulled, true);
  assert.ok(gap(old.teams[1].goalie) > 75);
  const m = await match();
  at(m, 40419);
  m.take();
  const t = m.teams[1],
    g = t.goalie;
  let last = { x: g.x, y: g.y };
  for (let tick = 40420; tick <= 40466; tick++) {
    at(m, tick);
    membership(m);
    assert.equal(t.box.short, 1);
    assert.equal(t.pulled, tick === 40466);
    assert.ok(Math.hypot(last.x - g.x, last.y - g.y) < 3);
    last = { x: g.x, y: g.y };
    if (tick === 40440) {
      assert.equal(m.uncovered(t), true);
      assert.ok(!m.leaving.has(g));
    }
  }
  assert.ok(gap(g) <= 5);
  const extra = t.ice.find((p) => p.slot === 5);
  assert.ok(gap(extra) <= 5);
  assert.ok(m.leaving.has(g));
  at(m, 40480);
  m.setNet(1, false);
  assert.ok(gap(extra) > 5);
  for (let tick = 40481; tick <= 40514; tick++) {
    at(m, tick);
    membership(m);
    assert.equal(t.pulled, tick !== 40514);
  }
  assert.ok(gap(extra) <= 5 && gap(g) <= 5);
  assert.ok(m.leaving.has(extra) && !m.leaving.has(g));
  assert.ok(m.uncovered(t));
  assert.deepEqual(
    m.events.filter((e) => e.type === "goalie-change").map((e) => e.t),
    [4046.6, 4051.4],
  );
});
test("#218 cancellation reverses the travelling goalie without creating an extra skater", async () => {
  const m = await match();
  at(m, 40435);
  const t = m.teams[1],
    g = t.goalie;
  const x = g.x;
  m.setNet(1, false);
  assert.equal(g.x, x);
  assert.ok(!m.leaving.has(g));
  at(m, 40480);
  membership(m);
  assert.ok(!t.pulled && !m.uncovered(t));
  assert.ok(g.x > x);
});
test("#218 home return at a whistle and icing restrictions", async () => {
  const m = await match(7006);
  at(m, 39826);
  membership(m);
  const t = m.teams[0];
  assert.ok(t.pulled && gap(t.goalie) <= 5);
  at(m, 40538);
  membership(m);
  assert.equal(m.phase, "dead");
  assert.ok(!t.pulled);
  t.noChange = true;
  m.stop({ x: -69, y: 22 }, 7);
  m.setNet(0, true);
  assert.ok(!t.pulled);
  m.setNet(0, false);
  m.stop({ x: 0, y: 0 }, 7);
  m.setNet(0, true);
  assert.ok(t.pulled);
  t.noChange = true;
  m.stop({ x: -69, y: 22 }, 7);
  m.setNet(0, false);
  assert.ok(!t.pulled);
  assert.equal(t.ice.length, t.count);
});
test("#218 live exchange excludes the pass target, traffic and regular-season overtime return", async () => {
  const m = await match();
  m.setNet(0, true);
  const t = m.teams[0],
    p = t.ice.find((p) => p.slot === 5);
  m.phase = "play";
  m.setNet(0, false);
  Object.assign(p, { x: -18, y: -41, vy: 0 });
  m.flight = { kind: "pass", to: p };
  m.exchangeNet(t, false);
  assert.ok(t.pulled);
  m.flight = null;
  Object.assign(m.puck, { x: p.x, y: p.y });
  m.exchangeNet(t, false);
  assert.ok(t.pulled);
  m.puck.x = 15;
  m.period = 4;
  m.exchangeNet(t, false);
  assert.ok(t.pulled);
  m.stop({ x: 0, y: 0 }, 7);
  assert.ok(!t.pulled);
  assert.equal(t.ice.length, t.count);
});

test("#218 live bench receipts report a pending change and a cancellation", async () => {
  const { liveEngine } = await import("../../src/renderer/sim/engine/liveEngine.mts");
  const input = (await match()).setup;
  const game = await liveEngine.open(input);
  await game.advance(20);
  const command = (pulled) => game.send("home", { type: "empty-net", pulled });
  assert.equal((await command(true)).applies, "next change");
  assert.equal((await command(false)).applies, "immediately");
  game.close();
});
