const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const fixture = () =>
  structuredClone(require("../fixtures/engine/blue-line-live-0.29.0-receiver.json").setup);

test("seed 7001 bench responds to opponent and score independently at 9:00", async () => {
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const { pressureNote } = await import(sim + "franchise/pressureNote.mts");
  for (const [diff, foe, losses, on, reverse, system, shoot] of [
    [0, "1-1-3", 3, true, false, "1-2-2", false],
    [0, "2-1-2", 2, true, false, "1-2-2", false],
    [0, "2-1-2", 3, true, true, "1-2-2", false],
    [-1, "2-1-2", 3, true, true, "2-1-2", true],
    [1, "2-1-2", 3, true, true, "1-1-3", false],
    [-1, "2-1-2", 3, false, false, "1-2-2", false],
    [-1, "1-1-3", 0, true, false, "2-1-2", true],
  ]) {
    const setup = fixture();
    const [home, away] = setup.teams;
    home.adapts = on;
    away.adapts = false;
    Object.assign(home.tactics, {
      forecheck: "1-2-2",
      shooting: "Balanced",
      breakout: "Up the boards",
    });
    away.tactics.forecheck = foe;
    const m = new LiveMatch(setup, false),
      [a, b] = m.teams;
    m.period = 3;
    m.clock = 5400;
    a.score = 1 + diff;
    b.score = 1;
    a.robbed = losses;
    m.bench();
    m.bench();
    assert.equal(a.tactics.forecheck, system);
    assert.equal(a.tactics.breakout, reverse ? "Reverse" : "Up the boards");
    assert.equal(a.tactics.shooting, shoot ? "Shoot more" : "Balanced");
    assert.equal(m.adjustments.length, Number(reverse || system !== "1-2-2"));
    const report = {
      matchId: setup.matchId,
      pressureTrace: { version: 1, assignments: [], adjustments: m.adjustments },
    };
    const note = pressureNote(setup, report, "home");
    assert.equal(pressureNote(setup, report, "away"), null);
    assert.equal(!!note?.includes("reverse breakout"), reverse);
    if (reverse)
      assert.match(note, /9:00 left in period 3.*2-1-2 forecheck.*3 defensive-zone losses/);
    if (system !== "1-2-2")
      assert.match(note, diff > 0 ? /protect the lead/ : /more shots to chase/);
    else if (!reverse) assert.equal(note, null);
  }
});

test("7002 reverse explanation survives reopen with identical 0.31 gameplay", async () => {
  const setup = fixture();
  setup.seed = 7002;
  for (const team of setup.teams) {
    team.adapts = true;
    team.tactics.breakout = "Up the boards";
    team.tactics.forecheck = "2-1-2";
  }
  const { LiveMatch: Prior } = await import(sim + "engine/frozen/live-0.31.0/live.mts");
  // Compare the recorded trajectory before 0.33 changed zone entry decisions.
  const { LiveMatch } = await import("../../src/renderer/sim/engine/frozen/live-0.32.0/live.mts");
  const { engineFor } = await import(sim + "engine/registry.mts");
  const { archive, verify } = await import(sim + "franchise/replay.mts");
  const { pressureNote } = await import(sim + "franchise/pressureNote.mts");
  const [old, now] = [Prior, LiveMatch].map((E) => new E(structuredClone(setup), true));
  const events = [],
    draws = [];
  let index = 0;
  for (const m of [old, now]) {
    const roll = m.rng;
    m.rng = () => {
      const n = roll();
      if (m === old) draws.push(n);
      else assert.equal(n, draws[index++]);
      return n;
    };
  }
  for (let tick = 500; !old.done; tick += 500) {
    for (const m of [old, now]) m.run(tick, () => {});
    const batch = old.take();
    events.push(...batch.events);
    assert.deepEqual(now.take(), batch);
    assert.equal(index, draws.length);
  }
  const prior = old.report(engineFor({ id: "blue-line-live", version: "0.31.0" }).info, events);
  const report = now.report(engineFor({ id: "blue-line-live", version: "0.32.0" }).info, events);
  const { pressureTrace, engine: info, ...rest } = report;
  assert.deepEqual({ ...rest, engine: prior.engine }, prior);
  assert.equal(pressureNote(setup, prior, "home"), null);
  const note = pressureNote(setup, report, "home");
  assert.match(note, /period 3 .6-0.*reverse breakout.*2-1-2.*3 defensive-zone losses/);
  const saved = JSON.parse(
    JSON.stringify(
      archive(
        { id: "test", season: 2026 },
        { id: setup.matchId, date: "2026-01-01" },
        setup,
        [],
        report,
      ),
    ),
  );
  assert.deepEqual(saved.pressureTrace, pressureTrace);
  const e = await verify(saved, engineFor),
    session = await e.open(saved.setup, saved.log);
  await session.advance(Infinity);
  assert.equal(pressureNote(saved.setup, session.report(), "home"), note);
  session.close();
});
