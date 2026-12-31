const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const load = async () => ({
  ...(await import(sim + "engine/registry.mts")),
  ...(await import(sim + "franchise/create.mts")),
  ...(await import(sim + "franchise/lines.mts")),
  ...(await import(sim + "franchise/feedback.mts")),
});
async function play(x, k, log = [], seed) {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  const setup = x.setupFor(l, l.schedule[k]);
  if (seed !== undefined) setup.seed = seed;
  return playSetup(x.engine(), setup, log);
}
async function playSetup(engine, setup, log = []) {
  const s = await engine.open(setup, log),
    states = [],
    events = [];
  for (let t = 300, done = false; !done; t += 300) {
    const b = await s.advance(t);
    states.push(...b.states);
    events.push(...b.events);
    ({ done } = b);
  }
  s.close();
  return [setup, states, events];
}

test("every note comes from the numbers of that game", async () => {
  const x = await load();
  for (let k = 0; k < 6; k++) {
    const game = await play(x, k),
      [, states, events] = game,
      end = states.at(-1);
    for (const side of ["home", "away"]) {
      const i = side === "home" ? 0 : 1,
        us = end.teams[i],
        them = end.teams[1 - i];
      const by = Object.fromEntries(x.measures(...game, side).map((m) => [m.key, m]));
      assert.equal(by.chances.value, us.xg - them.xg);
      assert.equal(by.giveaways.value, them.giveaways - us.giveaways);
      assert.equal(by.penalties.value, us.ppChances - them.ppChances);
      const goals = events.filter((e) => e.type === "goal" && e.side === side).length;
      assert.match(by.finishing.text, new RegExp(`scored ${goals} goal`));
      for (const m of x.measures(...game, side)) {
        assert.ok(x.usual[m.key], m.key);
        assert.ok(Number.isFinite(m.value), m.key);
        assert.doesNotMatch(m.text, /undefined|NaN|null/);
      }
      const { good, bad } = x.feedback(...game, side);
      assert.ok(good.length <= 3 && bad.length <= 3);
      assert.ok(good.every((n) => n.unusual > 0) && bad.every((n) => n.unusual < 0));
      assert.deepEqual(x.feedback(...game, side), { good, bad }, "the same game says the same");
    }
  }
});

test("what is good for one bench is bad for the other", async () => {
  const x = await load(),
    game = await play(x, 0);
  const of = (side) => Object.fromEntries(x.measures(...game, side).map((m) => [m.key, m.value]));
  const home = of("home"),
    away = of("away");
  for (const k of ["chances", "penalties", "giveaways"])
    assert.ok(Math.abs(home[k] + away[k]) < 1e-9, k);
});

test("units are judged only until the lines change", async () => {
  const x = await load();
  const [setup, ,] = await play(x, 0);
  const lines = structuredClone(setup.teams[0].lines);
  [lines.forwards[0], lines.forwards[3]] = [lines.forwards[3], lines.forwards[0]];
  const game = await play(x, 0, [{ at: 60, side: "home", command: { type: "lines", lines } }]);
  assert.ok(game[2].some((e) => e.type === "coaching" && e.side === "home"));
  const units = (side) =>
    x.measures(...game, side).filter((m) => m.key === "line" || m.key === "pair").length;
  assert.equal(units("home"), 0);
  assert.ok(units("away") > 0);
});

for (const legacy of [true, false])
  test(
    (legacy ? "Frozen 0.32" : "Current") +
      " tactical responses keep unit evidence and the actual score at the change",
    async () => {
      const x = await load();
      const saved = legacy ? await require("./pre033Inputs.cjs")(5) : null;
      const [setup, states, events] = saved
        ? await playSetup(saved.engine, saved.setup)
        : await play(x, 2, [], 7006); // One forecheck change, at the start of the third.
      const before = JSON.stringify([setup, events, states]);
      const units = (ev) =>
        x.measures(setup, states, ev, "away").filter((m) => ["line", "pair"].includes(m.key));
      const without = events.filter((e) => e.type !== "coaching");
      assert.deepEqual(units(events), units(without));
      assert.ok(units(events).length);
      const periods = (side, ev) =>
        x
          .measures(setup, states, ev, side)
          .filter((m) => m.key === "period")
          .map((m) => m.text);
      const home = periods("home", events),
        away = periods("away", events);
      assert.deepEqual(home.slice(0, 2), periods("home", without).slice(0, 2));
      const change = events.find(
        (e) =>
          e.period === 3 &&
          e.side === "away" &&
          e.type === "coaching" &&
          e.text.includes("2-1-2 forecheck"),
      );
      assert.equal(change.clock, 1200);
      const goals = ["home", "away"].map(
        (side) => events.filter((e) => e.type === "goal" && e.side === side && e.period < 3).length,
      );
      assert.deepEqual(change.score, goals);
      assert.ok(goals[1] < goals[0]);
      if (legacy) assert.deepEqual(goals, [1, 0]);
      const score = goals[1] + "-" + goals[0];
      assert.match(
        home[2],
        new RegExp("Their bench.*1-2-2.*Trailing " + score + ".*20:00.*2-1-2 forecheck"),
      );
      assert.match(
        away[2],
        new RegExp("Your bench.*1-2-2.*Trailing " + score + ".*20:00.*2-1-2 forecheck"),
      );
      assert.doesNotMatch(
        periods(
          "home",
          events.filter((e) => !e.text.includes("forecheck")),
        )[2],
        /bench/,
      );
      assert.equal(JSON.stringify([setup, events, states]), before);
    },
  );
