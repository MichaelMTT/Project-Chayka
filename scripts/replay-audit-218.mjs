// #218. Standalone Node process only. Observe current internal decisions without changing RNG or saves.
import { LiveMatch as Current } from "../src/renderer/engine/live.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { engine as current, engineFor } from "../src/renderer/sim/engine/registry.mts";
import { archive, verify } from "../src/renderer/sim/franchise/replay.mts";
import { MatchController } from "../src/renderer/sim/match/controller.mts";
import { sample } from "../src/renderer/sim/match/playback.mts";
import assert from "node:assert/strict";
const l = createLeague({ ...defaultConfig(), seed: 100 });
const g = l.schedule[0],
  s = setupFor(l, g);
s.teams.forEach((t) => (t.adapts = false));

import { leaving } from "../src/renderer/sim/match/pose.mts";
const side = new Map(s.teams.flatMap((team, i) => team.players.map((p) => [p.id, i])));
const goalies = new Set(
  s.teams.flatMap((team) => team.players.filter((p) => p.position === "G").map((p) => p.id)),
);
const rush = process.argv.includes("--rush-base");
const prior = process.argv.includes("--prior");
const bench = process.argv.includes("--bench");
const engine =
  prior || bench || rush
    ? () =>
        engineFor({ id: "blue-line-live", version: rush ? "0.23.0" : prior ? "0.19.0" : "0.20.0" })
    : current;
const proto = rush
  ? (await import("../src/renderer/sim/engine/frozen/live-0.23.0/live.mts")).LiveMatch.prototype
  : prior
    ? (await import("../src/renderer/sim/engine/frozen/live-0.19.0/live.mts")).LiveMatch.prototype
    : bench
      ? (await import("../src/renderer/sim/engine/frozen/live-0.20.0/live.mts")).LiveMatch.prototype
      : Current.prototype;
const tails = new Map();
function measure(m, t, p, q, start) {
  const x = (t.i ? 1 : -1) * [27, 17.5, 8, 22, 12.5][p.slot];
  const d = Math.hypot(p.x - x, p.y + 42.5);
  const foe = m.teams[1 - t.i];
  const kind = t.count > foe.count ? "pp" : t.count < foe.count ? "pk" : String(t.count);
  const bucket = (run.strength[kind] ??= { n: 0, early: 0, travel: 0 });
  bucket.n++;
  bucket.travel += m.tick - start;
  if (d > 5) bucket.early++;
  run.maxGate = Math.max(run.maxGate, d);
  if (d > 5) run.outside++;
  if (q && Math.hypot(q.x - (t.i ? 1 : -1) * [27, 17.5, 8, 22, 12.5][q.slot], q.y + 42.5) > 5)
    run.badEntry++;
  tails.set(p, m.tick);
  run.travel += m.tick - start;
  run.longest = Math.max(run.longest, m.tick - start);
}
if (!prior)
  observe("exchange", (m, next) => {
    const routes = [...m.routes].map(([t, r]) => [t, r[0], m.holder]);
    next();
    for (const [t, { off, on, start }, holder] of routes) {
      if (off.on) continue;
      assert.ok(on.on && t.ice.includes(on) && m.leaving.has(off));
      assert.equal(holder, m.holder);
      run.swaps++;
      run.staged++;
      measure(m, t, off, on, start);
      run.handoff ??= [...stamp(m), off.id, on.id, off.x, off.y, on.x, on.y];
    }
  });
let run = null;
function observe(name, fn) {
  const original = proto[name];
  proto[name] = function (...args) {
    if (!run) return original.apply(this, args);
    return fn(this, () => original.apply(this, args), ...args);
  };
}
const stamp = (m) => [m.time, m.period, m.clock / 10, m.teams.map((t) => t.score).join("-")];
observe("choose", (m, next, p, t, x) => {
  const d = m.dir(t.i),
    foe = m.teams[1 - t.i];
  const gap = x - Math.max(...foe.ice.map((q) => q.x * d));
  if (
    foe.pulled ||
    t.pulled ||
    t.count !== 5 ||
    foe.count !== 5 ||
    gap < 6 ||
    x < 50 ||
    x > 80 ||
    Math.abs(p.y) > 15 ||
    p.vx * d < 5 ||
    t.ice.some((q) => q !== p && q.x * d > x - 6)
  )
    return next();
  const info = [...stamp(m), p.id, p.x, p.y, p.vx, gap];
  run.rush++;
  next();
  if (m.flight?.kind === "pass") {
    run.pass++;
    if ((p.x - m.flight.at.x) * d > 6) {
      run.back++;
      run.example ??= [...info, m.flight.to.id, m.flight.at.x, m.flight.at.y];
    }
  } else if (m.flight) run.shot++;
});
observe("deploy", (m, next, t, whistle, group) => {
  if (
    whistle ||
    (prior && !group) ||
    m.phase !== "play" ||
    m.teams.some(
      (q) =>
        (prior && q.count !== 5) ||
        q.pulled ||
        q.ice.length !== q.count ||
        q.ice.some((p) => !m.ready(q, p)),
    )
  )
    return next();
  const old = t.ice.slice(),
    holder = m.holder;
  next();
  const incoming = t.ice.filter((p) => !old.includes(p));
  const outgoing = old.filter((p) => !t.ice.includes(p));
  if (!incoming.length || incoming.length !== outgoing.length) return;
  run.swaps += incoming.length;
  if (outgoing.includes(holder) && !m.holder) {
    run.lost++;
    run.firstLoss ??= [...stamp(m), holder.id];
  }
  for (const p of outgoing)
    measure(m, t, p, incoming.find((q) => q.slot === p.slot) ?? incoming[0], m.tick);
  for (const p of outgoing)
    if (p.y + 42.5 > 5) {
      run.far++;
      run.change ??= [
        ...stamp(m),
        t.side,
        group,
        p.id,
        p.x,
        p.y,
        incoming.map((q) => q.id),
        m.puck.x,
      ];
    }
});
observe("join", (m, next, t, p, slot, fromBench) => {
  if (!fromBench) {
    run.returns++;
    if (!prior && !bench) assert.equal(m.routes.size, 0);
  }
  next();
});
observe("snap", (m, next) => {
  next();
  for (const [p, at] of tails) {
    if (!m.leaving.has(p)) tails.delete(p);
    else {
      run.tailFrames++;
      if (p.on || m.holder === p) run.tailActive++;
      if (Math.hypot(p.x - (p.i ? 1 : -1) * [27, 17.5, 8, 22, 12.5][p.slot], p.y + 42.5) > 5)
        run.tailOutside++;
      run.maxTail = Math.max(run.maxTail, m.tick - at + 1);
    }
  }
  if (m.phase !== "play" || m.done) return;
  if (m.period > 3) run.ot++;
  if (m.teams.some((t) => t.box.short)) run.penalty++;
  if (m.teams.some((t) => t.pulled)) run.empty++;
  if (m.holder && !m.teams[m.holder.i].ice.includes(m.holder)) run.inactiveCarrier++;
  run.frames++;
  const frame = m.frames.at(-1);
  const gone = leaving(
    frame,
    (id) => side.get(id),
    (id) => goalies.has(id),
  );
  const ids = new Set(
    m.teams.flatMap((t) => t.ice.map((p) => p.id).concat(t.pulled ? [] : [t.goalie.id])),
  );
  const mismatch = frame.onIce.find((id) => gone.has(id) === ids.has(id));
  if (mismatch) {
    run.poseMismatch++;
    if (m.teams[1].pulled && m.teams[1].box.short) run.shortMismatch++;
    run.firstMismatch ??= [...stamp(m), mismatch, frame.onIce];
  }
  for (const t of m.teams) {
    const active = t.ice.length + Number(!t.pulled);
    if (active < t.count + 1) run.under++;
    if (active > t.count + 1 || active > 6) run.illegal++;
    const bodies = frame.onIce.filter((id) => side.get(id) === t.i).length;
    if (bodies > 6) run.extra++;
    run.max = Math.max(run.max, bodies);
  }
});
for (const seed of [7001, 7002, 7003])
  for (const entry of ["Carry in", "Dump and chase"]) {
    const setup = { ...s, seed };
    const ui = await MatchController.open(engine(), setup);
    const receipt = await ui.send("home", { type: "tactics", tactics: { entry } });
    assert.equal(receipt.status, "accepted");
    const log = ui.log;
    ui.close();
    const game = await engine().open(setup, log);
    tails.clear();
    run = {
      strength: {},
      returns: 0,
      shortMismatch: 0,
      tailActive: 0,
      tailOutside: 0,
      under: 0,
      staged: 0,
      maxGate: 0,
      outside: 0,
      badEntry: 0,
      travel: 0,
      longest: 0,
      tailFrames: 0,
      maxTail: 0,
      ot: 0,
      penalty: 0,
      empty: 0,
      inactiveCarrier: 0,
      seed,
      entry,
      rush: 0,
      shot: 0,
      pass: 0,
      back: 0,
      lost: 0,
      swaps: 0,
      far: 0,
      frames: 0,
      poseMismatch: 0,
      illegal: 0,
      extra: 0,
      max: 0,
    };
    const { frames, events, states } = await game.advance(Infinity);
    const row = run;
    assert.equal(row.lost, 0);
    assert.equal(row.illegal, 0);
    assert.equal(row.inactiveCarrier, 0);
    if (!prior && !bench) assert.equal(row.outside + row.badEntry + row.under + row.tailActive, 0);
    run = null;
    const report = game.report();
    const entries = events.filter((e) => e.type === "entry" && e.side === "home");
    console.log(
      JSON.stringify({
        ...row,
        score: report.score,
        dumps: entries.filter((e) => e.outcome === "dumped").length,
        entries: entries.length,
      }),
    );
    const a = JSON.parse(JSON.stringify(archive(l, g, setup, log, report)));
    const e = await verify(a, engineFor);
    const replay = await MatchController.open(e, a.setup, { log: a.log, mode: "Instant" });
    assert.deepEqual(replay.report, report);
    assert.deepEqual(replay.tape.events, events);
    assert.deepEqual(replay.tape.states, states);
    assert.deepEqual(replay.tape.frames, frames);
    for (const ex of [row.example, row.change, row.handoff])
      if (ex) {
        const t = ex[0];
        assert.deepEqual(sample(frames, t + 0.05), sample(replay.tape.frames, t + 0.05));
        const f = sample(frames, t).frame;
        console.log("frame", frames.indexOf(f), f.t, f.clock, f.carrier, f.onIce.length);
        if (row.example === ex)
          console.log(
            JSON.stringify(
              events.find(
                (e) => e.type === "pass" && e.player === ex[4] && e.t >= t && e.t < t + 2,
              ),
            ),
          );
      }
    game.close();
    replay.close();
  }
