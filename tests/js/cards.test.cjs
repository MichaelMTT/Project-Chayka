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
