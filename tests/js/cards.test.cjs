const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all([
      import("../../src/renderer/sim/match/cards.mts"),
      import("../../src/renderer/sim/engine/liveEngine.mts"),
      import("../../scripts/simlab.mjs"),
    ])),
  );
let id = 0;
const event = (type, t, more = {}) => ({
  id: ++id,
  type,
  t,
  period: 1,
  clock: 1200 - t,
  side: "home",
  player: "a",
  text: "",
  ...more,
});
const now = (time, more = {}) => ({ time, speed: 1, ...more });

test("a card never tells what is after the playhead", async () => {
  const { cardAt } = await load();
  const penalty = event("penalty", 100);
  const goal = event("goal", 200);
  assert.equal(cardAt([penalty, goal], now(99)), null);
  assert.equal(cardAt([penalty, goal], now(101)).kind, "penalty");
  assert.equal(cardAt([penalty, goal], now(101, { goal })), null);
  assert.equal(cardAt([penalty, goal], now(101, { replayed: goal })), null);
  assert.equal(cardAt([penalty, goal], now(105)), null, "it leaves after a few seconds");
});

test("the third goal is the hat trick, the second and fourth are not", async () => {
  const { cardAt, goalsBy } = await load();
  const goals = [10, 20, 30, 40].map((t) => event("goal", t));
  const between = event("goal", 25, { side: "away", player: "b" });
  const all = [...goals, between].sort((a, b) => a.t - b.t);
  assert.deepEqual(
    goals.map((goal) => cardAt(all, now(50, { goal })).kind),
    ["goal", "goal", "hat-trick", "goal"],
  );
  assert.equal(cardAt(all, now(50, { goal: goals[3] })).count, 4);
  assert.deepEqual(goalsBy(all, goals[2]), goals.slice(0, 3));
});

test("penalties called together share a card", async () => {
  const { cardAt } = await load();
  const pair = [event("penalty", 60), event("penalty", 60.2, { side: "away", player: "b" })];
  const later = event("penalty", 63);
  assert.deepEqual(cardAt([...pair, later], now(61)).events, pair);
  assert.deepEqual(cardAt([...pair, later], now(63.5)).events, [later]);
});

test("the card is at the end of the ice away from the play", async () => {
  const { cardAt } = await load();
  assert.equal(cardAt([event("penalty", 1, { x: -20 })], now(1)).free, "right");
  assert.equal(cardAt([event("penalty", 1, { x: 20 })], now(1)).free, "left");
});

test("only a save on a good chance gets a card, and it is the goalie's", async () => {
  const { cardAt } = await load();
  const save = (xg) => event("shot", 5, { outcome: "saved", xg, other: "goalie" });
  assert.equal(cardAt([save(0.07)], now(6)), null);
  const card = cardAt([save(0.2)], now(6));
  assert.equal(card.kind, "save");
  assert.equal(card.side, "away");
  // Fast forward leaves time for penalties and goals only.
  assert.equal(cardAt([save(0.2)], now(6, { speed: 16 })), null);
  assert.equal(cardAt([event("penalty", 5)], now(6, { speed: 16 })).kind, "penalty");
});

test("manpower is told from the scorer's side", async () => {
  const { manpower } = await load();
  const cases = [
    ["5v5", "", ""],
    ["5v4", "Power play", "Shorthanded"],
    ["4v4", "4 on 4", "4 on 4"],
    ["6v5", "Extra attacker", "Into the empty net"],
    ["5v6", "Into the empty net", "Extra attacker"],
    [undefined, "", ""],
  ];
  for (const [strength, home, away] of cases) {
    assert.equal(manpower(strength, "home"), home);
    assert.equal(manpower(strength, "away"), away);
  }
});

test("the engine's own goalie changes get the right card", async () => {
  const x = await load();
  const seen = new Set();
  for (let seed = 1; seed <= 12 && !seen.has("pulled"); seed++) {
    const session = await x.liveEngine.open(x.labGame("league", seed));
    const events = [];
    for (let done = false; !done;) {
      const part = await session.advance(session.time + 600);
      events.push(...part.events);
      done = part.done;
    }
    for (const e of events.filter((e) => e.type === "goalie-change"))
      seen.add(x.cardAt([e], now(e.t))?.kind ?? "none:" + e.text.replace(/.* is /, "is "));
  }
  assert.ok(seen.has("pulled"), [...seen].join());
  for (const k of seen) assert.ok(["pulled", "goalie", "none:is back in goal."].includes(k), k);
});

test("#200 viewer cards use the playhead through overtime and recorded seeks", async (t) => {
  const { cardAt, liveEngine, labGame } = await load();
  const { MatchController } = await import("../../src/renderer/sim/match/controller.mts");
  const regulation = [
    event("goal", 10),
    event("goal", 20),
    event("goal", 30, { side: "away", player: "b" }),
    event("goal", 40, { side: "away", player: "c" }),
    event("goal", 50, { side: "away", player: "d" }),
  ];
  const third = event("goal", 3598, { period: 3, clock: 2 });
  const fourth = event("goal", 3604, { period: 4, clock: 296 });
  const tape = [...regulation, third, fourth, event("final", 3604, { period: 4, clock: 296 })];
  const setup = labGame("league", 1);
  const open = (log) => {
    const match = new MatchController(
      { close() {} },
      setup,
      { log, autoReplay: false, speed: 1 },
      liveEngine,
    );
    match.tape.add({ events: structuredClone(tape), frames: [], states: [], done: true });
    t.after(() => match.close());
    return match;
  };
  const shown = (match) =>
    cardAt(match.events(), {
      time: match.time,
      speed: match.replay?.speed ?? match.speed,
      replayed: match.replay?.event,
      goal: match.goal?.event,
    });
  const live = open();
  live.play(true);
  for (const [advance, count, kind] of [
    [11, 1, "goal"],
    [11, 2, "goal"],
    [11, 1, "goal"],
    [11, 1, "goal"],
    [11, 1, "goal"],
    [3550, 3, "hat-trick"],
    [7, 4, "goal"],
  ]) {
    live.tick(advance);
    assert.equal(shown(live)?.kind, kind);
    assert.equal(shown(live)?.count, count);
  }
  assert.equal(live.goal.event.id, fourth.id);
  assert.equal(live.over, false);
  live.tick(4);
  assert.equal(live.over, true);

  const recorded = open([]);
  recorded.setMode("Instant");
  recorded.tick(1);
  assert.equal(recorded.recorded, true);
  recorded.seek(third.t - 1);
  assert.equal(shown(recorded), null);
  recorded.watch(third);
  assert.equal(shown(recorded), null);
  recorded.tick(third.t - recorded.time + 0.1);
  assert.equal(shown(recorded)?.kind, "hat-trick");
  assert.equal(shown(recorded)?.count, 3);
  assert.equal(
    recorded.events().some((e) => e.id === fourth.id),
    false,
  );

  recorded.seek(fourth.t - 0.1);
  assert.equal(recorded.replay, null);
  assert.equal(shown(recorded), null);
  recorded.seek(fourth.t);
  assert.equal(shown(recorded), null);
  assert.equal(recorded.events().filter((e) => e.id === fourth.id).length, 1);
});

test("#200 timed injury, shootout and coincidental penalty cards show only visible events", async () => {
  const { cardAt } = await load();
  const { Tape } = await import("../../src/renderer/sim/match/playback.mts");
  const tape = new Tape();
  const first = event("penalty", 50, { side: "away", player: "b" });
  const second = event("penalty", 50.5, { side: "home" });
  const injury = event("injury", 75, { side: "away", player: "b" });
  const shootout = event("shootout", 100, { outcome: "goal" });
  tape.events.push(first, second, injury, shootout);
  const at = (time, more) => cardAt(tape.eventsTo(time), now(time, more));
  assert.deepEqual(at(50.25)?.events, [first]);
  assert.deepEqual(at(50.75)?.events, [first, second]);
  assert.deepEqual(at(50.25)?.events, [first], "seeking back hides the second call");
  assert.equal(at(74.9, { replayed: injury }), null);
  assert.equal(at(75)?.kind, "injury");
  assert.equal(at(75)?.side, "away");
  assert.equal(at(79), null);
  assert.equal(at(99.9, { replayed: shootout }), null);
  assert.equal(at(100)?.kind, "shootout");
  assert.equal(at(100)?.count, 0, "shootout attempts are outside the game goal tally");
});

test("the clock labels visitors on the left and home on the right regardless of the coach", async () => {
  const { clockStrength } = await load();
  for (const [recorded, expected] of [
    ["4v5", "LAK 5v4 ASH"],
    ["5 on 4", "LAK 4v5 ASH"],
    ["3v5", "LAK 5v3 ASH"],
    ["4v3", "LAK 3v4 ASH"],
    ["4v4", "4 on 4"],
    ["3v3", "3 on 3"],
    ["5v5", "5 on 5"],
    ["6v5", "LAK 5v6 ASH"],
    ["4v6", "LAK 6v4 ASH"],
    ["Shootout", "Shootout"],
    ["Unknown", "Unknown"],
  ])
    assert.equal(clockStrength(recorded, "ASH", "LAK"), expected);
});

test("shootout attempt labels agree with both totals", async () => {
  const { shootoutAttempts } = await load();
  assert.equal(shootoutAttempts(0, 0), "0 goals in 0 attempts");
  assert.equal(shootoutAttempts(0, 1), "0 goals in 1 attempt");
  assert.equal(shootoutAttempts(1, 1), "1 goal in 1 attempt");
  assert.equal(shootoutAttempts(1, 6), "1 goal in 6 attempts");
});
