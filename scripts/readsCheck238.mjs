import assert from "node:assert/strict";
import { LiveMatch } from "../trials/sprint238/live.mts";
import { route, prepare } from "../trials/sprint238/transport238.mts";
import { synthetic } from "./sprintSkills238.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
const seed = 8460001,
  l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed }),
  s = setupFor(l, l.schedule[0]);
assert.match(route.info.version, /lab\.(reads|combined|span8-533291db50f32d0c)/);
const matrix = [
  [35, 75],
  [50, 75],
  [65, 75],
  [50, 60],
  [50, 90],
  [35, 60],
  [35, 90],
  [65, 60],
  [65, 90],
];
for (const i of [0, 1]) {
  const rows = matrix.map(([grade, broad]) => {
    const m = new LiveMatch(prepare(s, synthetic(s, { seed, arm: "neutral" })), false);
    const t = m.teams[i],
      foe = m.teams[1 - i],
      d = m.dir(i),
      [p, a, , back] = t.ice,
      q = foe.ice[0],
      g = t.goalie;
    const place = (r, x, y, vx = 0, vy = 0) =>
      Object.assign(r, { x: x * d, y: y * d, vx: vx * d, vy: vy * d, down: 0, busy: 0 });
    const flat = () => {
      for (const r of [...t.ice, ...foe.ice]) place(r, 21, 34);
    };
    flat();
    m.tick = 300;
    m.phase = "play";
    m.clock = 6000;
    for (const z of [p, back, a, g, q]) {
      const raw = z.r.bind(z);
      z.r = (k) =>
        ["passing", "defence", "goaltending", "skating", "puck"].includes(k) ? broad : raw(k);
    }
    const one = (r, name) => {
      m.labDelta = (x, k) => (x === r && name === k ? (grade - 50) / 25 : 0);
    };
    one(a, "offensiveAwareness");
    place(q, 65, 1);
    const support = [65, 6];
    m.findSpace(a, support, d, foe);
    const attack = support[1] - 1;
    const isolated = [55, 27];
    m.findSpace(a, isolated, d, foe);
    assert.deepEqual(isolated, [55, 27]);
    one(back, "defensiveAwareness");
    place(q, -65, -15);
    const cover = [-65, -7];
    m.coverWeak(back, cover, d, q, 15);
    const defence = cover[1] + 15;
    const strong = [-65, -7];
    m.coverWeak(back, strong, d, q, -15);
    assert.deepEqual(strong, [-65, -7]);
    one(back, "gapControl");
    place(back, -15, 0);
    place(q, 3, 0, -10);
    const gap = m.rushGap(back, q, d);
    assert.ok(gap >= 2);
    place(q, 26, 0, -10);
    assert.equal(m.rushGap(back, q, d), 4);
    one(p, "passing");
    flat();
    place(p, -20, 0);
    place(a, 20, 0);
    let passError = 0,
      complete = 0;
    for (let j = 0; j < 100; j++) {
      place(m.puck, -20, 0);
      m.holder = p;
      m.rng = () => (j + 0.5) / 100;
      m.send(p, a, t, 0.8);
      const f = m.flight;
      passError += Math.abs(f.at.y) / 100;
      m.rng = () => 0.25;
      for (let step = 0; step < 10 && m.flight; step++) {
        m.tick++;
        m.puck.x += 0.1 * m.puck.vx;
        m.puck.y += 0.1 * m.puck.vy;
        m.flyPass(f);
      }
      complete += +(m.holder === a);
    }
    one(q, "interception");
    flat();
    place(m.puck, 0, 0);
    place(q, 0, 3);
    const disrupted = (dist, free = false) => {
      place(q, 0, dist);
      let n = 0;
      for (let j = 0; j < 1000; j++) {
        const f = {
          kind: "pass",
          from: p,
          to: a,
          free,
          tried: new Set(),
          forced: true,
          start: { x: -10 * d, y: 0 },
          until: m.tick + 10,
        };
        m.flight = f;
        m.holder = null;
        place(m.puck, 0, 0);
        let first = true;
        m.rng = () => {
          if (first) {
            first = false;
            return (j + 0.5) / 1000;
          }
          return 0.9;
        };
        m.flyPass(f);
        n += +(m.flight === null);
      }
      return n;
    };
    const cuts = disrupted(3);
    assert.equal(disrupted(3.5), 0);
    assert.equal(disrupted(3, true), 0);
    one(g, "outlet");
    flat();
    place(g, -86, 0);
    place(a, -65, 0, 0, 8);
    place(m.puck, -82, 0);
    m.holder = null;
    m.flight = null;
    m.icing = null;
    m.rng = () => 0;
    m.goalieHandles(3);
    assert.ok(Math.abs(Math.hypot(m.puck.vx, m.puck.vy) - 34) < 1e-8);
    const miss = Math.abs(4 - (m.puck.vy * 17) / m.puck.vx);
    m.rng = () => 0.3;
    for (let k = 1; k <= 10 && !m.holder; k++) {
      place(a, -65, 0.8 * k, 0, 8);
      m.tick++;
      m.slide();
    }
    const kept = m.holder === a;
    one(g, "endurance");
    place(g, -86, 0, 0, 0);
    assert.equal(m.loadResponse(g, true), 0);
    assert.equal(m.keeperWork.get(g).cost, 0);
    g.vy = 8 * d;
    for (let step = 0; step < 500; step++) m.loadResponse(g, true);
    const cost = m.keeperWork.get(g).cost;
    const response = m.loadResponse(g, true);
    assert.equal(m.loadResponse(g, false), 0);
    g.vy = 0;
    for (let j = 0; j < 100; j++) m.loadResponse(g, false);
    assert.ok(m.keeperWork.get(g).cost < cost);
    return {
      grade,
      broad,
      attack,
      defence,
      gap,
      passError,
      complete,
      cuts,
      miss,
      kept,
      cost,
      response,
    };
  });
  console.log(
    i,
    JSON.stringify(rows, (k, v) => (typeof v === "number" ? +v.toFixed(4) : v)),
  );
  assert.ok(rows[0].complete < rows[2].complete && !rows[0].kept && rows[2].kept);
  if (
    route.info.version.includes("combined") ||
    route.info.version === "0.36.0-lab.span8-533291db50f32d0c"
  ) {
    for (const [a, b] of [
      [5, 6],
      [7, 8],
    ]) {
      assert.ok(
        Math.abs(rows[a].passError - rows[b].passError) <
          Math.abs(rows[3].passError - rows[4].passError),
      );
      assert.ok(Math.abs(rows[a].cuts - rows[b].cuts) < Math.abs(rows[3].cuts - rows[4].cuts));
    }
    for (const old of [55, 60, 75, 90, 99]) {
      let prior = -Infinity;
      const m = new LiveMatch(prepare(s, synthetic(s, { seed, arm: "neutral" })), false);
      for (let n = -25; n <= 25; n++) {
        const val = m.skillBlend(old, n / 25);
        assert.ok(val > prior);
        prior = val;
        if (!n) assert.equal(val, old);
      }
    }
  }
  const [lo, mid, hi, oldLow, oldHigh] = rows;
  for (const key of ["attack", "cuts", "response"])
    assert.ok(lo[key] < mid[key] && mid[key] < hi[key], key);
  for (const key of ["defence", "gap", "miss", "passError", "cost"])
    assert.ok(lo[key] > mid[key] && mid[key] > hi[key], key);
  for (const key of ["attack", "defence", "gap", "miss", "cost", "response"])
    assert.equal(oldLow[key], oldHigh[key]);
  assert.ok(oldLow.passError > oldHigh.passError && oldLow.cuts < oldHigh.cuts);
  assert.ok(
    hi.attack - lo.attack >= 1 &&
      lo.defence - hi.defence >= 1 &&
      lo.gap - hi.gap >= 1 &&
      hi.cuts - lo.cuts >= 30 &&
      lo.miss - hi.miss >= 1 &&
      hi.passError < lo.passError * 0.9 &&
      hi.cost < lo.cost * 0.95,
  );
}
// Rare late tied cover choice. The shot has already been stopped or is loose.
for (const period of [1, 3]) {
  for (const direction of [-1, 1]) {
    const vector = synthetic(s, { seed, arm: "single", key: "goalie.composure", direction });
    const m = new LiveMatch(prepare(s, vector), false),
      team = m.teams[0],
      g = team.goalie;
    m.phase = "play";
    m.period = period;
    m.clock = 300;
    m.holder = null;
    g.x = m.puck.x = -82 * m.dir(0);
    m.puck.y = g.y;
    m.rng = () => 0.01;
    m.nearest = (i) => (i === 0 ? [team.ice[0], 8] : [m.teams[1].ice[0], 16.5]);
    let stopped = false;
    m.whistle = () => {
      stopped = true;
    };
    m.goalieHandles(5);
    assert.equal(stopped, period === 3 && direction === 1);
  }
}
