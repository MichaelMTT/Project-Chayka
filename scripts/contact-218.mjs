// Node 24, one worker. Compare only the first intended receiver roll on a flight.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { quickEngine } from "./quick.mjs";
import { LiveMatch } from "../src/renderer/engine/live.mts";
const x = Object.assign(
  {},
  ...(await Promise.all(
    ["art", "core", "create", "season", "lines"].map(
      (n) => import("../src/renderer/sim/franchise/" + n + ".mts"),
    ),
  )),
);
const art = x.artFrom(
  Object.fromEntries(
    ["clubs", "players", "ratings", "coaches"].map((k) => [
      k,
      readFileSync(join(process.argv[2], k + ".csv"), "utf8"),
    ]),
  ),
);
const proto = LiveMatch.prototype;
// Clone the pre-tick graph, preserving shared player references, Sets and Maps.
// Restore the classes with methods. The random stream gets its own cursor.
function fork(m) {
  const { rng, ...state } = m;
  const b = Object.assign(Object.create(proto), structuredClone(state));
  for (const t of b.teams) {
    const source = m.teams[t.i];
    Object.setPrototypeOf(t.box, Object.getPrototypeOf(source.box));
    for (const p of t.roster) Object.setPrototypeOf(p, Object.getPrototypeOf(source.goalie));
  }
  return b;
}
function watch(m, stream, at, contact, level) {
  const seen = new WeakSet(),
    found = new Map();
  let f,
    lastDraw,
    original,
    started = false;
  const idx = () => at;
  const out = {
    retry: 0,
    recaught: 0,
    sameComplete: 0,
    loss: 0,
    attempts: 0,
    shots: 0,
    slot: 0,
    goals: 0,
    xg: 0,
    held: 0,
  };
  m.rng = () => {
    if (at === stream.draws.length) stream.draws.push(stream.next());
    return (lastDraw = stream.draws[at++]);
  };
  m.flyPass = function (pass) {
    f = pass;
    proto.flyPass.call(this, pass);
    f = null;
  };
  m.chem = function (q) {
    const actual = proto.chem.call(this, q);
    if (!f || f.free || q !== f.to) return actual;
    if (contact && started) {
      if (f === original) {
        out.retry++;
        if (lastDraw < 0.5 + q.r("puck") * 0.0035 + actual * 0.09) out.recaught = 1;
      }
      return actual;
    }
    if (seen.has(f)) return actual;
    seen.add(f);
    const t = this.teams[q.i],
      d = this.dir(q.i),
      ax = q.x * d;
    if (
      ax <= 45 ||
      ax >= 86 ||
      this.teams.some((u) => u.count !== 5 || u.pulled || u.special) ||
      this.threes
    )
      return actual;
    const fam = q.slot < 3 ? t.chemistry.forwards[t.line] : t.chemistry.defence[t.pair];
    if (fam == null) return actual;
    const floor = actual - (fam - 36) / 50;
    const base = 0.5 + q.r("puck") * 0.0035;
    const low = base + floor * 0.09,
      high = base + (floor + 0.56) * 0.09;
    const meta = {
      tick: this.tick,
      i: q.i,
      id: q.id,
      ax,
      y: q.y,
      near: this.nearest(1 - q.i, q)[1],
      speed: Math.hypot(this.puck.vx, this.puck.vy),
      draw: lastDraw,
      at,
      low,
      high,
      fam,
      success: lastDraw < base + actual * 0.09,
    };
    if (contact) {
      assert.deepEqual(meta, contact);
      started = true;
      original = f;
      return level === 36 ? floor : floor + 0.56;
    }
    found.set(this.tick, meta);
    return actual;
  };
  if (contact) {
    m.passed = function (pass, ok, ...rest) {
      if (pass === original && ok) out.sameComplete = 1;
      return proto.passed.call(this, pass, ok, ...rest);
    };
    m.control = function (p, ...args) {
      proto.control.call(this, p, ...args);
      if (this.holder && this.holder.i !== contact.i) out.loss = 1;
    };
    m.fire = function (...args) {
      proto.fire.apply(this, args);
      const a = this.flight;
      if (!out.loss && a?.kind === "shot" && a.by.i === contact.i) {
        out.attempts++;
        if (a.outcome === "goal" || a.outcome === "saved") out.shots++;
        if (a.outcome === "goal") out.goals++;
        if (
          a.from.x * this.dir(contact.i) > 66 &&
          a.from.x * this.dir(contact.i) < 88 &&
          Math.abs(a.from.y) < 14
        )
          out.slot++;
        if (!a.blocker) out.xg += a.xg;
      }
    };
  }
  return { found, idx, out, started: () => started };
}
function simulate(setup) {
  const m = new LiveMatch(structuredClone(setup), false);
  const stream = { next: m.rng, draws: [] };
  const obs = watch(m, stream, 0);
  m.run(Infinity, () => {});
  const candidates = [...obs.found.values()].filter((c) => c.draw >= c.low && c.draw < c.high);
  const replay = new LiveMatch(structuredClone(setup), false);
  let pos = 0;
  const next = replay.rng;
  replay.rng = () => {
    const v = next();
    assert.equal(v, stream.draws[pos++]);
    return v;
  };
  const checks = new Map(),
    rows = [];
  const check = () => {
    for (const c of checks.get(replay.tick) ?? []) {
      assert.equal(pos, c.pos);
      assert.deepEqual(replay.state(), c.state);
      assert.deepEqual(replay.puck, c.puck);
    }
  };
  for (const c of candidates) {
    replay.run(c.tick - 1, check);
    const row = { ...c };
    for (const level of [36, 64]) {
      const b = fork(replay);
      const w = watch(b, stream, pos, c, level);
      for (let n = 0; n < 50; n++) {
        b.step();
        assert.ok(w.started());
        if (b.holder?.i === c.i) w.out.held++;
        if (w.out.loss || b.phase !== "play" || b.pending || b.done) break;
      }
      if (level === 64) assert.equal(w.out.sameComplete, 1);
      row[level === 36 ? "miss" : "catch"] = w.out;
      if (c.success === (level === 64)) {
        if (!checks.has(b.tick)) checks.set(b.tick, []);
        checks.get(b.tick).push({ pos: w.idx(), state: b.state(), puck: b.puck });
      }
    }
    rows.push(row);
  }
  replay.run(Infinity, check);
  check();
  assert.deepEqual(replay.state(), m.state());
  assert.equal(pos, obs.idx());
  return {
    eligible: obs.found.size,
    contested: [...obs.found.values()].filter((c) => c.near < 8.5).length,
    rows,
  };
}
for (const seed of [4601, 5601, 4602, 5602, 4603, 5603, 4604, 5604]) {
  const config = { ...x.defaultConfig(), seed };
  const teams = seed > 5000 ? x.localTeams(art, x.looksFor(art, config.clubs)) : undefined;
  if (seed > 5000) assert.ok(teams);
  let l = x.createLeague(config, undefined, teams);
  const opening = structuredClone(l);
  for (let w = 0; w < 12; w++) {
    if (x.blocker(l)) l = x.assistantRoster(l);
    l = (await x.advance(l, quickEngine, "week")).league;
  }
  if (x.blocker(l)) l = x.assistantRoster(l);
  const date = l.schedule.find((g) => !g.result).date;
  for (const game of l.schedule.filter((g) => !g.result && g.date === date).slice(0, 2)) {
    const a = x.setupFor(opening, game),
      b = x.setupFor(l, game);
    assert.equal(a.seed, b.seed);
    console.log(JSON.stringify({ seed, game: game.id, opening: simulate(a), season: simulate(b) }));
  }
  console.error("done", seed);
}
