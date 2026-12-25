const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const load = async () => ({
  ...(await import(sim + "engine/registry.mts")),
  ...(await import(sim + "franchise/create.mts")),
  ...(await import(sim + "franchise/lines.mts")),
  ...(await import(sim + "franchise/feedback.mts")),
});
async function play(x, k, log = []) {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  const setup = x.setupFor(l, l.schedule[k]);
  const s = await x.engine().open(setup, log),
    states = [],
    events = [];
  for (let t = 300, done = false; !done; t += 300) {
    const b = await s.advance(t);
    states.push(...b.states);
    events.push(...b.events);
    ({ done } = b);
  }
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
