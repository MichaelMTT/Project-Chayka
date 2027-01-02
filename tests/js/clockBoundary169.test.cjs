const test = require("node:test"),
  assert = require("node:assert/strict");
const { LiveMatch } = require("../../src/renderer/engine/live.mts");
const { ClockMatch } = require("../../scripts/clockBoundary169.mjs");
const { setupOf } = require("../../scripts/realism-moments-169.mjs");

function fixture(
  Type,
  kind,
  clock = 1,
  period = 2,
  tracking = true,
  playoff = false,
  tied = false,
) {
  const setup = setupOf("base", 23812);
  setup.rules.playoff = playoff;
  const m = new Type(setup, tracking);
  while (m.phase !== "play" && m.tick < 500) m.run(m.tick + 1, () => {});
  assert.equal(m.phase, "play");
  m.period = period;
  m.clock = clock;
  if (period === 3 && !tied) m.teams[0].score = 1;
  const p = m.teams[0].ice[0];
  m.holder = p;
  const original = m.carry;
  m.carry = function () {
    this.carry = original;
    if (kind === "delayed") this.foul(this.teams[1].ice[0], p, "Holding");
    else if (kind === "penalty") this.foul(p, this.teams[1].ice[0], "Cross-checking");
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

test("a delayed call is recorded in the expiring period, before centre ice is reset", () => {
  const { m, start } = fixture(ClockMatch, "delayed");
  assert.deepEqual(
    m.events.slice(start).map((e) => [e.type, e.period, e.clock]),
    [
      ["penalty", 2, 0],
      ["period-end", 2, 0],
    ],
  );
  m.run(m.tick + 1, () => {});
  assert.deepEqual(m.dead.spot, { x: 0, y: 0 });
  assert.equal(m.teams[1].box.short, 1);
  assert.equal(m.events.slice(start).filter((e) => e.type === "penalty").length, 1);
  const old = fixture(LiveMatch, "delayed").m;
  old.run(old.tick + 1, () => {});
  assert.equal(old.events.find((e) => e.type === "penalty").period, 3);
});
test("private clock version preserves an unaffected stock game and the stock registry", async () => {
  const { clockEngine } = await import("../../scripts/clockEngine169.mjs");
  const e = await clockEngine(),
    stock = require("../../src/renderer/sim/engine/liveEngine.mts").liveEngine;
  assert.equal(stock.info.version, "0.35.0");
  assert.equal(e.info.preview, true);
  const s = setupOf("base", 871000);
  const a = await e.result(s),
    b = await stock.result(s);
  assert.deepEqual({ ...a, engine: b.engine }, b);
});
test("full synthetic clock fixture has matching watched, saved and headless reports", async () => {
  const { load } = await import("../../scripts/clockEngine169.mjs");
  const e = await load(true),
    s = setupOf("base", 871000);
  const game = await e.open(s),
    batch = await game.advance(Infinity),
    r = game.report();
  assert.equal(r.engine.version, "0.36.0-lab.clock.2.fixture");
  const h = await e.result(s);
  assert.deepEqual(h, { ...r, events: r.events.filter((x) => x.type !== "pass") });
  const end = batch.events.filter((x) => x.period === 2 && x.clock === 0);
  assert.deepEqual(
    end.map((x) => x.type),
    ["stoppage", "penalty", "period-end"],
  );
  const next = batch.events.find((x) => x.period === 3 && x.type === "faceoff");
  assert.deepEqual([next.clock, next.strength], [1200, "4v5"]);
  assert.equal(
    batch.frames.some((x) => x.clock < 0),
    false,
  );
  const horn = batch.states.find((x) => x.t === end[2].t);
  const restart = batch.states.filter((x) => x.t <= next.t).at(-1);
  assert.deepEqual(horn.penalties, restart.penalties);
  assert.equal(horn.penalties[0].remaining, 120);
  const times = (x) => Object.values(x.players).map((p) => p.toi);
  assert.deepEqual(times(horn), times(restart));
  assert.equal(batch.frames.find((f) => f.t === next.t).activeCount, 11);
  for (const period of [1, 2, 3]) {
    const ticks = batch.frames.filter((f) => f.period === period && f.running);
    assert.equal(ticks.length, 12000);
    assert.equal(ticks.at(-1).clock, 0.1);
  }
  const replay = await e.open(JSON.parse(JSON.stringify(s)), []);
  await replay.advance(end[2].t);
  await replay.advance(next.t);
  await replay.advance(Infinity);
  assert.deepEqual(replay.report(), r);
  replay.close();
  game.close();
});

for (const playoff of [false, true])
  test(
    "a minor survives the tied regulation horn into " +
      (playoff ? "playoff 5v4" : "regular 4v3") +
      " overtime",
    () => {
      const { m, start } = fixture(ClockMatch, "penalty", 1, 3, true, playoff, true);
      assert.equal(m.pending, true);
      assert.equal(m.done, false);
      m.run(m.tick + 1, () => {});
      assert.equal(m.period, 4);
      assert.equal(m.clock, playoff ? 12000 : 3000);
      assert.deepEqual(
        m.teams.map((t) => t.count),
        playoff ? [4, 5] : [3, 4],
      );
      assert.equal(m.state().penalties[0].remaining, 120);
      assert.deepEqual(
        m.events.slice(start).map((e) => e.type),
        ["stoppage", "penalty", "period-end", "period-start"],
      );
    },
  );
