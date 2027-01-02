import { compile, type SkillVector } from "../../scripts/sprintSkills238.mts";
import type {
  MatchSetup,
  SimulationEngine,
  TimedCommand,
  MatchReport,
} from "../../src/renderer/sim/engine/contract.mts";
import { liveEngine as stock } from "../../src/renderer/sim/engine/liveEngine.mts";
import { engineFor } from "../../src/renderer/sim/engine/registry.mts";

import { archive, verify } from "../../src/renderer/sim/franchise/replay.mts";
import type { Archive } from "../../src/renderer/sim/franchise/types.mts";

import { liveEngine as prospective } from "./wrapper.mts";
const info = { ...stock.info, version: "0.36.0-lab.draw204-9c1b65ecd851b8d9", preview: true };
if (stock.info.version !== "0.35.0" || engineFor(info)) throw Error("Unpinned lab");
type Packet = { schema: 1; recipe: "sprint-1"; version: string; vector: SkillVector };
type Input = MatchSetup & { lab?: Packet };
type File = Archive & { setup: Input; binding?: string };
export function prepare(s: Input, vector: SkillVector): Input {
  if ("lab" in s) throw Error("Already routed");
  compile(s, vector);
  return structuredClone({
    ...s,
    lab: { schema: 1 as const, recipe: "sprint-1" as const, version: info.version, vector },
  });
}
function unpack(s: Input) {
  const { lab, ...raw } = structuredClone(s);
  if (
    !lab ||
    Object.keys(lab).sort().join() !== "recipe,schema,vector,version" ||
    lab.schema !== 1 ||
    lab.version !== info.version ||
    lab.recipe !== "sprint-1" ||
    !lab.vector
  )
    throw Error("Missing skill envelope");
  compile(raw, lab.vector);
  // Validate the envelope before forwarding a private copy.
  return raw;
}
function checked(s: Input) {
  unpack(s);
  return structuredClone(s);
}
const tag = (r: MatchReport) => ({ ...r, engine: { ...info } });
import { installPreview } from "../../src/renderer/sim/engine/registry.mts";
const candidate: SimulationEngine = {
  info,
  async result(s, t) {
    return tag(await prospective.result(checked(s), t));
  },
  async open(s, t) {
    const session = await prospective.open(checked(s), t);
    return {
      setup: s,
      get time() {
        return session.time;
      },
      send: (a, b) => session.send(a, b),
      advance: (t) => session.advance(t),
      report: () => tag(session.report()),
      close: () => session.close(),
    };
  },
};
export const route = installPreview(candidate);
export async function binding(x: unknown) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(x)));
  return Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, "0")).join("");
}
export async function seal(...args: Parameters<typeof archive>): Promise<File> {
  const a = structuredClone(archive(...args));
  if (a.engine.version !== info.version || a.engine.id !== info.id) throw Error("Wrong writer");
  unpack(a.setup);
  return { ...a, binding: await binding(a) };
}
export async function reader(file: File) {
  const { binding: stamp, ...a } = structuredClone(file);
  if (!("binding" in file) && !("lab" in a.setup) && a.engine.version !== info.version)
    return verify(a, engineFor);
  if (
    a.engine.id !== info.id ||
    a.engine.version !== info.version ||
    !stamp ||
    (await binding(a)) !== stamp ||
    !a.digest?.startsWith("1:")
  )
    throw Error("Incompatible recording");
  // Dispatch only after validating version, envelope and current digest recipe.
  return verify(a, engineFor);
}
export async function job(data: { engine: Archive["engine"]; setup: Input; log: TimedCommand[] }) {
  const { engine, setup, log } = data;
  if (engine.id !== info.id || engine.version !== info.version) throw Error("Wrong worker");
  const before = await binding(data);
  const selected = engineFor(engine);
  if (selected !== route) throw Error("Unregistered preview");
  const report = await selected.result(setup, log);
  return { before, report };
}

// Supply the controller with the normal public shape. The additional per-player
// vector lives only in a closure over an independently verified recording.
export async function playback(file: File) {
  const snapshot = structuredClone(file);
  const engine = await reader(snapshot);
  if (!("lab" in snapshot.setup)) return { engine, setup: snapshot.setup, log: snapshot.log };
  const setup = unpack(snapshot.setup);
  const expected = await binding([setup, snapshot.log]);
  const check = async (s: MatchSetup, t: TimedCommand[] | undefined) => {
    if ((await binding([s, t])) !== expected) throw Error("Recording setup or commands changed");
  };
  const locked: SimulationEngine = {
    info: engine.info,
    async result(s, t) {
      await check(s, t);
      return engine.result(snapshot.setup, snapshot.log);
    },
    async open(s, t) {
      await check(s, t);
      const session = await engine.open(snapshot.setup, snapshot.log);
      return {
        setup: s,
        get time() {
          return session.time;
        },
        advance: (t) => session.advance(t),
        report: () => session.report(),
        close: () => session.close(),
        async send() {
          throw Error("Read-only recording");
        },
      };
    },
  };
  return { engine: locked, setup, log: structuredClone(snapshot.log) };
}
