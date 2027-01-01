// Load one private variant by URL. Reject upstream drift rather than silently hooking the wrong read.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { compile, vectorVersion } from "./skillVector238.mts";
import { roleRatings } from "../src/renderer/engine/systems.mts";
import { instrument, runSession } from "./releaseLab371.mjs";
import { liveEngine as stock } from "../src/renderer/sim/engine/liveEngine.mts";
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
  swap(
    '(p.r("shooting") - 75) * 0.003',
    '((type === "Wrist shot" ? this.skill(p,"wristAccuracy","shooting") : p.r("shooting")) - 75) * 0.003',
  );
  swap(
    ": 98;\n    const ticks = Math.max(1, Math.round((gap(from, to)",
    ': type === "Wrist shot" ? this.velocity(p) : 98;\n    const ticks = Math.max(1, Math.round((gap(from, to)',
  );
  swap(
    '(p.r("passing") + p.a("tape")) / 100',
    '(this.skill(p,"passing","passing") + p.a("tape")) / 100',
  );
  swap('(p.r("shooting") - 75) * 0.0025', '(this.skill(p,"shotVolume","shooting") - 75) * 0.0025');
  swap('q.r("defence") + q.a("block")', 'this.skill(q,"blocking","defence") + q.a("block")');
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
      read(p, channel) {
        const id = "skater." + channel;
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
      velocity(p) {
        const v = this.read(p, "wristPower");
        return v === undefined ? 98 : 98 + (v - 75) * 0.6;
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
