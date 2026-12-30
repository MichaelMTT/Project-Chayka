// Node 24. Diagnostic only. Use live 0.25 as the unmodified reference.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { defaultTactics } from "../src/renderer/sim/engine/contract.mts";
import { LiveMatch } from "../src/renderer/engine/live.mts";
import { marks, defendSpot } from "../src/renderer/engine/shape.mts";
const url = new URL("../src/renderer/engine/live.mts?markStudy", import.meta.url);
const hook = registerHooks({
  load(id, ctx, next) {
    if (id !== url.href) return next(id, ctx);
    const raw = readFileSync(url, "utf8");
    assert.equal(raw.split("const sag = clamp((length(mx").length, 2);
    const anchor = "t.first = first;";
    assert.equal(raw.split(anchor).length, 2);
    return {
      format: "module-typescript",
      shortCircuit: true,
      source: raw
        .replace(anchor, "if (this.probe?.(t,foe,read,first,second)) second=null; " + anchor)
        .replace(
          "const sag = clamp((length(mx",
          "this.recordMark?.(p,target); const sag = clamp((length(mx",
        ),
    };
  },
});
const { LiveMatch: Lab } = await import(url.href);
hook.deregister();
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
function orphan(m, t, foe, r, a, b) {
  const h = m.holder;
  if (
    !a ||
    !b ||
    !h ||
    h.i === t.i ||
    t.attacking ||
    t.pulled ||
    foe.pulled ||
    t.count !== 5 ||
    foe.count !== 5 ||
    t.ice.length !== 5 ||
    foe.ice.length !== 5 ||
    r.px >= -60 ||
    Math.abs(r.py) <= 20 ||
    t.tactics.coverage !== "Man-to-man"
  )
    return;
  const mark = (p) => (marks[p.slot] === h.slot ? marks[a.slot] : marks[p.slot]);
  const unassigned = foe.ice.find((q) => q.slot === mark(b));
  const free = t.ice.filter((p) => p !== a && p !== b);
  const assigned = free.map(mark);
  assert.equal(new Set([...assigned, mark(b), h.slot]).size, 5);
  const d = m.dir(t.i),
    q = unassigned;
  assert.ok(q);
  const slot = q.x * d < -66 && q.x * d > -88 && Math.abs(q.y) < 14 && q.down <= m.tick;
  const open = slot && !t.ice.some((p) => dist(p, q) < 9);
  const spots = free.map((p) => defendSpot(p.slot, { ...r, chaser: a.slot, second: b.slot }));
  return {
    open,
    slot,
    unassigned: q.id,
    second: b.id,
    first: a.id,
    side: t.i,
    carrier: h.id,
    tick: m.tick,
    missing: !spots.some((p) => p[0] === -83) || !spots.some((p) => p[0] === -71),
  };
}
function fork(m) {
  const { rng, ...s } = m;
  const b = Object.assign(Object.create(Lab.prototype), structuredClone(s));
  for (const t of b.teams) {
    Object.setPrototypeOf(t.box, Object.getPrototypeOf(m.teams[t.i].box));
    for (const p of t.roster) Object.setPrototypeOf(p, Object.getPrototypeOf(m.teams[t.i].goalie));
  }
  return b;
}
function follow(m, c, mode, draws, pos) {
  const b = fork(m),
    t = b.teams[c.side],
    f = b.teams[1 - c.side],
    q = f.byId.get(c.unassigned),
    helper = t.byId.get(c.second);
  b.rng = () => {
    assert.ok(pos < draws.length);
    return draws[pos++];
  };
  if (mode === "zone") t.tactics.coverage = "Zone";
  const counts = {
    frames: 0,
    trace: [],
    checks: 0,
    switches: 0,
    orphanMarked: 0,
    steer: 0,
  };
  let before, now;
  b.probe = (u, v, r, a, z) => {
    if (u !== t) return false;
    const role = orphan(b, u, v, r, a, z);
    if (!role) return false;
    now = new Map([[a.id, b.holder.id]]);
    const keep =
      (mode === "hold" && role.open) ||
      (mode === "stay" && role.slot && role.unassigned === c.unassigned);
    if (!keep) now.set(z.id, b.holder.id);
    return keep;
  };
  b.recordMark = (p, target) => {
    if (t.ice.includes(p)) {
      assert.notEqual(mode, "zone");
      if (now) now.set(p.id, target.id);
    }
  };
  for (let k = 0; k < 15; k++) {
    now = null;
    b.step();
    if (k === 0) {
      if (mode === "zone") assert.equal(now, null);
      if (mode !== "zone") {
        assert.equal(now.size, 5);
        assert.equal(new Set(now.values()).size, ["hold", "stay"].includes(mode) ? 5 : 4);
        assert.equal(now.get(c.first), c.carrier);
        assert.equal(now.get(c.second), ["hold", "stay"].includes(mode) ? c.unassigned : c.carrier);
      }
      counts.steer = +(Math.hypot(helper.tx - q.x, helper.ty - q.y) < 9);
    }
    if (
      b.holder?.id !== c.carrier ||
      b.phase !== "play" ||
      !f.ice.includes(q) ||
      !t.ice.includes(helper) ||
      t.count !== 5 ||
      f.count !== 5
    )
      break;
    const d = b.dir(t.i);
    const near = (x) => t.ice.filter((p) => dist(p, x) < 9).length;
    counts.frames++;
    counts.trace.push([
      +(near(b.holder) > 0),
      +(near(b.holder) > 1),
      +(near(q) > 0),
      +f.ice.some(
        (p) => p !== b.holder && p.x * d < -66 && p.x * d > -88 && Math.abs(p.y) < 14 && !near(p),
      ),
      +t.ice.some((p) => Math.hypot(p.x * d + 83, p.y) < 10),
    ]);
    if (now) {
      counts.orphanMarked += +[...now.values()].includes(c.unassigned);
      counts.checks++;
      if (before)
        for (const [id, target] of now)
          if (before.has(id) && before.get(id) !== target) counts.switches++;
      before = now;
    }
  }
  return counts;
}
const l = createLeague({ ...defaultConfig(), seed: 911 });
for (let i = 0; i < 32; i++) {
  const s = structuredClone(setupFor(l, l.schedule[i]));
  s.seed = 91101 + i;
  for (const t of s.teams) t.tactics = { ...defaultTactics, coverage: "Man-to-man" };
  const m = new Lab(structuredClone(s), false),
    draws = [],
    rng = m.rng;
  m.rng = () => {
    const v = rng();
    draws.push(v);
    return v;
  };
  const rows = [],
    totals = { seed: s.seed, decisions: 0, slot: 0, open: 0, missing: 0, overlap: 0 };
  m.probe = (...args) => {
    const c = orphan(m, ...args);
    if (i === 0 && m.tick === 5160 && args[0].i !== m.holder?.i) {
      assert.ok(c?.missing && !c.slot);
      console.error("5160", c);
    }
    if (c) {
      totals.decisions++;
      totals.slot += +c.slot;
      totals.open += +c.open;
      totals.missing += +c.missing;
      totals.overlap += +(c.missing && c.open);
      if (c.open && (!rows.length || c.tick - rows.at(-1).tick > 15)) rows.push(c);
    }
    return false;
  };
  m.run(Infinity, () => {});
  const ref = new LiveMatch(structuredClone(s), false),
    next = ref.rng;
  let n = 0;
  ref.rng = () => {
    const v = next();
    assert.equal(v, draws[n++]);
    return v;
  };
  for (const c of rows) {
    ref.run(c.tick - 1, () => {});
    for (const mode of ["man", "hold", "stay", "zone"]) c[mode] = follow(ref, c, mode, draws, n);
  }
  ref.run(Infinity, () => {});
  assert.equal(n, draws.length);
  assert.deepEqual(m.state(), ref.state());
  console.log(JSON.stringify({ ...totals, rows }));
}
