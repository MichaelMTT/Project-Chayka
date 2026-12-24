import { CONTRACT_VERSION, type SimulationEngine } from "./contract.mts";
import { previewEngine } from "./preview.mts";

/**
 * The only place that chooses an engine. Codex's engine calls registerEngine at startup, or the
 * import below is replaced. Nothing else in the interface may import preview.mts.
 */
let active: SimulationEngine = previewEngine;
export function registerEngine(engine: SimulationEngine) {
  if (engine.info.contract !== CONTRACT_VERSION)
    throw Error(
      `${engine.info.name} uses contract ${engine.info.contract}. This interface needs ${CONTRACT_VERSION}.`,
    );
  active = engine;
}
export const engine = () => active;
