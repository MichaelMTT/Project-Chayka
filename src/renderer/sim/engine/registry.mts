import { live0340 } from "./frozen/live-0.34.0/index.mts";
import { live0330 } from "./frozen/live-0.33.0/index.mts";
import { live0320 } from "./frozen/live-0.32.0/index.mts";
import { live0310 } from "./frozen/live-0.31.0/index.mts";
import { live0290 } from "./frozen/live-0.29.0/index.mts";
import { live0250 } from "./frozen/live-0.25.0/index.mts";
import { live0240 } from "./frozen/live-0.24.0/index.mts";
import { live0230 } from "./frozen/live-0.23.0/index.mts";
import { live0210 } from "./frozen/live-0.21.0/index.mts";
import { live0200 } from "./frozen/live-0.20.0/index.mts";
import { live0190 } from "./frozen/live-0.19.0/index.mts";
import { live0180 } from "./frozen/live-0.18.0/index.mts";
import { live0170 } from "./frozen/live-0.17.0/index.mts";
import { live0160 } from "./frozen/live-0.16.0/index.mts";
import { live0150 } from "./frozen/live-0.15.0/index.mts";
import { live0140 } from "./frozen/live-0.14.0/index.mts";
import { live0130 } from "./frozen/live-0.13.0/index.mts";
import { live0120 } from "./frozen/live-0.12.0/index.mts";
import { live0110 } from "./frozen/live-0.11.0/index.mts";
import { live0100 } from "./frozen/live-0.10.0/index.mts";
import { live090 } from "./frozen/live-0.9.0/index.mts";
import { live080 } from "./frozen/live-0.8.0/index.mts";
import { live070 } from "./frozen/live-0.7.0/index.mts";
import { SUPPORTED_CONTRACTS, type SimulationEngine } from "./contract.mts";
import { live020 } from "./frozen/live-0.2.0/index.mts";
import { live030 } from "./frozen/live-0.3.0/index.mts";
import { live040 } from "./frozen/live-0.4.0/index.mts";
import { live050 } from "./frozen/live-0.5.0/index.mts";
import { live060 } from "./frozen/live-0.6.0/index.mts";
import { liveEngine } from "./liveEngine.mts";
import { previewEngine } from "./preview.mts";

/**
 * The only place that chooses an engine. New games run on the current live engine. Earlier versions
 * stay so games recorded on them still open. Before changing how the live engine plays, freeze the
 * version that has been released and add it here.
 */
const known: SimulationEngine[] = [
  liveEngine,
  live0340,
  live0330,
  live0320,
  live0310,
  live0290,
  live0250,
  live0240,
  live0230,
  live0210,
  live0200,
  live0190,
  live0180,
  live0170,
  live0160,
  live0150,
  live0140,
  live0130,
  live0120,
  live0110,
  live0100,
  live090,
  live080,
  live070,
  live060,
  live050,
  live040,
  live030,
  live020,
  previewEngine,
];
let active: SimulationEngine = liveEngine;
export function registerEngine(engine: SimulationEngine) {
  if (!SUPPORTED_CONTRACTS.includes(engine.info.contract))
    throw Error(
      `${engine.info.name} uses contract ${engine.info.contract}. This interface needs ${SUPPORTED_CONTRACTS.join(" or ")}.`,
    );
  active = engine;
}
export const engine = () => active;
/** The engine that played a recorded game, or undefined when that version is not in this build. */
export const engineFor = (played: { id: string; version: string }) =>
  [active, ...known, ...previews.values()].find(
    (e) => e.info.id === played.id && e.info.version === played.version,
  );

// An explicitly installed preview is discoverable by version only. A career
// must still choose it. Never replace a released engine or change the default.
import { isDraw } from "./drawPreview.mts";
const previews = new Map<string, SimulationEngine>();
export function installPreview(candidate: SimulationEngine) {
  const { id, version, contract, preview } = candidate.info;
  if (
    !preview ||
    id !== liveEngine.info.id ||
    !SUPPORTED_CONTRACTS.includes(contract) ||
    !isDraw(candidate.info) ||
    engineFor(candidate.info)
  )
    throw Error("Unsupported or duplicate engine preview");
  const pinned = Object.freeze({ ...candidate, info: Object.freeze({ ...candidate.info }) });
  previews.set(version, pinned);
  return pinned;
}
