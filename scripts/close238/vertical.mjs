// Why pucks get past: one thing changed at a time on the recorded path of puck and keeper.
// node scripts/sprintBuild238.mjs --cue7; node scripts/close238/vertical.mjs first last [--workers=8]
// The copy of the contact below is checked against the engine on every sampled plane.
import assert from "node:assert/strict";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { LiveMatch as Lab } from "../../trials/sprint238/live.mts";
import { needed } from "./needed.mjs";
import { games, play, route } from "./play.mjs";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** The cue7 contact, with its parts open to change. Returns the clearance, 0 or less is a save. */
export function contact(m, a, g, o = {}) {
  let now = { x: g.x, y: g.y },
    prev = a.previous ?? now;
  if (o.place) [now, prev] = [now, prev].map((p) => o.place(p, a));
  const dx = a.to.x - a.from.x,
    dy = a.to.y - a.from.y,
    n = a.end - a.start,
    step = a.previous ? m.tick - 1 - a.start : 0;
  const vx = dx - (now.x - prev.x) * n,
    vy = dy - (now.y - prev.y) * n,
    rx = a.from.x + (dx * step) / n - prev.x,
    ry = a.from.y + (dy * step) / n - prev.y,
    speed2 = vx * vx + vy * vy;
  const u = clamp(
    step / n + Math.max(0, speed2 ? -(rx * vx + ry * vy) / speed2 : 0),
    0,
    a.previous ? (step + 1) / n : 1,
  );
  const alpha = clamp(n * u - step, 0, 1),
    gx = prev.x + alpha * (now.x - prev.x),
    gy = prev.y + alpha * (now.y - prev.y),
    x = a.from.x + u * dx,
    y = a.from.y + u * dy,
    z = u * (o.rise ?? a.rise),
    sep = Math.hypot(x - gx, y - gy),
    key = z < 1.1 ? "lowCoverage" : dy * (x - gx) - dx * (y - gy) >= 0 ? "glove" : "blocker";
  const delay = o.clear ? 0.08 * (1 - 0.4 * m.labDelta(g, "tracking")) : m.delay(a, g),
    time = a.seconds * u,
    available = o.time ? 9 : Math.max(0, time - delay),
    ready = a.sight.distance / 98 - (0.08 + 0.09 * (o.clear ? 0 : a.sight.cover));
  const block = o.block ?? 1 - clamp(Math.min(o.time ? 9 : ready, available) * 9, 0, 1),
    grade = m.labDelta(g, key) * 0.3,
    far = Math.hypot(dx, dy) * u,
    wrong = o.read
      ? 0
      : Math.abs(a.read ?? 0) *
        Math.min(far, ((1 / 9) * far) / (time || 1)) *
        0.024439 *
        (1 - 0.4 * m.labDelta(g, "tracking")),
    move = Math.max(
      0,
      Math.min(key === "lowCoverage" ? 1 : 1 + (o.arm ?? 0), o.time ? 9 : (time - delay) * 9) -
        Math.max(0, wrong - Math.min(0.31 * wrong, Math.max(0, available * 9 - 1))),
    ),
    drop = 0.6 * m.low238(g);
  const r = { z, sep, key, block, move, available, u };
  const top = o.top?.(block) ?? 3.3,
    base = o.base?.(block) ?? 1.85 + 0.75 * block,
    hand = o.hand?.(block) ?? [1.35, 2],
    wide = o.wide ?? Infinity;
  if (key === "lowCoverage") {
    const hole = 0.3 * (1 - block) - move - grade;
    r.over = sep < hole ? hole - sep : sep - (Math.min(wide, base + move) + grade);
  } else if (
    (sep <= 0.85 + 0.5 * block && z <= top - drop) ||
    (sep <= 0.45 && z <= Math.max(top, 4.2) - drop)
  )
    r.over = -1;
  else r.over = Math.hypot(sep - hand[0], z - hand[1]) - (0.6 + move + grade);
  return r;
}
// Feet along the line from the keeper to the puck's origin
const out = (feet) => (p, a) => {
  const x = a.from.x - p.x,
    y = a.from.y - p.y,
    n = Math.hypot(x, y) || 1,
    k = Math.min(feet, n * 0.5);
  return { x: p.x + (x / n) * k, y: p.y + (y / n) * k };
};
const angle = (p, a) => {
  const net = 89 * Math.sign(a.to.x);
  return { x: p.x, y: (a.from.y * (net - p.x)) / (net - a.from.x || 1) };
};
const hands = (b) => [1.35 + 0.25 * b, 2.5 - 0.8 * b],
  legs = { base: (b) => 1.5 + 1.1 * b, wide: 2.6 };
const tests = {
  "height: same shot at 2 ft": { rise: 2 },
  "posture: fully upright": { block: 0 },
  "posture: fully compact": { block: 1 },
  "depth: 1 ft further out": { place: out(1) },
  "depth: 1 ft further back": { place: out(-1) },
  "angle: on his line": { place: angle },
  "timing: sees it at release": { clear: true },
  "timing: unlimited": { time: true },
  "read: perfect": { read: true },
  "timing and read: unlimited, perfect": { time: true, read: true },
  "shape: shoulders 4.0 ft upright": { top: (b) => 4 - 0.7 * b },
  "shape: arm travels up to 1.6 ft": { arm: 0.6 },
  "shape: hands 2.5 ft upright, 1.7 compact": { hand: hands },
  "shape: legs 1.5 ft upright, 2.6 at most": legs,
  "shape: all but the arm": { top: (b) => 4 - 0.7 * b, hand: hands, ...legs },
};
if (!isMainThread) {
  const { fire, plane, flyShot } = Lab.prototype,
    meta = new WeakMap(),
    rows = [];
  Lab.prototype.fire = function (p, t, type, press, view, breakaway) {
    const rebound = this.tick < this.rebound;
    fire.call(this, p, t, type, press, view, breakaway);
    const a = this.flight;
    if (a?.kind !== "shot" || a.start !== this.tick || a.blocker || !a.keeper) return;
    if (a.outcome === "pending")
      meta.set(a, {
        need: needed(this, a, press, view, rebound),
        distance: view.distance,
        aimed: type !== "One-timer" && type !== "Tip" && !rebound,
        over: Infinity,
        fixed: {},
      });
  };
  Lab.prototype.plane = function (a, g, ...rest) {
    const h = plane.call(this, a, g, ...rest),
      r = meta.get(a);
    if (!r) return h;
    const c = contact(this, a, g);
    // Another body than cue7: only its own results, no comparison.
    if (!route.info.version.includes("cue7-")) {
      if (h.separation - h.reach < r.over)
        Object.assign(r, { ...c, z: h.z, over: h.separation - h.reach });
      return h;
    }
    assert.equal(c.over <= 0, h.saved);
    assert.ok(Math.abs(c.z - h.z) < 1e-9);
    if (c.over < r.over) Object.assign(r, c);
    for (const [k, o] of Object.entries(tests)) r.fixed[k] ||= contact(this, a, g, o).over <= 0;
    // Only the swept plane where he made the save. A later one is not known.
    if (h.saved) r.lost = Object.keys(tests).filter((k) => !r.fixed[k]);
    return h;
  };
  Lab.prototype.flyShot = function (a) {
    const v = flyShot.call(this, a),
      r = meta.get(a);
    if (r && this.tick >= a.end)
      rows.push({ ...r, goal: a.outcome === "goal", type: a.type, rise: a.rise });
    return v;
  };
  for (let seed = workerData.first; seed <= workerData.last; seed += workerData.step)
    for (const g of games(seed)) await play(g, seed, "profile");
  parentPort.postMessage(rows);
} else if (process.argv[1].endsWith("vertical.mjs")) {
  const [first, last] = process.argv.slice(2).map(Number),
    step = +(process.argv.find((x) => x.startsWith("--workers="))?.split("=")[1] ?? 8);
  const rows = (
    await Promise.all(
      Array.from(
        { length: step },
        (_, k) =>
          new Promise((ok, no) =>
            new Worker(new URL(import.meta.url), { workerData: { first: first + k, last, step } })
              .on("message", ok)
              .on("error", no),
          ),
      ),
    )
  ).flat();
  const goals = rows.filter((r) => r.goal),
    pct = (a, f) => ((100 * a.filter(f).length) / a.length).toFixed(0).padStart(4);
  console.log(route.info.version, rows.length, "on net", goals.length, "goals");
  const line = (name, f) => {
    const s = rows.filter(f);
    if (!s.length) return;
    const g = s.filter((r) => r.goal).length,
      need = s.reduce((n, r) => n + r.need, 0);
    console.log(
      name.padEnd(34),
      String(s.length).padStart(5),
      String(g).padStart(4),
      need.toFixed(0).padStart(4),
      ((100 * g) / s.length).toFixed(1).padStart(6) + "%",
      ((100 * need) / s.length).toFixed(1).padStart(5) + "%",
    );
  };
  console.log("height at contact, shots, goals, stock formula expects");
  const edges = [0, 1.1, 2, 2.6, 3, 3.3, 3.6, 4];
  for (const [n, f] of [
    ["all", () => 1],
    ["under 15 ft", (r) => r.distance < 15],
    ["15 to 40 ft", (r) => r.distance >= 15 && r.distance < 40],
  ])
    for (let i = 0; i < edges.length - 1; i++)
      line(
        `${n}, ${edges[i]} to ${edges[i + 1]} ft`,
        (r) => f(r) && r.z >= edges[i] && r.z < edges[i + 1],
      );
  for (const [n, f] of [
    ["compact", (r) => r.block === 1],
    ["between", (r) => r.block > 0 && r.block < 1],
    ["upright", (r) => r.block === 0],
  ])
    for (const [q, h] of [
      ["low", (r) => r.z < 1.1],
      ["middle", (r) => r.z >= 1.1 && r.z < 3.3],
      ["high", (r) => r.z >= 3.3],
    ])
      line(n + ", " + q, (r) => f(r) && h(r));
  if (!route.info.version.includes("cue7-")) process.exit();
  const sets = {
    all: goals,
    near: goals.filter((r) => r.distance < 15),
    high: goals.filter((r) => r.z >= 3.3),
    "near high": goals.filter((r) => r.z >= 3.3 && r.distance < 15),
    middle: goals.filter((r) => r.z >= 1.1 && r.z < 3.3),
    low: goals.filter((r) => r.z < 1.1),
  };
  console.log(
    "share of goals each change alone would stop".padEnd(44),
    ...Object.entries(sets).map(([k, v]) => k + " " + v.length),
  );
  for (const k of Object.keys(tests))
    console.log(k.padEnd(44), ...Object.values(sets).map((s) => pct(s, (r) => r.fixed[k]) + "%  "));
  const saves = rows.filter((r) => !r.goal);
  console.log("saves each shape would lose at that spot, of", saves.length);
  for (const k of Object.keys(tests).filter((k) => k.startsWith("shape")))
    console.log(
      k.padEnd(44),
      ["near", "high", "middle", "low"]
        .map(
          (n) =>
            n +
            " " +
            saves.filter(
              (r) =>
                r.lost?.includes(k) &&
                (n === "near"
                  ? r.distance < 15
                  : n === "high"
                    ? r.z >= 3.3
                    : n === "low"
                      ? r.z < 1.1
                      : r.z >= 1.1 && r.z < 3.3),
            ).length,
        )
        .join("  "),
    );
  console.log(
    "median distance from his middle, high goals",
    sets.high
      .map((r) => r.sep)
      .sort((a, b) => a - b)
      [sets.high.length >> 1].toFixed(2),
    "ft; within 0.85 ft",
    pct(sets.high, (r) => r.sep <= 0.85) + "%",
    "aimed",
    pct(sets.high, (r) => r.aimed) + "%",
  );
}
