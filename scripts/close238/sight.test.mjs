import assert from "node:assert/strict";
import test from "node:test";
import { stage } from "./stage.mjs";
import { route } from "./play.mjs";
import { drawVersion } from "../registerDraw238.mts";
assert.ok(
  [
    drawVersion,
    "0.36.0-lab.cue6-3caf5c5c0802b265",
    "0.36.0-lab.cue7-071586654c142ff3",
    "0.36.0-lab.span8-533291db50f32d0c",
  ].includes(route.info.version) || route.info.version.includes("keeper1-"),
);

// Mirror the flight with one draw in fire, no changes to its cover or timing.
// Use the actual steering, push and swept-contact functions at fixed cadence.
function probe(end, out, sign, reveal, kind = "held", tamper = false) {
  const m = stage(),
    d = m.dir(end),
    t = m.teams[end],
    foe = m.teams[1 - end],
    g = foe.goalie,
    p = t.ice[0];
  Object.assign(m, { holder: p, clock: 10000, rebound: 0 });
  Object.assign(p, { x: (89 - out) * d, y: 0 });
  Object.assign(m.puck, { x: p.x, y: 0 });
  Object.assign(g, { x: 86.5 * d, y: 0, tx: 86.5 * d, ty: 0, vx: 0, vy: 0, effort: 1 });
  if (kind === "moving") Object.assign(g, { vy: d * 2, ty: d * 0.7 });
  const q = kind === "block" ? foe.ice[0] : t.ice[1];
  Object.assign(q, {
    x: (kind === "block" ? 89 - out * 0.45 : 85) * d,
    y: kind === "outside" ? 7 : kind === "asymmetric" ? 0.45 : 0,
    down: 0,
  });
  if (reveal === 0) q.y = 40;
  let index = 0;
  m.rng = () =>
    kind === "block" || kind === "miss"
      ? 0
      : ++index === 2
        ? kind === "body"
          ? 0.5 + sign * 0.01
          : sign === 1
            ? 0.99
            : 0.01
        : 0.99;
  m.fire(p, t, kind === "tip" ? "Tip" : "One-timer", 0, { distance: out, angle: 0 }, false);
  const a = m.flight;
  if (kind === "block" || kind === "miss") {
    assert.equal(a.outcome, kind === "block" ? "blocked" : "missed");
    assert.equal(!!a.blocker, kind === "block");
    return;
  }
  assert.equal(a.outcome, "pending");
  if (kind === "tip") {
    assert.equal(a.type, "Tip");
    return;
  }
  assert.equal(Math.sign(a.to.y), sign);
  const initial = a.sight.cover;
  const path = [];
  let intercept = null;
  const plane = m.plane.bind(m);
  m.plane = (f, k) => {
    const h = plane(f, k);
    if (h.saved) intercept = h.u * f.seconds;
    return h;
  };
  const finish = a.end;
  for (let tick = 1; tick <= finish - a.start; tick++) {
    m.tick = a.start + tick;
    if (tick >= reveal) q.y = 40;
    const y = a.to.y;
    if (tamper) a.to.y = -y;
    m.tend(foe, -d);
    a.to.y = y;
    m.push(g, 13, 34);
    path.push([g.ty, g.y, g.vy]);
    if (kind === "occluded" || kind === "body") {
      const u = tick / (finish - a.start);
      q.x = (g.x + (a.from.x + u * (a.to.x - a.from.x))) / 2;
      q.y = (g.y + (a.from.y + u * (a.to.y - a.from.y))) / 2;
    }
    m.flyShot(a);
    if (a.outcome !== "pending") break;
  }
  const first = (axis) => {
    const i = path.findIndex((v) => Math.abs(v[axis]) > 1e-8);
    return i < 0 ? null : (1 + i) / 10;
  };
  return {
    initial,
    first: first(0),
    moved: first(1),
    path,
    intercept,
    cue: a.sight.cue?.at ?? null,
    delay: m.delay(a, g),
    outcome: a.outcome,
  };
}
for (const end of [0, 1]) {
  test(
    "full synthetic occlusion preserves passive saves, forbids predictive steering " + end,
    () => {
      for (const out of [14.69, 14.71, 40, 60])
        for (const sign of [-1, 1]) {
          const edge = probe(end, out, sign, Infinity, "occluded"),
            body = probe(end, out, sign, Infinity, "body");
          for (const r of [edge, body]) {
            assert.equal(r.cue, null);
            assert.equal(r.first, null);
            assert.equal(r.moved, null);
          }
          assert.equal(edge.outcome, "goal");
          assert.equal(body.outcome, "saved");
          assert.ok(body.intercept > 0);
          if (end === 0 && sign === 1) console.log("passive", out, body.intercept);
        }
    },
  );
  test("opposite hidden targets at net " + end, () => {
    for (const out of [14.69, 14.71, 40, 60]) {
      for (const reveal of [0, 1, 3, Infinity]) {
        const a = probe(end, out, -1, reveal),
          b = probe(end, out, 1, reveal);
        assert.equal(a.cue, b.cue);
        assert.equal(a.initial, b.initial);
        assert.equal(a.first, b.first);
        assert.equal(a.moved, b.moved);
        for (const [i, step] of a.path.entries())
          if ((i + 1) / 10 < a.delay) assert.deepEqual(step, b.path[i]);
        if (a.first !== null) assert.ok(a.first >= a.delay);
        if (a.moved !== null) assert.ok(a.moved >= a.delay);
        if (out >= 40 && reveal <= 1) {
          assert.ok(a.moved !== null);
          assert.ok(a.path.at(-1)[1] * b.path.at(-1)[1] < 0);
        }
        if (out === 60 && reveal === 3) {
          assert.equal(a.cue, 0.3);
          assert.equal(a.first, 0.4);
          assert.equal(a.moved, 0.4);
        }
        if (end === 0) console.log(out, reveal, a.cue, a.first, a.moved, a.intercept, a.outcome);
      }
      assert.deepEqual(probe(end, out, 1, Infinity, "outside"), probe(end, out, 1, 0));
      for (const kind of ["block", "miss", "tip"]) probe(end, out, 1, 1, kind);
    }
  });
  test("steering ignores private target, even with asymmetric traffic at net " + end, () => {
    for (const sign of [-1, 1])
      for (const reveal of [0, 3]) {
        const a = probe(end, 60, sign, reveal, "asymmetric");
        assert.deepEqual(probe(end, 60, sign, reveal, "asymmetric", true), a);
        if (reveal === 3) assert.equal(a.cue, 0.3);
      }
  });
}
test("late goalie cover uses composure only under pressure", () => {
  for (const period of [2, 3])
    for (const delta of [-0.4, 0.4]) {
      const m = stage(),
        t = m.teams[0],
        g = t.goalie;
      g.x = -82 * m.dir(0);
      Object.assign(m.puck, { x: g.x, y: g.y });
      m.period = period;
      m.clock = 300;
      m.rng = () => 0.01;
      let calls = 0;
      m.labDelta = (p, k) => {
        if (p === g && k === "composure") {
          calls++;
          return delta;
        }
        return 0;
      };
      m.nearest = (i) => (i === 0 ? [t.ice[0], 8] : [m.teams[1].ice[0], 16.5]);
      m.whistle = () => {
        m.phase = "dead";
      };
      m.flip = () => {};
      m.goalieHandles(5);
      assert.equal(calls, +(period === 3));
      assert.equal(m.phase, period === 3 && delta > 0 ? "dead" : "play");
    }
});

import { spread, count } from "./jump.mjs";
test("swept contact with explicit cue state across both nets", () => {
  const m = stage(),
    original = m.plane.bind(m);
  for (const end of [0, 1])
    for (const cover of [0, 0.5, 1]) {
      m.plane = (a, g) =>
        original(
          {
            ...a,
            sight: {
              cover,
              distance: Math.hypot(a.from.x - g.x, a.from.y - g.y),
              cue: cover === 1 ? undefined : { at: 0, cover },
            },
          },
          g,
        );
      const near = [14.69, 14.71].map((out) => count(m, out, { end, cover }));
      const worst = spread(m, { end, cover }, 0.02);
      console.log({ end, cover, near, worst });
      assert.ok(Math.abs(near[0] - near[1]) <= 1);
      assert.ok(worst.share <= 0.01);
    }
});
test("ongoing generic slide does not track opposite hidden targets before reaction", () => {
  for (const end of [0, 1]) {
    const a = probe(end, 60, -1, 3, "moving"),
      b = probe(end, 60, 1, 3, "moving");
    assert.equal(a.cue, 0.3);
    assert.equal(a.delay, b.delay);
    assert.ok(Math.abs(a.path[0][1]) > 0);
    for (let i = 0; (i + 1) / 10 < a.delay; i++) assert.deepEqual(a.path[i], b.path[i]);
    for (const axis of [0, 1]) {
      const first = a.path.findIndex((v, i) => b.path[i] && v[axis] !== b.path[i][axis]);
      assert.equal(first, 3);
    }
  }
});
