const test = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/";
const fixture = require("./replayLineup.cjs");
const modules = Promise.all([
  import("../../src/renderer/engine/live.mts"),
  import(root + "engine/registry.mts"),
]);
const setup = () => {
  const input = fixture(7002);
  for (const { lines: l } of input.teams) {
    const rows = (f) => [0, 1].map((i) => f(l.forwards[i + 1], l.defence[i + 1]));
    l.threeOnThree = rows(([w, c], [d]) => [c, w, d]);
    l.fourOnFour = rows(([w, c], [d, r]) => [c, w, d, r]);
    l.powerPlayFour = rows(([w, c, r], [d]) => [d, w, c, r]);
    l.penaltyKillThree = rows(([, c], [d, r]) => [c, d, r]);
  }
  return input;
};
const run = (m, t) => m.run(t, () => {});
const queue = (unit, index) => ({ type: "next-unit", request: { unit, index } });

test("7002 OT keeps the open entry rather than feeding a trailing skater, with a closing-lane exception", async () => {
  const [{ LiveMatch }] = await modules;
  const { LiveMatch: Prior } = await import(root + "engine/frozen/live-0.32.0/live.mts");
  for (const E of [Prior, LiveMatch]) {
    const m = new E(fixture(7002), false);
    m.period = 3;
    m.openPeriod();
    run(m, 33);
    assert.equal(m.holder.id, "p716");
    run(m, 34);
    if (E === Prior) assert.equal(m.flight.to.id, "p701");
    else {
      const p = m.holder;
      assert.equal(p.id, "p716");
      assert.ok(m.aim[0] > 25);
      const t = m.teams[p.i],
        d = m.dir(t.i);
      assert.ok(m.openEntry(p, t, p.x * d, 0));
      const q = m.teams[1 - p.i].ice[0];
      Object.assign(q, { x: p.x + d * 15, y: p.y + 11, vx: 0, vy: p.vy - 14 });
      assert.equal(m.openEntry(p, t, p.x * d, 0), false);
    }
  }
});
test("tired 3-on-3 units can dump under pressure, keep the puck on a free lane, never ice it from their own half", async () => {
  const [{ LiveMatch }] = await modules;
  for (const [x, age, blocked, expected] of [
    [13, 420, true, true],
    [13, 0, true, false],
    [13, 420, false, false],
    [-2, 420, true, false],
  ]) {
    const m = new LiveMatch(setup(), false);
    m.period = 3;
    m.openPeriod();
    m.phase = "play";
    m.tick = 450;
    const [t, foe] = m.teams,
      p = t.ice[0],
      d = m.dir(0);
    t.tactics.entry = "Carry in";
    m.holder = p;
    m.set = null;
    m.rng = () => 0.2;
    for (const a of t.ice) Object.assign(a, { x: 0, y: 1, vx: 0, vy: 0, shiftStart: m.tick - age });
    for (const a of foe.ice) Object.assign(a, { x: d * 56, y: 30, vx: 0, vy: 0 });
    Object.assign(p, { x: x * d, y: 0, vx: d * 18 });
    Object.assign(m.puck, { x: p.x, y: p.y });
    if (blocked) Object.assign(foe.ice[0], { x: (x + 7) * d, y: 0 });
    m.choose(p, t, x);
    assert.equal(
      m.events.some((e) => e.outcome === "dumped"),
      expected,
      [x, age, blocked].join(),
    );
    if (expected) assert.ok(m.puck.vx * d > 0 && m.holder === null);
  }
});
test("all reduced units deploy in slot order and accept a one-shot queued second unit", async () => {
  const [{ LiveMatch }] = await modules;
  for (const [ot, h, a, unit, slots] of [
    [3, 0, 0, "threeOnThree", [1, 0, 3]],
    [4, 0, 0, "fourOnFour", [1, 0, 3, 4]],
    [0, 1, 1, "fourOnFour", [1, 0, 3, 4]],
    [3, 0, 1, "powerPlayFour", [3, 0, 1, 2]],
    [0, 1, 2, "powerPlayFour", [3, 0, 1, 2]],
    [0, 2, 0, "penaltyKillThree", [1, 3, 4]],
    [3, 1, 0, "penaltyKillThree", [1, 3, 4]],
  ]) {
    const input = setup();
    if (ot) input.rules.overtime = { skaters: ot, shootout: true };
    const m = new LiveMatch(input, true);
    if (ot) m.period = 4;
    for (const t of m.teams)
      for (let i = 0; i < (t.i ? a : h); i++)
        t.box.add({ player: t.lines.forwards[3][i], minutes: 2, short: true });
    const home = m.teams[0];
    for (const index of [0, 1]) {
      if (index) m.queueUnit(0, { unit, index });
      m.stop({ x: 0, y: 0 }, 5);
      assert.equal(home.ice.length, slots.length);
      assert.deepEqual(
        slots.map((slot) => home.ice.find((p) => p.slot === slot).id),
        home.lines[unit][index],
      );
      assert.equal(m.state().units[0].reduced, unit);
    }
    assert.deepEqual(
      m.events.filter((e) => e.deployed).map((e) => e.deployed),
      [{ unit, index: 1 }],
    );
    assert.equal(home.queued, undefined);
    home.ice[0].hurt = true;
    m.stop({ x: 0, y: 0 }, 5);
    assert.equal(home.ice.length, slots.length);
    assert.ok(home.ice.every((p) => !p.hurt && !home.box.has(p.id)));
  }
});
test("orders wait through an icing lock, special teams, possession and an interrupted gate", async () => {
  const [{ LiveMatch }] = await modules;
  const m = new LiveMatch(setup(), true),
    [home, away] = m.teams;
  const saved = home.ice.map((p) => p.id);
  home.noChange = true;
  m.queueUnit(0, { unit: "forwards", index: 2 });
  m.stop({ x: 0, y: 0 }, 5);
  m.setLines(0, structuredClone(home.lines));
  assert.deepEqual(
    home.ice.map((p) => p.id),
    saved,
  );
  assert.ok(home.queued);
  m.drop();
  away.box.add({ player: away.lines.forwards[3][0], minutes: 2, short: true });
  m.stop({ x: 0, y: 0 }, 5);
  assert.equal(home.special, "pp");
  assert.ok(home.queued);
  away.box.list = [];
  m.queueUnit(0, null);
  m.stop({ x: 0, y: 0 }, 5);
  m.drop();
  m.queueUnit(0, { unit: "forwards", index: 2 });
  m.holder = home.ice.find((p) => p.slot === 1);
  assert.equal(m.sendQueued(home, false), false);
  m.holder = null;
  m.flight = null;
  m.with = home.side;
  m.puck.x = 15;
  assert.equal(m.sendQueued(home, false), true);
  assert.notEqual(home.line, 2);
  m.queueUnit(0, null);
  assert.equal(m.routes.has(home), false);
  assert.notEqual(home.line, 2);
  m.queueUnit(0, { unit: "forwards", index: 2 });
  assert.equal(m.sendQueued(home, false), true);
  const gate = m.routes.get(home)[0];
  assert.ok(gate.off.on && !gate.on.on);
  assert.ok(!m.events.some((e) => e.deployed));
  m.holder = gate.off;
  m.exchange();
  assert.ok(gate.off.on && !gate.on.on && home.queued);
  m.stop({ x: 0, y: 0 }, 5);
  assert.equal(home.line, 2);
  assert.ok(home.lines.forwards[2].every((id) => home.byId.get(id).on));
  assert.equal(m.events.filter((e) => e.deployed).length, 1);
  home.byId.get(home.lines.forwards[1][1]).hurt = true;
  assert.throws(() => m.queueUnit(0, { unit: "forwards", index: 1 }), /unavailable/);
  m.phase = "shootout";
  assert.throws(() => m.queueUnit(0, { unit: "forwards", index: 2 }), /shootout/);
});
test("moving a wing to centre applies the same actual penalty the editor shows, and an alternate C is exempt", async () => {
  const [{ LiveMatch }] = await modules;
  const { fit } = await import("../../src/renderer/engine/systems.mts");
  for (const alternate of [undefined, "C"]) {
    const input = setup(),
      [wing] = input.teams[0].lines.forwards[0];
    const player = input.teams[0].players.find((p) => p.id === wing);
    player.position = "LW";
    player.alternate = alternate;
    const m = new LiveMatch(input, true);
    const l = structuredClone(input.teams[0].lines);
    const row = l.forwards[0];
    [row[0], row[1]] = [row[1], row[0]];
    m.setLines(0, l);
    const p = m.teams[0].byId.get(wing);
    assert.equal(p.slot, 1);
    assert.equal(p.fit, alternate ? 1 : 0.98);
    assert.equal(p.fit, fit(player.position, 1, alternate));
  }
});
test("#204 queued assignments change live draw skill on deployment only, and restore on return", async () => {
  const [{ LiveMatch }] = await modules;
  const input = setup(),
    l = structuredClone(input.teams[0].lines),
    row = l.forwards[0];
  const player = input.teams[0].players.find((p) => p.id === row[0]);
  player.position = "LW";
  delete player.alternate;
  player.familiarity = { slot: "C", tier: 1 };
  const saved = JSON.stringify(input);
  const game = new LiveMatch(JSON.parse(saved), true),
    team = game.teams[0],
    p = team.byId.get(player.id);
  const natural = p.r("faceoffs"),
    speed = p.r("skating");
  game.phase = "play";
  [row[0], row[1]] = [row[1], row[0]];
  game.setLines(0, l);
  assert.equal(p.r("faceoffs"), natural);
  game.phase = "dead";
  game.setLines(0, l);
  assert.equal(p.slot, 1);
  assert.ok(Math.abs(p.r("faceoffs") - natural * (1 - (0.02 * 2) / 3)) < 1e-9);
  assert.equal(p.r("skating"), speed);
  const inRole = p.r("faceoffs");
  p.slot = 2;
  assert.equal(p.r("faceoffs"), inRole);
  p.slot = 1;
  game.setLines(0, input.teams[0].lines);
  assert.equal(p.r("faceoffs"), natural);
  assert.equal(JSON.stringify(input), saved);
});
test("invalid, replaced and cancelled orders never become deployments. Live, fast and reopened games agree", async () => {
  const [, { engine, engineFor }] = await modules;
  const { MatchController } = await import(root + "match/controller.mts");
  const { archive, verify } = await import(root + "franchise/replay.mts");
  const input = setup(),
    before = structuredClone(input);
  const invalid = structuredClone(input);
  invalid.teams[0].lines.threeOnThree[1][1] = invalid.teams[0].lines.threeOnThree[1][0];
  await assert.rejects(engine().open(invalid), /3-on-3/);
  const c = await MatchController.open(engine(), input);
  try {
    for (const bad of [
      queue("forwards", 4),
      queue("defence", -1),
      queue("goalies", 0),
      queue("threeOnThree", 1.5),
    ]) {
      assert.equal((await c.send("home", bad)).status, "rejected");
    }
    const first = await c.send("home", queue("forwards", 1));
    await c.send("home", { type: "next-unit", request: null });
    assert.equal(c.effect(first), "replaced");
    const order = await c.send("home", queue("forwards", 2));
    assert.equal(order.applies, "next change");
    assert.equal(c.effect(order), undefined);
    await c.advanceTo("end");
    const events = c.events().filter((e) => e.deployed);
    assert.equal(events.length, 1);
    const e = events[0];
    assert.deepEqual(e.deployed, order.command.request);
    assert.equal(c.effect(order).t, e.t);
    const frame = c.tape.frames.find((f) => f.t === e.t);
    assert.ok(
      input.teams[0].lines.forwards[2].every((id) =>
        frame.onIce.slice(0, frame.activeCount).includes(id),
      ),
    );
    for (const f of c.tape.frames) {
      assert.equal(new Set(f.onIce).size, f.onIce.length);
      if (f.carrier) assert.ok(f.onIce.slice(0, f.activeCount).includes(f.carrier));
    }
    assert.equal(c.log.length, 3);
    const quick = await engine().result(input, c.log);
    assert.deepEqual(quick, {
      ...c.report,
      events: c.report.events.filter((e) => e.type !== "pass"),
    });
    const saved = JSON.parse(
      JSON.stringify(
        archive(
          { id: "test", season: 1 },
          { id: input.matchId, date: "2026-01-01" },
          input,
          c.log,
          quick,
        ),
      ),
    );
    const replay = await verify(saved, engineFor);
    assert.equal(replay.info.version, "0.35.0");
    assert.deepEqual(await replay.result(saved.setup, saved.log), quick);
    assert.deepEqual(input, before);
  } finally {
    c.close();
  }
});
