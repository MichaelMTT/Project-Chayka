const test = require("node:test");
const assert = require("node:assert/strict");
const { startOf, digest, observe } = require("../../scripts/realism-situation-moments-169.mjs");
const { liveEngine: stock } = require("../../src/renderer/sim/engine/liveEngine.mts");
const { candidate, LiveMatch } = require("../../scripts/lab-ot-169.mjs");
const m = require("../fixtures/realism/169-situations.json").moments.find(
  (m) => m.kind === "stillEmpty",
);
const pull = m.commands[0];

function units(setup, frame) {
  const active = frame.onIce.slice(0, frame.activeCount);
  assert.equal(new Set(active).size, active.length);
  return setup.teams.map((team) => {
    const players = team.players.filter((p) => active.includes(p.id));
    const goalies = players.filter((p) => p.position === "G");
    return [players.length - goalies.length, goalies.length];
  });
}

async function play(engine, setup, commands) {
  const session = await engine.open(setup);
  const events = [],
    frames = [],
    receipts = [];
  async function advance(t) {
    const b = await session.advance(t);
    events.push(...b.events);
    frames.push(...b.frames);
  }
  for (const { at, side, command } of commands) {
    await advance(at);
    const r = await session.send(side, command);
    assert.equal(r.status, "accepted");
    receipts.push(r);
  }
  await advance(Infinity);
  const report = session.report();
  session.close();
  const game = { setup, events, frames, score: report.score, receipts };
  const log = JSON.parse(
    JSON.stringify(receipts.map(({ at, side, command }) => ({ at, side, command }))),
  );
  const replay = await engine.open(setup, log);
  const batch = await replay.advance(Infinity);
  assert.deepEqual(replay.report(), report);
  assert.equal(digest({ ...batch, score: report.score }), digest(game));
  replay.close();
  assert.deepEqual(await engine.result(setup, log), {
    ...report,
    events: report.events.filter((e) => e.type !== "pass"),
  });
  return game;
}

test("S10 lab expires the regulation pull only at OT entry and honors a new OT decision", async () => {
  const engine = await candidate();
  assert.equal(stock.info.version, "0.35.0");
  assert.equal(engine.info.version, "0.36.0-lab.s10");
  const setup = startOf(m);
  const old = await stock.open(setup, m.commands);
  const baseline = await old.advance(Infinity);
  const draw = (g) => g.frames.find((f) => f.period === 4 && f.running);
  assert.deepEqual(units(setup, draw(baseline)), [
    [4, 0],
    [3, 1],
  ]);
  const game = await play(engine, setup, m.commands);
  assert.deepEqual(
    game.receipts.map(({ effect, ...r }) => r),
    m.commands,
  );
  const regulation = (g) =>
    digest({
      frames: g.frames.filter((f) => f.period <= 3),
      events: g.events.filter((e) => e.period <= 3),
      score: [],
    });
  assert.equal(regulation(game), regulation(baseline));
  assert.equal(observe.stillEmpty(game, m).tiedWithSecondsLeft, 144.7);
  assert.deepEqual(units(setup, draw(game)), [
    [3, 1],
    [3, 1],
  ]);
  assert.equal(observe.stillEmpty(game, m).overtimeSecondsWithTheNetEmpty, 0);
  const at = game.events.find((e) => e.period === 4 && e.type === "period-start").t;
  const fresh = await play(engine, setup, [pull, { ...pull, at }]);
  assert.equal(fresh.receipts[1].period, 4);
  assert.equal(fresh.receipts[1].clock, 300);
  assert.deepEqual(units(setup, draw(fresh)), [
    [4, 0],
    [3, 1],
  ]);
  const playoffs = startOf(m);
  playoffs.rules.playoff = true;
  const postseason = await play(engine, playoffs, m.commands);
  assert.deepEqual(units(playoffs, draw(postseason)), [
    [5, 1],
    [5, 1],
  ]);
  assert.equal(postseason.frames.find((f) => f.period === 4).clock, 1200);
});

test("carry the actual minor across the break, exclude its server and preserve ordinary intermissions", () => {
  for (const [playoff, period, counts] of [
    [false, 2, [5, 5]],
    [false, 3, [4, 3]],
    [true, 3, [5, 4]],
    [true, 4, [5, 4]],
  ]) {
    const s = startOf(m);
    s.rules.playoff = playoff;
    const g = new LiveMatch(s, true);
    g.run(1, () => {});
    g.period = period;
    g.byPeriod = [Array(period).fill(0), Array(period).fill(0)];
    g.setNet(1, true);
    const away = g.teams[1],
      server = away.ice[0],
      keeper = away.goalie;
    g.penalise(server, undefined, "Tripping", 2, false);
    g.openPeriod();
    assert.equal(away.goalie, keeper);
    assert.equal(away.pulled, period === 2);
    assert.equal(away.box.short, 1);
    assert.equal(away.ice.includes(server), false);
    assert.deepEqual(
      g.teams.map((t) => t.ice.length),
      counts,
    );
    for (const t of g.teams) assert.equal(new Set(t.ice).size, t.ice.length);
  }
});

test("other coached regulation goals and decisions keep the audited game", async () => {
  const other = require("../fixtures/realism/169-situations.json").moments.find(
    (x) => x.seed === 8089,
  );
  const engine = await candidate();
  const setup = startOf(other);
  const session = await engine.open(setup, other.commands);
  const b = await session.advance(Infinity);
  assert.equal(digest({ ...b, score: session.report().score }), other.digest);
  session.close();
});
