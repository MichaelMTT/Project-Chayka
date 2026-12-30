// Run from the repo root with Node 24. One worker. Send stdout to a private JSONL file.
// Pass the directory holding the four supplied CSVs as the first argument.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { quickEngine } from "./quick.mjs";
import { engineFor } from "../src/renderer/sim/engine/registry.mts";
import { LiveMatch as Current } from "../src/renderer/engine/live.mts";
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
const engine = engineFor({ id: "blue-line-live", version: "0.25.0" });
assert.equal(engine.info.version, "0.25.0");
let r, spell, last, sogLast;
let verify = process.argv.includes("--verify");
function add(k, n = 1) {
  r[k] = (r[k] ?? 0) + n;
}
function state(m, t) {
  const f = m.teams[1 - t.i];
  return t.pulled || f.pulled
    ? "EN"
    : t.box.short < f.box.short
      ? "PP"
      : t.box.short > f.box.short
        ? "SH"
        : t.count === 5 && f.count === 5
          ? "5v5"
          : "other";
}
const snapshot = () =>
  Object.fromEntries(
    ["play", "fire", "flyShot", "pass", "send", "flyPass", "passed", "quick", "chem"].map((k) => [
      k,
      Current.prototype[k],
    ]),
  );
const original = snapshot();
const { play, fire, flyShot } = original;
Current.prototype.play = function () {
  add("ticks");
  const h = this.holder;
  if (
    spell &&
    (this.period !== spell.period ||
      this.tick !== spell.tick + 1 ||
      this.puck.x * this.dir(spell.i) < 22.5 ||
      (h && h.i !== spell.i) ||
      state(this, this.teams[spell.i]) !== spell.str)
  )
    spell = null;
  if (!spell && h && this.puck.x * this.dir(h.i) > 25) {
    spell = { period: this.period, i: h.i, str: state(this, this.teams[h.i]), start: this.tick };
    add("spells");
    add(spell.str + "Spells");
  }
  if (spell) {
    spell.tick = this.tick;
    add("zone");
    add(spell.str + "Zone");
    if (h) {
      add("held");
      if (spell.save) {
        add("recover");
        add("recoverTicks", this.tick - spell.save);
        spell.save = null;
      }
    }
  }
  play.call(this);
  if (this.phase !== "play") spell = null;
};
Current.prototype.flyShot = function (a) {
  flyShot.call(this, a);
  if (this.tick >= a.end && a.outcome === "saved" && this.phase === "play") {
    add("liveSave");
    if (spell && spell.i === a.by.i) {
      spell.save = this.tick;
      add("spellSave");
    }
  }
};
Current.prototype.fire = function (p, t, type, press, view, breakaway) {
  const f = this.teams[1 - t.i],
    d = this.dir(t.i),
    lane = this.freedom(p, { x: 89 * d, y: 0 }),
    str = state(this, t);
  fire.call(this, p, t, type, press, view, breakaway);
  const a = this.flight;
  if (a?.kind !== "shot") return;
  const on = a.outcome === "saved" || a.outcome === "goal",
    slot = a.from.x * d > 66 && a.from.x * d < 88 && Math.abs(a.from.y) < 14;
  if (last != null) {
    add("gap", r.ticks - last);
    add("gaps");
  }
  last = r.ticks;
  if (on) {
    if (sogLast != null) {
      add("onGap", r.ticks - sogLast);
      add("onGaps");
    }
    sogLast = r.ticks;
  }
  const groups = [
    "all",
    str,
    t.tactics.shooting,
    t.tactics.offence,
    t.score === f.score ? "tied" : t.score > f.score ? "ahead" : "behind",
    press >= 0.5 ? "pressure" : "space",
    lane < 2.2 ? "traffic" : "clear",
    slot ? "slot" : "outside",
    a.outcome,
  ];
  if (a.rebound) groups.push("rebound");
  if (a.breakaway) groups.push("solo");
  if (spell && spell.i === p.i) {
    groups.push(str + "In");
    if (spell.last != null) {
      const dt = this.tick - spell.last;
      add("retryGap", dt);
      groups.push("retry", dt <= 20 ? "fast" : "later", "after" + spell.outcome);
      if (slot && spell.slot) groups.push("repeatSlot");
      if (dt <= 20 && slot) groups.push("fastSlot");
    } else {
      groups.push("first");
      add("firstDelay", this.tick - spell.start);
    }
    spell.last = this.tick;
    spell.outcome = a.outcome;
    spell.slot = slot;
  } else groups.push("unlinked");
  for (const g of groups) {
    add(g + "A");
    if (on) add(g + "S");
    if (a.outcome === "goal") add(g + "G");
    if (!a.blocker) add(g + "X", a.xg);
  }
};
async function run(setup) {
  r = {};
  spell = last = sogLast = null;
  const report = await engine.result(structuredClone(setup));
  const total = (k) => report.final.teams.reduce((s, t) => s + t[k], 0);
  if (verify) {
    verify = false;
    const observed = snapshot();
    try {
      Object.assign(Current.prototype, original);
      assert.deepEqual(await engine.result(structuredClone(setup)), report);
      console.error("Uninstrumented report matches", setup.matchId);
    } finally {
      Object.assign(Current.prototype, observed);
    }
  }
  assert.equal(r.allA, total("attempts"));
  assert.equal(r.allS, total("shots"));
  if (chemistryOnly) {
    r.passes = total("passes");
    r.completed = total("passesCompleted");
    const values = setup.teams.flatMap((t) => [...t.chemistry.forwards, ...t.chemistry.defence]);
    r.familiarity = values.reduce((a, b) => a + b, 0) / values.length;
  }
  r.chances = total("ppChances");
  r.ppGoals = total("ppGoals");
  for (const t of setup.teams)
    for (const p of t.players)
      if (p.position === "G") {
        const g = report.final.players[p.id];
        if (g) {
          add("sa", g.sa);
          add("ga", g.ga);
        }
      }
  return r;
}
const channels = process.argv.includes("--channels");
const chemistryOnly = channels || process.argv.includes("--chemistry");
if (channels)
  await (await import("./pass-channels-218.mjs")).experiment({ x, art, Current, run, add });
const seeds = chemistryOnly
  ? [4401, 5401, 4402, 5402, 4403, 5403, 4404, 5404]
  : [4301, 5301, 4302, 5302, 4303, 5303, 4304, 5304];
calendar: for (const seed of channels ? [] : seeds) {
  const config = { ...x.defaultConfig(), seed };
  const teams = seed > 5000 ? x.localTeams(art, x.looksFor(art, config.clubs)) : undefined;
  if (seed > 5000) assert.ok(teams);
  let l = x.createLeague(config, undefined, teams);
  const opening = structuredClone(l);
  for (let week = 0; week < 80 && l.phase !== "Playoffs"; week++) {
    if (x.blocker(l)) l = x.assistantRoster(l);
    const next = l.schedule.find((g) => !g.result);
    const fixtures = chemistryOnly
      ? week === 11
        ? l.schedule.filter((g) => !g.result && g.date === next?.date).slice(0, 6)
        : []
      : week % 2 === 1 && next
        ? [next]
        : [];
    for (const g of fixtures) {
      let a, b;
      try {
        b = x.setupFor(l, g);
        if (chemistryOnly) {
          a = structuredClone(b);
          for (const t of a.teams) {
            t.chemistry.forwards.fill(36);
            t.chemistry.defence.fill(36);
          }
        } else a = x.setupFor(opening, g);
      } catch (e) {
        console.error(seed, week, e.message);
        continue;
      }
      assert.equal(a.seed, b.seed);
      console.log(
        JSON.stringify({ seed, week, match: g.id, opening: await run(a), season: await run(b) }),
      );
      if (process.argv.includes("--smoke")) break calendar;
    }
    if (chemistryOnly && week === 11) break;
    l = (await x.advance(l, quickEngine, "week")).league;
  }
  console.error("done", seed);
}
