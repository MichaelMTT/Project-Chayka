import { compile, type SkillVector } from "./skillVector238.mts";
import type {
  MatchSetup,
  SimulationEngine,
  TimedCommand,
  MatchReport,
} from "../src/renderer/sim/engine/contract.mts";
import { liveEngine as stock } from "../src/renderer/sim/engine/liveEngine.mts";
import { engineFor } from "../src/renderer/sim/engine/registry.mts";
import { digest } from "../src/renderer/sim/engine/digest.mts";
import { archive, verify } from "../src/renderer/sim/franchise/replay.mts";
import type { Archive } from "../src/renderer/sim/franchise/types.mts";

const info = { ...stock.info, version: "0.36.0-lab.transport.1", preview: true };
if (stock.info.version !== "0.35.0" || engineFor(info)) throw Error("Unpinned lab");
type Packet = { schema: 1; recipe: "neutral-1"; version: string; vector: SkillVector };
type Input = MatchSetup & { lab?: Packet };
type File = Archive & { binding?: string };
export function prepare(s: Input, vector: SkillVector): Input {
  if ("lab" in s) throw Error("Already routed");
  compile(s, vector);
  return structuredClone({
    ...s,
    lab: { schema: 1 as const, recipe: "neutral-1" as const, version: info.version, vector },
  });
}
function unpack(s: Input) {
  const { lab, ...raw } = structuredClone(s);
  if (
    !lab ||
    Object.keys(lab).sort().join() !== "recipe,schema,vector,version" ||
    lab.schema !== 1 ||
    lab.version !== info.version ||
    lab.recipe !== "neutral-1" ||
    !lab.vector
  )
    throw Error("Missing skill envelope");
  compile(raw, lab.vector);
  // No independently calibrated intervention yet. Keep every stock input.
  return raw;
}
const tag = (r: MatchReport) => ({ ...r, engine: { ...info } });
export const route: SimulationEngine = {
  info,
  async result(s, t) {
    return tag(await stock.result(unpack(s), t));
  },
  async open(s, t) {
    const session = await stock.open(unpack(s), t);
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
  const r = await route.result(a.setup, a.log);
  if (digest(r) !== a.digest || r.score.join() !== a.score.join()) throw Error("Replay mismatch");
  return route;
}
export async function job(data: { engine: Archive["engine"]; setup: Input; log: TimedCommand[] }) {
  const { engine, setup, log } = data;
  if (engine.id !== info.id || engine.version !== info.version) throw Error("Wrong worker");
  const before = await binding(data);
  const report = await route.result(setup, log);
  return { before, report };
}

// Supply the controller with the normal public shape. The additional per-player
// vector lives only in a closure over an independently verified recording.
export async function playback(file: File) {
  const snapshot = structuredClone(file);
  const engine = await reader(snapshot);
  if (engine !== route) return { engine, setup: snapshot.setup, log: snapshot.log };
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
