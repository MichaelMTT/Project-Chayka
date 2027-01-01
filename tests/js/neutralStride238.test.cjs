const assert = require("node:assert/strict");
const test = require("node:test");
const { LiveMatch, DT } = require("../../src/renderer/engine/live.mts");
const { strideStep } = require("../../scripts/neutralStride238.mjs");
const config = Object.freeze({ tick: 10, top: 26, grip: 19 });
const rest = Object.freeze({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  tx: 60,
  ty: 0,
  down: 0,
  goalie: false,
  effort: 1,
});
const cruise = Object.freeze({ ...rest, vx: 26 });
const turn = Object.freeze({ ...rest, tx: 0, ty: 35, vx: 18 });
const probe = (p, key, delta) => strideStep(p, config, { skill: "skater." + key, delta });
const stock = (state) => {
  const p = { ...state };
  LiveMatch.prototype.push.call({ tick: config.tick }, p, config.top, config.grip);
  return p;
};
const axes = ["speed", "acceleration", "agility"];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10);

test("neutral, unused and ineligible strides match the stock integrator exactly", () => {
  for (const p of [
    rest,
    cruise,
    turn,
    { ...rest, x: 85, tx: 95 },
    { ...rest, vx: 12, tx: 1 },
    { ...rest, effort: 0 },
    { ...rest, goalie: true },
    { ...rest, down: 11 },
    { ...turn, y: 37 },
    { ...rest, vx: 9, tx: -60 },
  ]) {
    const expected = stock(p);
    assert.deepEqual(strideStep(p, config), expected);
    for (const key of axes) {
      assert.deepEqual(probe(p, key, 0), expected);
      if (p !== rest && p !== cruise && p !== turn)
        for (const d of [-1, 1]) assert.deepEqual(probe(p, key, d), expected);
    }
  }
});

test("top speed varies only during a free straight stride at speed", () => {
  for (const d of [-1, 0, 1]) {
    const p = probe(cruise, "speed", d);
    near(p.vx, 26 * (1 + 0.05 * d));
    near(p.x, p.vx * DT);
    assert.equal(p.vy, 0);
    for (const state of [rest, turn]) assert.deepEqual(probe(state, "speed", d), stock(state));
  }
});

test("acceleration changes ticks to a common reachable speed without raising the limit", () => {
  const ticks = [-1, 0, 1].map((d) => {
    let p = rest,
      reached = null;
    for (let i = 1; i <= 18; i++) {
      p = probe(p, "acceleration", d);
      if (p.vx >= 14) reached ??= i;
    }
    near(p.vx, 26);
    assert.deepEqual(probe(turn, "acceleration", d), stock(turn));
    assert.deepEqual(probe(cruise, "acceleration", d), stock(cruise));
    return reached;
  });
  assert.deepEqual(ticks, [9, 8, 7]);
});

test("turning redirects an identical approach without adding speed or a straight-line benefit", () => {
  const baseline = stock(turn);
  for (const side of [-1, 1]) {
    const angles = [-1, 0, 1].map((d) => {
      const p = probe({ ...turn, ty: side * 35 }, "agility", d);
      near(Math.hypot(p.vx, p.vy), Math.hypot(baseline.vx, baseline.vy));
      near(p.x, p.vx * DT);
      near(p.y, p.vy * DT);
      for (const state of [rest, cruise])
        assert.deepEqual(probe(state, "agility", d), stock(state));
      return side * Math.atan2(p.vy, p.vx);
    });
    assert.ok(angles[0] < angles[1] && angles[1] < angles[2]);
  }
});

test("oversized, nonfinite, stacked and unrelated interventions fail closed", () => {
  for (const delta of [-1.01, 1.01, Infinity, NaN])
    assert.throws(() => probe(rest, "speed", delta));
  assert.throws(() => probe(rest, "endurance", 1));
  assert.throws(() => probe(rest, "endurance", 0));
  assert.throws(() => strideStep(rest, config, { skill: "skater.speed", delta: 0, extra: true }));
  assert.throws(() =>
    strideStep(rest, config, { skill: "skater.acceleration", delta: 1, bonus: 2 }),
  );
});
test("neutral laboratory strides reproduce a complete 0.35.0 command game", async () => {
  const v = require("../../scripts/vectorLab238.mjs");
  const { startOf, digest } = require("../../scripts/realism-situation-moments-169.mjs");
  const m = require("../fixtures/realism/169-situations.json").moments.find(
    (x) => x.seed === 8089 && x.kind === "commands",
  );
  const setup = startOf(m),
    tape = m.commands.map(({ at, side, command }) => ({ at, side, command }));
  await v.engine();
  let count = 0;
  // Local lab class only. Stock push remains the reference throughout.
  const proto = v.LiveMatch.prototype;
  assert.equal(Object.hasOwn(proto, "push"), false);
  proto.push = function (p, top, grip) {
    const { x, y, vx, vy, tx, ty, goalie, down, effort } = p;
    const out = strideStep(
      { x, y, vx, vy, tx, ty, goalie, down, effort },
      { tick: this.tick, top, grip },
      { skill: "skater." + axes[count++ % 3], delta: 0 },
    );
    Object.assign(p, { x: out.x, y: out.y, vx: out.vx, vy: out.vy });
  };
  try {
    const game = await v.play(setup, tape);
    assert.ok(count > 100000);
    assert.equal(digest(game), m.digest);
    assert.equal(game.exposure.differences, 0);
  } finally {
    delete proto.push;
  }
});
