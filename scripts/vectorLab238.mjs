// Load one private variant by URL. Reject upstream drift rather than silently hooking the wrong read.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { compile, vectorVersion } from "./skillVector238.mts";
import { roleRatings } from "../src/renderer/engine/systems.mts";
import { instrument, runSession } from "./releaseLab371.mjs";
import { liveEngine as stock } from "../src/renderer/sim/engine/liveEngine.mts";
const family = (type) =>
  type === "Wrist shot"
    ? "wrist"
    : type === "Snap shot"
      ? "snap"
      : type === "Slap shot"
        ? "slap"
        : null;
const base = new URL("../src/renderer/engine/live.mts", import.meta.url);
const privateUrl = base.href + "?vector238";
const pin = "d13567d0cd8415129845a9dabec9feb635affd67ae9bdb2e7f2c28e0dc9a5247";
function variant() {
  const hash = createHash("sha256");
  for (const path of [
    "live",
    "rules",
    "stableMath",
    "systems",
    "shape",
    "curve",
    "draws",
    "minutes",
    "../sim/engine/contract",
    "../sim/engine/liveEngine",
  ]) {
    hash
      .update(path)
      .update(readFileSync(new URL(path + ".mts", base), "utf8").replaceAll("\r\n", "\n"));
  }
  if (hash.digest("hex") !== pin) throw Error("Re-pin 0.35 dependencies");
  let code = readFileSync(base, "utf8").replaceAll("\r\n", "\n");
  if (
    createHash("sha256").update(code).digest("hex") !==
    "e6b5a12e7fd1731f3e5c495daf53ace100a4d9bd6338c9d4bdf9b4710b0fb796"
  )
    throw Error("Recheck 0.35.0 skill sites");
  const swap = (from, to) => {
    if (code.split(from).length !== 2) throw Error("Ambiguous site: " + from);
    code = code.replace(from, to);
  };
  swap('(p.r("shooting") - 75) * 0.003', "(this.placement(p,type) - 75) * 0.003");
  swap(
    ": 98;\n    const ticks = Math.max(1, Math.round((gap(from, to)",
    ": this.velocity(p,type,98);\n    const ticks = Math.max(1, Math.round((gap(from, to)",
  );
  swap(
    '(p.r("passing") + p.a("tape")) / 100',
    '(this.skill(p,"passing","passing") + p.a("tape")) / 100',
  );
  swap('(p.r("shooting") - 75) * 0.0025', '(this.skill(p,"shotVolume","shooting") - 75) * 0.0025');
  swap('q.r("defence") + q.a("block")', 'this.skill(q,"blocking","defence") + q.a("block")');
  swap(
    'type === "Slap shot"\n        ? 128',
    'type === "Slap shot"\n        ? this.velocity(p,type,128)',
  );
  swap(
    'rng() < 0.42 - (keeper!.r("goaltending") + keeper!.a("smother") * 1.3 - 75) * 0.006;',
    "this.reboundLane(keeper!,rng());",
  );
  swap(
    'q.r("defence") + q.a("stick") - p.r("puck")',
    'this.skill(q,"stickChecking","defence") + q.a("stick") - this.skill(p,"puckControl","puck")',
  );
  swap(
    'q.r("defence") + q.a("stick") - 72',
    'this.skill(q,"interception","defence") + q.a("stick") - 72',
  );
  swap(
    "if (rng() < win) {\n        if (rng() < 0.12)",
    'if (this.contest(q.i,"stick",rng()<win)) {\n        if (rng() < 0.12)',
  );
  swap("if (rng() > sharp) continue;", 'if (!this.contest(q.i,"lane",!(rng()>sharp))) continue;');
  swap(
    "this.go(g, netX + (d * dx * out) / dist, clamp((puck.y * out) / dist, -3.4, 3.4), 1);",
    "this.angle(g, netX + (d * dx * out) / dist, clamp((puck.y * out) / dist, -3.4, 3.4),dx);",
  );

  // Count conditional opportunities with the same single uniform and stock threshold.
  swap(
    'if (rng() < 0.006 * beaten * penaltyFactor * (1.6 - q.r("defence") / 130)) {',
    'if (this.stickRoll(q.i,rng(),0.006 * beaten * penaltyFactor * (1.6 - q.r("defence") / 130))) {',
  );
  swap(
    "const c = this.called!;",
    "const c = this.called!; if (this.stickCall && c===this.stickCall) this.lab.fouls[c.by.i].served++;",
  );
  swap(
    "this.called = { by, on, infraction, minutes, out };",
    "this.called = { by, on, infraction, minutes, out }; if (this.pendingStick) { this.stickCall=this.called; this.lab.fouls[by.i].queued++; this.pendingStick=false; }",
  );
  swap(
    'if (this.called || this.phase !== "play") return;',
    'if (this.called || this.phase !== "play") { this.pendingStick=false;return; }',
  );
  // Only the separate deviation envelope supplies synthetic workload changes.
  swap("0.066 *", "this.shiftCost(p) *");
  swap(
    "if (rng() > (speed < 30 ? 0.12 : 0.03)) continue;",
    "if (!this.retrieve(t.goalie, x, puck.y, speed, rng())) continue;",
  );
  return code;
}
let ready;
export async function engine() {
  return (ready ??= load());
}
async function load() {
  const wrapper = new URL("../src/renderer/sim/engine/liveEngine.mts?vector238", import.meta.url)
    .href;
  const source = variant();
  const hook = registerHooks({
    resolve(s, c, next) {
      if (c.parentURL === wrapper && s === "../../engine/live.mts")
        return { url: import.meta.url, shortCircuit: true };
      return next(s, c);
    },
    load(url, c, next) {
      return url === privateUrl
        ? { source, format: "module-typescript", shortCircuit: true }
        : next(url, c);
    },
  });
  try {
    const baseClass = (await import(privateUrl)).LiveMatch;
    LiveMatch = class extends instrument(baseClass) {
      retrieve(p, x, y, speed, u) {
        const baseline = speed < 30 ? 0.12 : 0.03;
        // Conservative centre strip entirely within the trapezoid. Preserve stock
        // outside it, on expired ticks and whenever there is no hypothetical grade.
        if (x >= -89 || Math.abs(y) > 10 || this.clock < 0) return u <= baseline;
        const v = this.read(p, "puckHandling");
        const threshold = v === undefined ? baseline : baseline * (1 + (v - 75) / 100);
        const won = u <= threshold;
        const row = (this.lab.retrievals ??= [[], []])[p.i];
        row.push({ tick: this.tick, player: p.id, slow: speed < 30, won, baseline: u <= baseline });
        return won;
      }
      shiftCost(p) {
        const delta = this.lab.loadDeltas?.get(p.id);
        if (!delta || this.clock < 0 || p.goalie) return 0.066;
        if (delta !== -1 && delta !== 1) throw Error("Unsupported workload deviation");
        const hits = (this.lab.loadTicks ??= new Map());
        hits.set(p.id, (hits.get(p.id) ?? 0) + 1);
        return 0.066 * (1 - 0.05 * delta);
      }
      stickRoll(side, u, threshold) {
        const rows = (this.lab.fouls ??= [0, 1].map(() => ({
          failed: 0,
          expected: 0,
          hits: 0,
          queued: 0,
          served: 0,
        })));
        const r = rows[side];
        r.failed++;
        r.expected += threshold;
        this.pendingStick = u < threshold;
        if (this.pendingStick) r.hits++;
        return this.pendingStick;
      }
      read(p, channel) {
        const id = (p.goalie ? "goalie." : "skater.") + channel;
        const v = this.lab.lookup(p.id, id);
        if (v !== undefined) this.lab.reads[id] = (this.lab.reads[id] ?? 0) + 1;
        return v;
      }
      skill(p, channel, rating) {
        const v = this.read(p, channel);
        if (v === undefined) return p.r(rating);
        // Substitute the task rating before position and fatigue. Preserve existing ability terms once.
        const sheet = { ...p.sheet, ratings: { ...p.sheet.ratings, [rating]: v } };
        return roleRatings(sheet, p.assigned)[rating] * (0.9 + 0.001 * p.energy);
      }
      contest(side, key, won) {
        const all = (this.lab.contests ??= [{}, {}]);
        const row = (all[side][key] ??= { tested: 0, won: 0 });
        row.tested++;
        row.won += Number(won);
        return won;
      }
      angle(g, x, y, dx) {
        // Synthetic partial adjustment to the stock target on controlled attacks only.
        // No read on a shot in flight, free puck, pull, or play outside the defending zone.
        if (
          !this.holder ||
          this.holder.i === g.i ||
          this.flight ||
          dx >= 64 ||
          this.teams[g.i].pulled
        )
          return this.go(g, x, y, 1);
        const value = this.read(g, "positioning");
        if (value === undefined) return this.go(g, x, y, 1);
        // Lag the target itself, never adjust leg speed, odds, or puck trajectory here.
        const lag = (99 - value) / 200;
        return this.go(g, x + (g.x - x) * lag, y + (g.y - y) * lag, 1);
      }
      placement(p, type) {
        const k = family(type);
        return k ? this.skill(p, k + "Accuracy", "shooting") : p.r("shooting");
      }
      velocity(p, type, standard) {
        const k = family(type);
        const v = k ? this.read(p, k + "Power") : undefined;
        return v === undefined ? standard : standard + (v - 75) * 0.6;
      }
      reboundLane(p, u) {
        const v = this.read(p, "reboundControl");
        const quality = v === undefined ? p.r("goaltending") : v * (0.9 + 0.001 * p.energy);
        const central = u < 0.42 - (quality + p.a("smother") * 1.3 - 75) * 0.006;
        const counts = (this.lab.rebounds ??= [
          { eligible: 0, central: 0 },
          { eligible: 0, central: 0 },
        ])[p.i];
        counts.eligible++;
        counts.central += Number(central);
        return central;
      }
    };
    const { liveEngine } = await import(wrapper);
    if (stock.info.version !== "0.35.0" || liveEngine.info === stock.info)
      throw Error("Baseline mismatch");
    Object.assign(liveEngine.info, { version: vectorVersion, preview: true });
    return liveEngine;
  } finally {
    hook.deregister();
  }
}
export let LiveMatch;
export async function play(setup, tape = [], vector) {
  const lookup = compile(setup, vector);
  return runSession(await engine(), setup, tape, null, { lookup, reads: {} });
}

// Private lab envelope. Never write to career saves or the stock recording registry.
export function record(setup, tape, vector) {
  compile(setup, vector);
  if (!Array.isArray(tape)) throw Error("Missing tape");
  return JSON.stringify({ engine: vectorVersion, pin, setup, tape, vector: vector ?? null });
}
export function replay(text) {
  const r = JSON.parse(text);
  if (
    r?.engine !== vectorVersion ||
    r.pin !== pin ||
    !Object.hasOwn(r, "vector") ||
    !r.setup ||
    !Array.isArray(r.tape)
  )
    throw Error("Incomplete vector recording");
  return play(r.setup, r.tape, r.vector ?? undefined);
}
