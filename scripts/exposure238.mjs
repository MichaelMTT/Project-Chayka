import { registerHooks } from "node:module";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { synthetic } from "./sprintSkills238.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { engine } from "../src/renderer/sim/engine/registry.mts";
// --span: the same two contrasts for span8 on 256 leagues. --span-base: cue7 on those leagues.
const draws = process.argv.includes("--draw204");
const span = draws || process.argv.includes("--span"),
  wide = span || process.argv.includes("--span-base");
const cue7 = wide || process.argv.includes("--cue7");
const cue6 = cue7 || process.argv.includes("--cue6");
const joint5 = cue6 || process.argv.includes("--joint5");
const audit = process.argv.includes("--audit");
const target = new URL("../trials/sprint238/live.mts", import.meta.url);
const axes = [
  "strength",
  "netFront",
  "offensiveAwareness",
  "defensiveAwareness",
  "gapControl",
  "passing",
  "interception",
];
if (isMainThread) {
  const all = await Promise.all(
    Array.from(
      { length: draws ? 5 : wide ? 12 : 4 },
      (_, id) =>
        new Promise((ok, fail) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: id,
            argv: process.argv.slice(2),
          });
          w.on("error", fail);
          w.on("message", ok);
          w.on("exit", (c) => {
            if (c) fail(Error(c));
          });
        }),
    ),
  );
  if (!audit)
    writeFileSync(
      new URL(
        draws
          ? "../trials/drawStress.json"
          : span
            ? "../trials/exposure8.json"
            : wide
              ? "../trials/exposure8base.json"
              : cue7
                ? "../trials/exposure7.json"
                : "../trials/exposure.json",
        import.meta.url,
      ),
      JSON.stringify(all.flat()),
    );
  console.log(all.flat().length);
} else {
  let src = readFileSync(target, "utf8");
  const replace = (a, b) => {
    assert.equal(src.split(a).length, 2, a);
    src = src.replace(a, () => b);
  };
  for (const [k, r, p] of [
    ["stick", "rng()", '0.006 * beaten * penaltyFactor * (1.6 - q.r("defence") / 130)'],
    ["hit", "k", "(0.016 + (big ? 0.03 : 0) + (late ? 0.02 : 0)) * wild"],
    ["battle", "rng()", "0.0027"],
    ["clear", "rng()", "0.006"],
    ["scrum", "rng()", "0.028"],
  ]) {
    replace(
      "if (" + r + " < " + p + ")",
      'if (globalThis.risk(this,"' + k + '",' + r + "," + p + "))",
    );
  }
  replace(
    "else if (big && k > 0.982 && !this.called)",
    "else if (big && globalThis.fightRisk(this,k) && !this.called)",
  );
  replace(
    "this.called = { by, on, infraction, minutes, out };",
    "this.called = { by, on, infraction, minutes, out }; globalThis.called(this);",
  );
  replace("t.t.pim += minutes;", "t.t.pim += minutes; globalThis.assess(this,minutes,out);");
  replace("this.penalise(c.by,", "globalThis.serving(c);this.penalise(c.by,");
  replace("this.fight(q, p);", "{globalThis.direct('fight');this.fight(q,p);}");
  const hook = registerHooks({
    load(u, c, n) {
      return u === target.href
        ? { format: "module-typescript", source: src, shortCircuit: true }
        : n(u, c);
    },
  });
  const { prepare, route } = await import("../trials/sprint238/transport238.mts");
  const { LiveMatch } = await import(target.href);
  hook.deregister();
  if (draws) assert.equal(route.info.version, "0.36.0-lab.draw204-9c1b65ecd851b8d9");
  else if (span) assert.match(route.info.version, /^0\.36\.0-lab\.span8-/);
  else
    assert.equal(
      route.info.version,
      cue6
        ? cue7
          ? "0.36.0-lab.cue7-071586654c142ff3"
          : "0.36.0-lab.cue6-3caf5c5c0802b265"
        : joint5
          ? "0.36.0-lab.joint5-ba1cdc12d142a624"
          : "0.36.0-lab.combined.1-df6ca9cadf1de069",
    );
  let row, source, dump, entry;
  const pending = new WeakMap(),
    add = (k, n = 1) => (row[k] = (row[k] ?? 0) + n);
  globalThis.risk = (m, k, r, p) => {
    const eligible = k === "scrum" || (!m.called && m.phase === "play");
    if (eligible) {
      add(k + "N");
      add(k + "X", p);
      if (r < p) {
        add(k + "F");
        source = k;
      }
    }
    return r < p;
  };
  globalThis.fightRisk = (m, k) => {
    if (!m.called) add("fightN");
    return k > 0.982;
  };
  globalThis.called = (m) => pending.set(m.called, source);
  globalThis.serving = (c) => (source = pending.get(c));
  globalThis.direct = (k) => (source = k);
  globalThis.assess = (m, n, out) => {
    assert.ok(source);
    add(source + "M", n + (out ? 10 : 0));
    add("pim", n + (out ? 10 : 0));
    if (out) add("misconduct", 10);
  };
  const wrap = (k, fn) => {
    const orig = LiveMatch.prototype[k];
    LiveMatch.prototype[k] = function (...a) {
      return fn.call(this, orig, ...a);
    };
  };
  function cross(m, i, k) {
    add(k + "Cross");
    entry = { i, k, t: m.tick, got: k === "carry" };
  }
  wrap("dump", function (f, p, ...a) {
    const ret = f.call(this, p, ...a);
    add("release");
    dump = p.i;
    return ret;
  });
  wrap("stop", function (f, ...a) {
    dump = entry = undefined;
    return f.apply(this, a);
  });
  wrap("lines", function (f, x) {
    const a = this.teams.map((t) => t.t.entries),
      pass = this.flight?.kind === "pass";
    const ret = f.call(this, x);
    for (const t of this.teams) {
      if (t.t.entries > a[t.i]) cross(this, t.i, pass ? "pass" : "carry");
      if (dump === t.i && x * this.dir(t.i) <= 25 && this.puck.x * this.dir(t.i) > 25) {
        add("dumpAcross");
        if (this.tagUp !== t.side) cross(this, t.i, "dump");
        dump = undefined;
      }
    }
    return ret;
  });
  wrap("control", function (f, p, ...a) {
    const ret = f.call(this, p, ...a);
    dump = undefined;
    if (entry && this.holder === p) {
      if (p.i !== entry.i) entry = undefined;
      else if (!entry.got && this.tick - entry.t <= 20 && this.puck.x * this.dir(p.i) > 25) {
        entry.got = true;
        add(entry.k + "Get");
      }
    }
    return ret;
  });
  wrap("play", function (f) {
    const ret = f.call(this);
    if (entry) {
      const age = this.tick - entry.t;
      if (
        this.phase !== "play" ||
        this.puck.x * this.dir(entry.i) <= 25 ||
        (this.holder && this.holder.i !== entry.i)
      )
        entry = undefined;
      else if (age >= 20) {
        if (age === 20 && this.holder?.i === entry.i) add(entry.k + "Keep");
        entry = undefined;
      }
    }
    return ret;
  });
  let bare;
  if (audit) {
    const h = registerHooks({
      resolve(spec, c, next) {
        return spec === "./live.mts" && c.parentURL.endsWith("wrapper.mts?bare")
          ? { url: target.href + "?bare", shortCircuit: true }
          : next(spec, c);
      },
    });
    bare = (await import("../trials/sprint238/wrapper.mts?bare")).liveEngine;
    h.deregister();
    assert.notEqual((await import(target.href + "?bare")).LiveMatch, LiveMatch);
  }
  if (draws) {
    const old = (await import("../src/renderer/engine/live.mts")).LiveMatch.prototype.taker;
    wrap("taker", function (f, t) {
      return (row.sign < 0 ? old : f).call(this, t);
    });
    wrap("drop", function (f) {
      for (const t of this.teams) {
        add("sides");
        if (this.taker(t) !== old.call(this, t)) add("changed");
      }
      return f.call(this);
    });
  }
  const output = [];
  for (
    let l = workerData;
    l < (wide ? (audit ? 24 : 264) : audit ? 12 : 32);
    l += draws ? 5 : wide ? 12 : 4
  ) {
    if ((joint5 || audit) && l < 8) continue;
    const old = l < 8,
      seed = joint5
        ? (draws ? 9306001 : wide ? 9284001 : cue7 ? 9273001 : cue6 ? 9143001 : 9133001) + l - 8
        : old
          ? 8584201 + l
          : 8596101 + l - 8;
    const league = createLeague({ ...defaultConfig(), clubs: 8, games: 28, playoffClubs: 4, seed });
    for (const [j, g] of league.schedule.slice(0, audit ? 1 : 4).entries()) {
      const setup = setupFor(league, g);
      if (draws)
        for (const t of setup.teams) {
          const line = t.lines.forwards[0],
            w = t.players.find((p) => p.id === line[0]),
            c = t.players.find((p) => p.id === line[1]);
          assert.ok(!w.position.endsWith("D") && !c.position.endsWith("D"));
          w.position = "LW";
          w.alternate = "C";
          c.position = "C";
          w.ratings.faceoffs = 85;
          c.ratings.faceoffs = 60;
          [line[0], line[1]] = [line[1], line[0]];
        }
      for (const arm of draws
        ? ["slot"]
        : joint5
          ? ["joint", "mix"]
          : old
            ? ["joint"]
            : ["joint", "mix", ...(j < 2 ? axes : [])]) {
        for (const sign of [-1, 1]) {
          row = { seed, j, arm, sign };
          dump = entry = source = undefined;
          const v = synthetic(setup, {
            seed,
            arm: draws ? "cohort" : arm === "mix" ? (sign < 0 ? "unknown" : "cohort") : "single",
            key: "skater." + (arm === "joint" ? "passing" : arm),
            direction: sign,
          });
          if (arm === "joint")
            for (const { skills } of v.players) {
              const value = skills["skater.passing"];
              if (value?.kind === "fictional-prior")
                for (const k of axes) skills["skater." + k] = { ...value };
            }
          const r = await route.result(prepare(setup, v), []);
          if (audit) {
            const zero = await bare.result(prepare(setup, v), []);
            assert.deepEqual({ ...r, engine: null }, { ...zero, engine: null });
          }
          const total = (k) => r.final.teams.reduce((n, t) => n + t[k], 0);
          assert.equal(row.pim ?? 0, total("pim"));
          assert.equal((row.passCross ?? 0) + (row.carryCross ?? 0), total("entriesCarried"));
          assert.equal((row.release ?? 0) + total("entriesCarried"), total("entries"));
          if (arm === "mix" && sign < 0 && j === 0 && joint5) {
            const obs = row;
            row = {};
            dump = entry = source = undefined;
            assert.deepEqual(
              r,
              await route.result(prepare(setup, synthetic(setup, { seed, arm: "neutral" })), []),
            );
            row = obs;
          }
          if (!joint5 && arm === "mix" && sign < 0 && j === 0)
            assert.deepEqual(
              { ...r, engine: null },
              { ...(await engine().result(setup, [])), engine: null },
            );
          assert.equal(row.pim ?? 0, total("pim"));
          assert.equal(
            (row.release ?? 0) + (row.passCross ?? 0) + (row.carryCross ?? 0),
            total("entries"),
          );
          Object.assign(row, {
            goals: r.score[0] + r.score[1] - Number(r.finish === "SO"),
            shots: total("shots"),
            entries: total("entries"),
            hits: total("hits"),
          });
          output.push(row);
        }
      }
    }
    if (l % (wide ? 48 : 4) === 0) console.log(seed, output.length);
  }
  parentPort.postMessage(output);
}
