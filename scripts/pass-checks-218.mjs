// Fixed-state mechanism checks for the 0.25 pass study. Run separately from observers.
import assert from "node:assert/strict";
import { LiveMatch } from "../src/renderer/engine/live.mts";
const proto = LiveMatch.prototype;
function fixture(value, passing = 75, puck = 75) {
  const skater = (x) => ({
    x,
    y: 0,
    vx: 0,
    vy: 0,
    i: 0,
    slot: 0,
    down: 0,
    a: () => 0,
    r: (k) => (k === "passing" ? passing : puck),
    orders: {},
    stat: { passes: 0 },
  });
  const p = skater(0),
    q = skater(10),
    far = skater(20);
  const team = {
    i: 0,
    ice: [p, q, far],
    line: 0,
    chemistry: { forwards: [value] },
    tactics: {},
    count: 5,
    t: { passes: 0 },
  };
  const m = {
    chem: proto.chem,
    dir: () => 1,
    teams: [team, { ice: [], count: 5 }],
    tick: 10,
    puck: { x: 0, y: 0 },
  };
  return { m, p, q, far, team };
}
function recipient(value, draws) {
  const { m, p, far, team } = fixture(value);
  m.rng = () => draws.shift();
  m.send = (_, target) => (m.target = target);
  assert.ok(proto.pass.call(m, p, team, 0));
  return m.target === far;
}
assert.equal(recipient(36, [0.552, 0.5]), false);
assert.equal(recipient(64, [0.552, 0.5]), true);
for (const value of [36, 64]) assert.equal(recipient(value, [0.5, 0.552]), true);
function error(value, passing = 75) {
  const { m, p, far, team } = fixture(value, passing);
  m.rng = () => 0.75;
  m.launch = () => {};
  proto.send.call(m, p, far, team, 0.5);
  return m.flight.at.y;
}
assert.ok(error(36) > error(64));
assert.ok(error(36, 85) < error(36, 75));
function caught(value, roll, puck = 75, incidental = false, special = false) {
  const { m, p, q, far, team } = fixture(value, 75, puck);
  team.special = special;
  m.puck.x = q.x;
  m.rng = () => roll;
  m.passed = () => {};
  m.control = () => {
    m.ok = true;
  };
  proto.flyPass.call(m, {
    from: p,
    to: incidental ? far : q,
    free: true,
    start: { y: 0 },
    until: 12,
  });
  return !!m.ok;
}
assert.equal(caught(36, 0.76), false);
assert.equal(caught(64, 0.76), true);
assert.equal(caught(36, 0.76, 85), true);
for (const value of [36, 64]) {
  assert.equal(caught(value, 0.29, 75, true), true);
  assert.equal(caught(value, 0.31, 75, true), false);
  assert.equal(caught(value, 0.76, 75, false, true), true);
  assert.equal(caught(value, 0.77, 75, false, true), false);
}
console.log(
  "Selection, delivery, intended and incidental control, ratings and special teams passed",
);
