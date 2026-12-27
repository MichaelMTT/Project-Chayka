import { ageOf, overall } from "./core.mts";
import type { League, Player, Ratings } from "./types.mts";

export const LEAST = 5,
  BEST = 99;
/** Whether what he will reach can still be set. An older player is what he is. */
export const canStillGrow = (l: League, p: Player) => ageOf(l, p) < 27;
/** Commissioner tool: sets the ratings of a player and, while he is young, what he will probably reach. */
export function editPlayer(
  l: League,
  playerId: string,
  ratings: Ratings,
  potential?: number,
): League {
  if (!l.config.commissioner) throw Error("Turn on commissioner tools in Settings first.");
  const p = l.players[playerId];
  if (!p || p.status === "retired") throw Error("That player cannot be changed.");
  const good = (v: unknown) => Number.isInteger(v) && +v! >= LEAST && +v! <= BEST;
  const keys = Object.keys(p.ratings) as (keyof Ratings)[];
  if (!keys.every((k) => good(ratings[k])) || (potential !== undefined && !good(potential)))
    throw Error(`Ratings are whole numbers from ${LEAST} to ${BEST}.`);
  const n = structuredClone(l),
    q = n.players[playerId];
  for (const k of keys) q.ratings[k] = ratings[k];
  const now = overall(q);
  if (potential !== undefined && canStillGrow(l, p)) {
    if (potential < now)
      throw Error(`He is already ${now} overall, so he cannot be expected to reach ${potential}.`);
    // A ceiling from an earlier breakout no longer fits.
    if (potential !== p.potential) delete q.ceiling;
    q.potential = potential;
  } else q.potential = Math.max(q.potential, now);
  // The chart shows where the season started, which for this player is now here.
  const last = q.growth.at(-1);
  if (last?.season === n.season) last.overall = now;
  return n;
}
