import { fit, roleRatings, roles } from "../../engine/systems.mts";
import type { Lines, PlayerSheet } from "../engine/contract.mts";
import { deployments } from "../franchise/unitLines.mts";
import { overallAs } from "../franchise/core.mts";

export type Spot = { group: keyof Lines; unit: number; at: number };
export const unitOf = (l: Lines, s: Spot): string[] =>
  s.group === "goalies"
    ? l.goalies
    : s.group === "extra"
      ? (l.extra ?? [])
      : (l[s.group]?.[s.unit] ?? []);
export const special = (g: keyof Lines) => g !== "forwards" && g !== "defence" && g !== "goalies";

/** Project only the engine's positional modifier. Energy and live effects are separate. */
export function slotRating(p: PlayerSheet, s: Spot) {
  const slot = s.group === "forwards" ? s.at : s.group === "defence" ? 3 + s.at : -1;
  const factor = fit(p.position, slot, p.alternate, p.familiarity);
  const base = overallAs(p.ratings, p.position);
  const ratings = roleRatings(p, slot);
  const affected = (Object.keys(ratings) as (keyof typeof ratings)[]).filter(
    (k) => p.ratings[k] !== ratings[k],
  );
  return {
    base,
    rating: overallAs(ratings, roles[slot] ?? p.position),
    penalty: Math.round(1000 * (1 - factor)) / 10,
    affected,
  };
}

/** A card-to-card gesture always exchanges two actual spots. The picker can instead
 * assign a skater on both units. Never duplicate a player within one unit. */
export function replaceSpot(lines: Lines, target: Spot, id: string, source?: Spot): Lines | null {
  const next = structuredClone(lines);
  const unit = unitOf(next, target),
    old = unit[target.at];
  if (!old || (source && unitOf(next, source)[source.at] !== id)) return null;
  if (old === id) return next;
  if (special(target.group)) {
    if (![...next.forwards.flat(), ...next.defence.flat()].includes(id)) return null;
    if (source && source.group !== target.group) return null;
    if (source && source.unit !== target.unit) {
      const from = unitOf(next, source);
      if (from.includes(old) || unit.includes(id)) return null;
      from[source.at] = old;
    } else {
      const k = unit.indexOf(id);
      if (k >= 0) unit[k] = old;
    }
  } else {
    const area = target.group === "goalies" ? [next.goalies] : [...next.forwards, ...next.defence];
    for (const u of area) {
      const k = u.indexOf(id);
      if (k >= 0) u[k] = old;
    }
  }
  unit[target.at] = id;
  if (
    (target.group === "forwards" || target.group === "defence") &&
    ![...next.forwards.flat(), ...next.defence.flat()].includes(old)
  )
    for (const u of deployments(next)) {
      const k = u.indexOf(old);
      if (k >= 0) u[k] = id;
    }
  return next;
}
