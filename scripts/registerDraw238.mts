import type { SimulationEngine, EngineInfo } from "../src/renderer/sim/engine/contract.mts";
import { engine, engineFor } from "../src/renderer/sim/engine/registry.mts";
export const drawVersion = "0.36.0-lab.draw204-9c1b65ecd851b8d9";

// One build-local, exact-version registration. Never mutate the active engine.
export function registerDraw(candidate: SimulationEngine) {
  const { id, version, contract, preview } = candidate.info;
  if (
    id !== "blue-line-live" ||
    version !== drawVersion ||
    !preview ||
    engine().info.version !== "0.35.0" ||
    engine().info.contract !== contract ||
    engineFor(candidate.info)
  )
    throw Error("Unsupported draw candidate");
  const entries = new Map([
    [version, Object.freeze({ ...candidate, info: Object.freeze({ ...candidate.info }) })],
  ]);
  function resolve(played: Pick<EngineInfo, "id" | "version">) {
    return (played.id === id ? entries.get(played.version) : undefined) ?? engineFor(played);
  }
  return Object.freeze({ resolve, route: entries.get(version)! });
}

// Exact event capabilities only. Recorded xG >= .12 for on-net goalie shots,
// sides reverse each period, total entries = carries + crossing passes + dump releases.
// This split does not measure retained control.
export const drawAnalytics = [
  [
    "const minor = Number(",
    'if (engine.version === "' + drawVersion + '") return 35;\n  const minor = Number(',
  ],
  ['["0.31.0",', '["' + drawVersion + '", "0.31.0",'],
];
