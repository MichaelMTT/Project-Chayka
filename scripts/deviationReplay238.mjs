// Offline synthetic sensitivity recording. This engine is never registered
// with the game. The standard command tape alone cannot recover these inputs.
import { registerHooks } from "node:module";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { played } from "../src/renderer/engine/curve.mts";
import * as lab from "./vectorLab238.mjs";
import { runSession } from "./releaseLab371.mjs";
import { compile, vectorVersion } from "./skillVector238.mts";
import { strideStep } from "./neutralStride238.mjs";

export const version = "0.36.0-lab.deviation.1";
const axes = ["speed", "acceleration", "agility", "combined", "stickChecking", "endurance"];
// Detect drift across local experiments. The base lab separately checks
// stock dependencies. These checksums do not authenticate external input.
const pin = createHash("sha256");
for (const file of [
  "deviationReplay238.mjs",
  "neutralStride238.mjs",
  "skillVector238.mts",
  "vectorLab238.mjs",
  "releaseLab371.mjs",
  "exposure371.mjs",
])
  pin
    .update(file)
    .update(readFileSync(new URL(file, import.meta.url), "utf8").replaceAll("\r\n", "\n"));
const revision = pin.digest("hex");

function exact(obj, keys) {
  if (
    !obj ||
    typeof obj !== "object" ||
    Object.getPrototypeOf(obj) !== Object.prototype ||
    Reflect.ownKeys(obj).length !== keys.length ||
    !keys.every((key) => Object.hasOwn(Object.getOwnPropertyDescriptor(obj, key) ?? {}, "value"))
  )
    throw Error("Invalid deviation metadata");
}
function validate(setup, tape, changes) {
  if (
    !Array.isArray(setup?.teams) ||
    setup.teams.length !== 2 ||
    !Number.isSafeInteger(setup.seed) ||
    !Array.isArray(tape) ||
    !Array.isArray(changes)
  )
    throw Error("Invalid deviation inputs");
  const sheets = new Map();
  for (const team of setup.teams)
    for (const p of team.players) {
      if (typeof p.id !== "string" || !p.id.trim() || sheets.has(p.id))
        throw Error("Invalid roster identity");
      sheets.set(p.id, p);
    }
  const fields = {
    "next-unit": ["request"],
    matching: ["rules"],
    instruction: ["playerId", "instruction"],
    tactics: ["tactics"],
    lines: ["lines"],
    goalie: ["playerId"],
    "empty-net": ["pulled"],
    timeout: [],
  };
  let last = 0;
  for (const cmd of tape) {
    exact(cmd, ["at", "side", "command"]);
    if (
      !Number.isFinite(cmd.at) ||
      cmd.at < last ||
      !Number.isSafeInteger(cmd.at * 10) ||
      !["home", "away"].includes(cmd.side) ||
      typeof cmd.command?.type !== "string" ||
      !Object.hasOwn(fields, cmd.command.type)
    )
      throw Error("Invalid deviation tape");
    exact(cmd.command, ["type", ...fields[cmd.command.type]]);
    if (cmd.command.type === "empty-net" && typeof cmd.command.pulled !== "boolean")
      throw Error("Invalid pulled flag");
    last = cmd.at;
  }
  const probes = new Map(),
    loadDeltas = new Map();
  const players = [];
  for (const change of changes) {
    exact(change, ["player", "axis", "delta"]);
    const { player, axis, delta } = change;
    const p = sheets.get(player);
    if (
      !p ||
      !["C", "LW", "RW", "LD", "RD"].includes(p.position) ||
      probes.has(player) ||
      !axes.includes(axis) ||
      ![-1, 0, 1].includes(delta)
    )
      throw Error("Invalid deviation target");
    probes.set(player, change);
    if (delta && axis === "endurance") loadDeltas.set(player, delta);
    // Zero means use the unaltered task path, including extreme grades.
    // Check interventions replace only the post-curve defence input.
    if (delta && axis === "stickChecking") {
      const value = Math.min(98, Math.max(2, played(p.ratings, p.position).defence + 8 * delta));
      players.push({
        player,
        skills: {
          "skater.stickChecking": {
            kind: "fictional-prior",
            low: Math.max(1, value - 12),
            value,
            high: Math.min(99, value + 12),
          },
        },
      });
    }
  }
  return { probes, loadDeltas, lookup: compile(setup, { version: 2, players }) };
}

export let LiveMatch;
let ready;
async function load() {
  await lab.engine();
  LiveMatch = class extends lab.LiveMatch {
    read(p, channel) {
      if (this.clock < 0 && channel === "stickChecking") return undefined;
      return super.read(p, channel);
    }
    push(p, top, grip) {
      const probe = this.lab?.probes.get(p.id);
      if (
        !probe?.delta ||
        probe.axis === "stickChecking" ||
        probe.axis === "endurance" ||
        this.phase !== "play" ||
        this.clock < 0 ||
        p.goalie ||
        this.leaving.has(p)
      )
        return super.push(p, top, grip);
      const { x, y, vx, vy, tx, ty, goalie, down, effort } = p;
      const speed = Math.hypot(vx, vy);
      const axis =
        probe.axis !== "combined"
          ? probe.axis
          : Math.abs(vx * (ty - y) - vy * (tx - x)) > 1e-10 * speed * Math.hypot(tx - x, ty - y)
            ? "agility"
            : speed < 0.85 * top * effort
              ? "acceleration"
              : "speed";
      // top already reflects the skater's played skating, burst, current
      // energy and carriage. Apply exactly one stride to the original state.
      const next = strideStep(
        { x, y, vx, vy, tx, ty, goalie, down, effort },
        { tick: this.tick, top, grip },
        { skill: "skater." + axis, delta: probe.delta },
      );
      super.push(p, top, grip);
      if (p.vx !== next.vx || p.vy !== next.vy) {
        this.lab.changed[axis]++;
        Object.assign(p, { x: next.x, y: next.y, vx: next.vx, vy: next.vy });
      }
    }
  };
  const wrapper = new URL("../src/renderer/sim/engine/liveEngine.mts?deviation238", import.meta.url)
    .href;
  const hook = registerHooks({
    resolve(s, c, next) {
      return c.parentURL === wrapper && s === "../../engine/live.mts"
        ? { url: import.meta.url, shortCircuit: true }
        : next(s, c);
    },
  });
  try {
    const { liveEngine } = await import(wrapper);
    if (liveEngine.info.version !== "0.35.0") throw Error("Unexpected baseline");
    Object.assign(liveEngine.info, { version, preview: true });
    return liveEngine;
  } finally {
    hook.deregister();
  }
}

function finite(key, value) {
  if (typeof value === "number" && !Number.isFinite(value)) throw Error("Nonfinite recording");
  return value;
}
export function record(setup, tape = [], changes = []) {
  validate(setup, tape, changes);
  const text = JSON.stringify(
    { engine: version, base: vectorVersion, revision, setup, tape, changes },
    finite,
  );
  return text;
}

export function replay(text) {
  if (typeof text !== "string") throw Error("Expected a deviation recording");
  const envelope = JSON.parse(text, finite);
  exact(envelope, ["engine", "base", "revision", "setup", "tape", "changes"]);
  const { engine, base, setup, tape, changes } = envelope;
  if (engine !== version || base !== vectorVersion || envelope.revision !== revision)
    throw Error("Incompatible deviation recording");
  const extras = validate(setup, tape, changes);
  return run(setup, tape, extras);
}
async function run(setup, tape, extras) {
  const engine = await (ready ??= load());
  const { probes, loadDeltas, ...result } = await runSession(engine, setup, tape, null, {
    ...extras,
    reads: {},
    changed: { speed: 0, acceleration: 0, agility: 0 },
  });
  return result;
}
export function play(setup, tape = [], changes = []) {
  validate(setup, tape, changes);
  JSON.stringify([setup, tape, changes], finite);
  const [game, commands, probes] = structuredClone([setup, tape, changes]);
  return run(game, commands, validate(game, commands, probes));
}
