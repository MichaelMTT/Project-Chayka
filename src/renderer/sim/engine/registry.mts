import { CONTRACT_VERSION, type SimulationEngine } from "./contract.mts";
import { live020 } from "./frozen/live-0.2.0/index.mts";
import { liveEngine } from "./liveEngine.mts";
import { previewEngine } from "./preview.mts";

/**
 * The only place that chooses an engine. New games run on Codex's live engine. The preview engine
 * is kept so games recorded on it still open, and it is always labelled.
 */
const known: SimulationEngine[] = [liveEngine, live020, previewEngine];
let active: SimulationEngine = liveEngine;
export function registerEngine(engine: SimulationEngine) {
  if (engine.info.contract !== CONTRACT_VERSION)
    throw Error(
      `${engine.info.name} uses contract ${engine.info.contract}. This interface needs ${CONTRACT_VERSION}.`,
    );
  active = engine;
}
export const engine = () => active;
/** The engine that played a recorded game, or undefined when that version is not in this build. */
export const engineFor = (played: { id: string; version: string }) =>
  [active, ...known].find((e) => e.info.id === played.id && e.info.version === played.version);
