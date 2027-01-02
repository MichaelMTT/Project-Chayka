import assert from "node:assert/strict";
import { LiveMatch } from "../trials/sprint238/live.mts";
import { route, prepare } from "../trials/sprint238/transport238.mts";
import { synthetic, takeReads } from "./sprintSkills238.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { engine } from "../src/renderer/sim/engine/registry.mts";
const lane = process.argv.includes("--lane");
const seed = 8423201,
  l = createLeague({ ...defaultConfig(), clubs: 8, games: 28, playoffClubs: 4, seed }),
  s = setupFor(l, l.schedule[0]);
assert.match(route.info.version, /lab\.(contact|combined|span8-533291db50f32d0c)/);
function fixture(i) {
  const m = new LiveMatch(prepare(s, synthetic(s, { seed, arm: "neutral" })), true);
  m.phase = "play";
  m.tick = 500;
  m.clock = 4000;
  const t = m.teams[i],
    f = m.teams[1 - i],
    d = m.dir(i),
    [p, a, b] = t.ice,
    q = f.ice[0];
  m.holder = p;
  for (const r of [...t.ice, ...f.ice])
    Object.assign(r, { x: 0, y: 20, vx: 0, vy: 0, down: 0, busy: 0 });
  Object.assign(m.puck, { x: 45 * d, y: 0 });
  Object.assign(p, { x: 45 * d, y: 0 });
  return { m, t, d, p, q, a, b };
}
for (const i of [0, 1]) {
  for (const offset of [0, 10]) {
    const { m, t, d, p, a, b } = fixture(i);
    Object.assign(a, { x: 81 * d, y: 10 });
    Object.assign(b, { x: 81 * d, y: offset });
    m.rng = () => 0;
    m.shoot(p, t, 0, false);
    assert.equal(m.flight.tip === true, !lane || offset === 0);
    if (m.flight.tip) assert.equal(m.flight.to, lane ? b : a);
  }
  const { m, t, d, p, q, a, b } = fixture(i);
  Object.assign(a, { x: 81 * d, y: 1 });
  Object.assign(b, { x: 81 * d, y: -1 });
  const chosen = m.tipCandidate(t, p, d);
  assert.equal(chosen.id, [a.id, b.id].sort()[0]);
  t.ice.reverse();
  assert.equal(m.tipCandidate(t, p, d), chosen);
  chosen.down = 501;
  assert.notEqual(m.tipCandidate(t, p, d), chosen);
  const movement = [-0.6, 0, 0.6].map((value) => {
    const { m, d, a, q, p } = fixture(i);
    Object.assign(a, { x: 81 * d, y: 0 });
    Object.assign(q, { x: 81 * d, y: 2 });
    m.push = () => {};
    m.labDelta = (r, k) => (r === a && k === "netFront" ? value : 0);
    m.skate();
    assert.ok(Math.abs(q.y - a.y - 2.8) < 1e-8);
    const displacement = Math.abs(a.y);
    m.holder = a;
    assert.equal(m.insideShare(a, q), 0);
    m.holder = p;
    a.x = 40 * d;
    assert.equal(m.insideShare(a, q), 0);
    return displacement;
  });
  assert.ok(movement[0] > movement[1] && movement[1] > movement[2]);
  Object.assign(q, { x: 47 * d, y: 0, vx: -10 * d });
  const threshold = 0.5 + (q.r("physical") + q.a("hitter") - p.r("puck") - p.a("edges")) * 0.004;
  let hits = 0;
  m.hit = () => hits++;
  m.loose = () => {};
  const lost = [-0.6, 0, 0.6].map((value) => {
    m.labDelta = (r, k) => (r === p && k === "strength" ? value : 0);
    let total = 0;
    for (let j = 0; j < 1000; j++) {
      let next = true;
      m.rng = () => {
        if (next) {
          next = false;
          return 0;
        }
        return (j + 0.5) / 1000;
      };
      total += +m.challenge(p);
    }
    return total;
  });
  assert.equal(hits, 3000);
  assert.ok(lost[0] > lost[1] && lost[1] > lost[2] && Math.abs(lost[1] - threshold * 1000) < 1);
  console.log({ i, movement, lost });
}
console.log(route.info.version);
if (!process.argv.includes("--games")) process.exit(0);
const totals = {};
let matched = 0;
for (let j = 0; j < 4; j++) {
  const league = createLeague({
    ...defaultConfig(),
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    seed: seed + j + 1,
  });
  for (const g of league.schedule.slice(0, 4)) {
    const raw = setupFor(league, g);
    const run = (opt) =>
      route.result(prepare(raw, synthetic(raw, { seed: seed + j + 1, ...opt })), []);
    const stamp = (r) => JSON.stringify({ ...r, engine: null });
    const neutral = await run({ arm: "neutral" }),
      base = await engine().result(raw, []);
    assert.deepEqual(neutral, await run({ arm: "unknown" }));
    if (stamp(base) === stamp(neutral)) matched++;
    if (!lane)
      for (const key of ["skater.netFront", "skater.strength"]) {
        takeReads();
        const low = await run({ arm: "single", key, direction: -1 });
        const r = takeReads();
        const high = await run({ arm: "single", key, direction: 1 });
        const row = (totals[key] ??= { changed: 0, calls: 0, opportunities: 0 });
        row.calls += r[key]?.changed ?? 0;
        row.opportunities += +(r[key]?.changed > 0);
        row.changed += +(stamp(low) !== stamp(high));
      }
  }
}
if (!lane) assert.equal(matched, 16);
console.log({ matched, totals });
