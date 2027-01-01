import { plain } from "./art.mts";
import { clamp } from "./core.mts";
import { sizes2026 } from "./sizes2026.mts";
import type { League, Player } from "./types.mts";

type Size = { unavailable?: boolean; height: number; weight: number; estimated: boolean };

const defence = [74, 2.2, 204, 16] as const;
const byPosition = {
  C: [73.1, 2, 197, 14],
  LW: [73, 2.2, 199, 17],
  RW: [72.8, 2.4, 197, 17],
  LD: defence,
  RD: defence,
  G: [74.9, 1.8, 201, 17],
} as const;

function samples(key: string): [number, number] {
  // Hash the identity, then mix two independent inputs for a Box–Muller pair.
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  const unit = (salt: number) => {
    let h = hash ^ salt;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (((h ^ (h >>> 16)) >>> 0) + 0.5) / 2 ** 32;
  };
  const radius = Math.sqrt(-2 * Math.log(unit(0x9e3779b9)));
  const angle = 2 * Math.PI * unit(0x3c6ef372);
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
}

function draftedHere(l: League, p: Player): boolean {
  const year = p.drafted?.year;
  if (year === undefined || year <= l.config.startYear) return false;
  if (l.scouting.drafted?.[p.id] || l.draft?.made.some((pick) => pick.playerId === p.id))
    return true;
  // Imported rights can have any draft year. They join the growth log by the first camp,
  // while a player taken from a later draft class first joins it in their draft year.
  const firstCamp = p.growth[0]?.season;
  const beforeCamp = l.phase === "Free agency" && l.season + 1 === year && p.status !== "retired";
  return (
    year > l.config.startYear + 1 && (firstCamp === year || (firstCamp === undefined && beforeCamp))
  );
}

export function sizeOf(l: League, p: Player): Size {
  const key = plain(p.name) + p.birth;
  const known = sizes2026.get(key);
  const height = p.height ?? known?.[0];
  const weight = p.weight ?? known?.[1];
  if (height !== undefined && weight !== undefined) return { height, weight, estimated: false };

  const [meanHeight, heightSpread, meanWeight, weightSpread] = byPosition[p.position];
  const [heightSample, weightSample] = samples(key + p.position);
  const correlation = p.position === "G" ? 0.6 : 0.73;
  const weightZ = correlation * heightSample + Math.sqrt(1 - correlation ** 2) * weightSample;
  return {
    height: height ?? clamp(Math.round(meanHeight + heightSpread * heightSample), 67, 80),
    weight: weight ?? clamp(Math.round(meanWeight + weightSpread * weightZ), 155, 260),
    ...(p.real && p.worldOrigin && p.estimatedRating ? { unavailable: true } : {}),
    estimated:
      !!(p.real && p.worldOrigin && p.estimatedRating) ||
      (l.source.kind !== "original" && p.status !== "pool" && !draftedHere(l, p)),
  };
}

export const heightText = (height: number) => `${Math.floor(height / 12)}′${height % 12}″`;

export function sizeText({ height, weight, estimated, unavailable }: Size, long = false): string {
  if (unavailable) return "Unknown";
  const feet = heightText(height);
  const metricHeight = long ? ` (${Math.round(height * 2.54)} cm)` : "";
  const metricWeight = long ? ` (${Math.round(weight * 0.45359237)} kg)` : "";
  return `${feet}${metricHeight}, ${weight} lb${metricWeight}${estimated ? ", estimated" : ""}`;
}
