import { group, quality, roster } from "./core.mts";
import type { League, Player } from "./types.mts";

/**
 * What a player is worth to one club's lineup, in goals over 82 games. Clubs run by the computer use
 * it to see who helps them. How a player did beyond the rating is left out on purpose: it hardly
 * follows a player to other teammates. Both were measured, see docs/PLAYER_VALUATION.md.
 */
type Kind = "G" | "D" | "C" | "W";
/** Goals over 82 games for one more point of quality, by place at the position */
export const places: Record<Kind, readonly number[]> = {
  G: [2.4, 0.6],
  D: [0.95, 0.95, 0.65, 0.65, 0.35, 0.35],
  C: [1.4, 0.9, 0.55, 0.2],
  W: [1.4, 1.4, 0.9, 0.9, 0.55, 0.55, 0.2, 0.2],
};
/** Quality of whoever fills an empty place */
const nobody = 58;
/** Clubs that go by the rating alone, as all did until 0.2.1. Only scripts/clublab.mjs fills it. */
export const ratingOnly = new Set<string>();

const sum = (kind: Kind, list: number[]) => {
  const best = [...list].sort((a, b) => b - a);
  return places[kind].reduce((n, w, i) => n + w * (best[i] ?? nobody), 0);
};
/** Goals a club gains by adding one player to those it has at the position. Never below zero. */
export const gained = (same: Player[], p: Player) => {
  const kind = group(p.position) as Kind,
    now = same.filter((q) => q.id !== p.id).map(quality);
  return sum(kind, [...now, quality(p)]) - sum(kind, now);
};
/** The whole lineup, for comparing a club before and after a move. Injuries are left out. */
export function strength(l: League, clubId: string) {
  return rosterStrength(roster(l, clubId));
}
export function rosterStrength(players: Player[]) {
  const by: Record<Kind, number[]> = { G: [], D: [], C: [], W: [] };
  for (const p of players) by[group(p.position) as Kind].push(quality(p));
  return (Object.keys(by) as Kind[]).reduce((n, k) => n + sum(k, by[k]), 0);
}
/** Goals one percent of the cap has to bring before a free agent is worth it */
export const perCap = 0.5;
