const test = require("node:test");
const assert = require("node:assert/strict");
async function game() {
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { setupFor } = await import("../../src/renderer/sim/franchise/lines.mts");
  const league = createLeague({ ...defaultConfig(), seed: 100 });
  const setup = setupFor(league, league.schedule[0]);
  setup.seed = 7001;
  for (const t of setup.teams) t.adapts = false;
  const m = new LiveMatch(setup, true);
  m.setTactics(0, { ...setup.teams[0].tactics, entry: "Carry in" });
  // Preserve the original lead-in through earlier power plays. Exercise the current
  // selection, approach and exchange from the tick of the five-on-five decision.
  const { LiveMatch: Prior } =
    await import("../../src/renderer/sim/engine/frozen/live-0.20.0/live.mts");
  m.canExchange = Prior.prototype.evenChange;
  // Preserve the original dead-puck motion through the historical setup.
  const { LiveMatch: Whistles } =
    await import("../../src/renderer/sim/engine/frozen/live-0.21.0/live.mts");
  for (const method of ["wait", "skate", "join"]) m[method] = Whistles.prototype[method];
  m.run(2159, () => {});
  for (const method of ["wait", "skate", "join"]) delete m[method];
  delete m.canExchange;
  m.run(2160, () => {});
  return m;
}
test("7001 keeps the tired unit active until individual gates, with a continuous recorded approach", async () => {
  const m = await game(),
    t = m.teams[0];
  const queue = m.routes.get(t);
  assert.equal(queue.length, 3);
  const { off, on } = queue[0],
    energy = off.energy,
    toi = off.stat.toi;
  assert.equal(off.id, "p703");
  assert.equal(on.id, "p704");
  assert.ok(t.ice.some((p) => p.id === "p709"));
  const before = m.frames.at(-1);
  assert.ok(!before.onIce.includes(on.id));
  m.run(2212, () => {});
  const frames = m.frames.slice(-53);
  let last;
  for (const f of frames) {
    const i = f.onIce.indexOf(off.id);
    assert.ok(i >= 0);
    const [x, y] = f.motion.slice(i * 4, i * 4 + 2);
    if (last) assert.ok(Math.hypot(x - last.x, y - last.y) < 4);
    last = { x, y };
    if (f.t < 221.2) {
      assert.ok(i < 5);
      assert.ok(!f.onIce.includes(on.id));
    }
  }
  assert.ok(Math.hypot(last.x + 17.5, last.y + 42.5) <= 5);
  assert.ok(off.energy < energy && off.stat.toi > toi + 5);
  assert.ok(!off.on && on.on && on.shiftStart === 2212);
  assert.deepEqual([on.x, on.y], [-17.5, -41]);
  assert.equal(t.ice.length, 5);
  assert.equal(queue.length, 2);
  assert.equal(frames.at(-1).onIce[12], off.id);
  assert.ok(frames.at(-1).onIce.slice(0, 5).includes(on.id));
  m.run(2213, () => {});
  assert.ok(!m.frames.at(-1).onIce.includes(off.id));
});
test("the five feet apply at the team's gate, with no live puck involvement", async () => {
  const m = await game(),
    t = m.teams[0];
  const { off, on } = m.routes.get(t)[0];
  Object.assign(off, { x: 17.5, y: -41 });
  m.exchange();
  assert.equal(on.on, false);
  off.x = -17.5;
  off.vy = 8;
  m.exchange();
  assert.equal(on.on, false);
  off.vy = -2;
  Object.assign(m.puck, { x: off.x, y: off.y });
  m.exchange();
  assert.equal(on.on, false);
  m.holder = off;
  m.exchange();
  assert.equal(m.holder, off);
  assert.equal(m.routes.has(t), false);
  assert.ok(off.on && !on.on);
});
test("a whistle with an icing lock, net change, in-flight pass or expired route cancels the exchange", async () => {
  for (const cause of ["icing", "pull", "pass", "timeout", "injury", "lines"]) {
    const m = await game(),
      t = m.teams[0],
      { off, on } = m.routes.get(t)[0];
    if (cause === "icing") {
      t.noChange = true;
      m.stop({ x: 69, y: 22 }, 6);
    }
    if (cause === "pull") m.setNet(1, true);
    if (cause === "lines") m.setLines(0, t.lines);
    if (cause === "pass") m.flight = { kind: "pass", to: off };
    if (cause === "timeout") m.tick += 81;
    if (cause === "injury") on.hurt = true;
    m.exchange();
    assert.ok(!m.routes.has(t), cause);
    assert.ok(t.ice.includes(off) && !on.on, cause);
  }
});
