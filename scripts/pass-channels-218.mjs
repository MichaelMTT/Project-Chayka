// One process, one isolated game at a time. Only the observer module imports this.
import assert from "node:assert/strict";
export async function experiment({ x, art, Current, run, add }) {
  const proto = Current.prototype;
  const { pass, send, flyPass, chem, quick, passed } = proto;
  let arm, site, linked, counts;
  const seen = new WeakSet();
  function at(key, fn, self, args) {
    const previous = site;
    site = key;
    try {
      return fn.apply(self, args);
    } finally {
      site = previous;
    }
  }
  proto.pass = function (...args) {
    return at("selection", pass, this, args);
  };
  proto.send = function (p, q, t, press) {
    const crowded = this.freedom(p, q) < 2.2;
    if (crowded) add("crowded");
    const r = at("accuracy", send, this, arguments);
    if (crowded) seen.add(this.flight);
    const f = this.flight;
    const time =
      Math.hypot(this.puck.x - q.x, this.puck.y - q.y) /
      Math.min(76, Math.max(48, 46 + Math.hypot(this.puck.x - q.x, this.puck.y - q.y) * 0.35));
    add("offset", Math.hypot(f.at.x - q.x - q.vx * time * 0.9, f.at.y - q.y - q.vy * time * 0.9));
    return r;
  };
  proto.flyPass = function (f) {
    const old = linked;
    linked = !f.free;
    try {
      return at("reception", flyPass, this, arguments);
    } finally {
      linked = old;
    }
  };
  proto.passed = function (f, complete) {
    if (!f.free && complete && seen.has(f)) add("crowdedComplete");
    return passed.apply(this, arguments);
  };
  proto.quick = function (p, t, across) {
    if (!linked) return quick.apply(this, arguments);
    const pressured = this.nearest(1 - p.i, p)[1] < 8.5;
    const slot = p.x * this.dir(p.i) > 66 && Math.abs(p.y) < 14;
    add("eligible");
    if (pressured) add("pressed");
    if (slot) add("slotCatch");
    quick.apply(this, arguments);
    const a = this.flight;
    if (a?.kind === "shot") {
      add("instant");
      if (pressured) add("pressedA");
      if (slot) add("slotInstant");
      if (a.outcome === "goal" || a.outcome === "saved") add("instantS");
      if (!a.blocker) add("instantX", a.xg);
    }
  };
  proto.chem = function (p) {
    const t = this.teams[p.i];
    const value = chem.call(this, p);
    if (t.special || this.threes) {
      assert.equal(value, 0);
      return value;
    }
    assert.ok(["selection", "accuracy", "reception"].includes(site));
    if (arm !== site) return value;
    const values = p.slot < 3 ? t.chemistry.forwards : t.chemistry.defence;
    const index = p.slot < 3 ? t.line : t.pair;
    const old = values[index];
    if (old === undefined) return value;
    counts++;
    try {
      values[index] = 36;
      return chem.call(this, p);
    } finally {
      values[index] = old;
    }
  };
  let checked = false;
  for (const seed of [4501, 5501, 4502, 5502, 4503, 5503, 4504, 5504]) {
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
    for (const game of l.schedule.filter((g) => !g.result && g.date === date).slice(0, 4)) {
      let b, a;
      try {
        b = x.setupFor(l, game);
        a = x.setupFor(opening, game);
      } catch (e) {
        console.error(seed, e.message);
        continue;
      }
      assert.equal(a.seed, b.seed);
      const attrs = structuredClone(b);
      let changed = 0,
        missing = 0;
      for (const team of attrs.teams)
        for (const p of team.players) {
          const old = opening.players[p.id];
          if (!old) {
            missing++;
            continue;
          }
          for (const key of ["passing", "puck"]) {
            if (old.ratings[key] !== p.ratings[key]) changed++;
            p.ratings[key] = old.ratings[key];
          }
        }
      const out = { seed, match: b.matchId, changed, missing };
      for (arm of ["season", "selection", "accuracy", "reception", "opening", "attributes"]) {
        counts = 0;
        if (arm === "attributes" && !changed) {
          out.attributes = out.season;
          continue;
        }
        out[arm] = await run(arm === "opening" ? a : arm === "attributes" ? attrs : b);
        if (["selection", "accuracy", "reception"].includes(arm)) assert.ok(counts > 0);
      }
      if (!checked) {
        arm = "season";
        assert.deepEqual(await run(b), out.season);
        checked = true;
        console.error("repeat matched", b.matchId);
      }
      console.log(JSON.stringify(out));
    }
    console.error("done", seed);
  }
}
import { quickEngine } from "./quick.mjs";
