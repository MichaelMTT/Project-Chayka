import { addDays } from "./core.mts";
import { skillAt } from "./specialities.mts";
import type { InjuryEpisode, League, Player } from "./types.mts";

/**
 * How easily a player gets hurt, and when he is really back. Nothing here is shown as a number: the
 * user only sees who keeps getting hurt.
 */
function draw(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/**
 * Times the usual risk, from 0.55 for a player who is hardly ever hurt to 1.8. It belongs to the
 * player for the whole career and follows from the league's seed, so careers need no new field.
 */
export function fragility(l: League, p: Pick<Player, "id">) {
  const at = (n: number) => draw(`${l.config.seed} ${p.id} durability ${n}`);
  const bell = (at(1) + at(2) + at(3)) / 1.5 - 1;
  return Math.round(100 * Math.min(1.8, Math.max(0.55, Math.exp(bell * 0.75)))) / 100;
}
/** Days an injury from a game takes with the club's trainer, in the NHL and the AHL */
export const daysOut = (l: League, clubId: string | null, days: number) =>
  Math.max(1, Math.round(days * (1.2 - skillAt(l, clubId, "Trainer", ["recovery"]) / 250)));
/** Apply the trainer once, before comparing this report to the player's current return date. */
export function gameRecovery(l: League, clubId: string | null, base: number) {
  const days = daysOut(l, clubId, base);
  return { until: addDays(l.date, days), days };
}

/** Keep each reported condition intact. The latest return governs availability.
 * Ties retain the incumbent's recovery history, including an existing setback. */
export function recordInjury(p: Player, date: string, next: InjuryEpisode) {
  if (!p.injury || p.injury.until <= date) {
    p.injury = next;
    return;
  }
  const { overlapping = [], ...current } = p.injury;
  const others = overlapping.filter((x) => x.until > date);
  p.injury =
    next.until > current.until
      ? { ...next, overlapping: [current, ...others] }
      : { ...current, overlapping: [...others, next] };
}

/** Injuries shorter than this keep their date */
const SHORT = 6;
/**
 * A check two days before an injured player is due. One in four needs more time, once for each
 * injury, and fragile players more often. Returns the extra days, or 0.
 */
export function setback(l: League, p: Player): number {
  const x = p.injury;
  if (!x || x.slipped || !x.days || x.days < SHORT || x.until !== addDays(l.date, 2)) return 0;
  const at = (n: number) => draw(`${l.config.seed} ${p.id} ${x.until} ${n}`);
  if (at(1) >= 0.25 * fragility(l, p)) return 0;
  return Math.max(3, Math.round(x.days * (0.15 + at(2) * 0.35)));
}
