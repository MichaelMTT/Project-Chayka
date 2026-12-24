import { CONTRACT_VERSION, type SimulationEngine } from "./contract.mts";
import { liveEngine } from "./liveEngine.mts";

/**
 * The only place that chooses an engine. The app always runs Codex's live engine. preview.mts is a
 * stand-in for tests and must never be imported here, so it stays out of the built app.
 */
let active: SimulationEngine = liveEngine;
export function registerEngine(engine: SimulationEngine) {
  if (engine.info.contract !== CONTRACT_VERSION)
    throw Error(
      `${engine.info.name} uses contract ${engine.info.contract}. This interface needs ${CONTRACT_VERSION}.`,
    );
  active = engine;
}
export const engine = () => active;
