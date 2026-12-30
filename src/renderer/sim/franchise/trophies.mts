import { clubOf } from "./core.mts";
import type { League, Series } from "./types.mts";

/** What a club lifts when it wins its conference or the final. The affiliates have trophies of their own. */
export type Trophy = { kind: "cup" | "east" | "west" | "bowl"; name: string; conference?: string };

/** The trophy of a series, for the club that wins it. Null in the earlier rounds. */
export function trophyOf(
  l: League,
  s: Pick<Series, "clubs" | "round">,
  winner: string,
): Trophy | null {
  const total = Math.round(Math.log2(l.config.playoffClubs)),
    league = l.level ? "AHL " : "";
  if (s.round === total) return { kind: l.level ? "bowl" : "cup", name: `${league}champions` };
  const [a, b] = s.clubs.map((id) => clubOf(l, id).conference);
  if (s.round !== total - 1 || a !== b) return null;
  const { conference } = clubOf(l, winner);
  return {
    kind: l.level ? "bowl" : /^w/i.test(conference) ? "west" : "east",
    name: `${league}${conference} Conference champions`,
    conference,
  };
}
/** What the user's club won with its newest series, if it won one */
export function trophyWon(l: League): Trophy | null {
  const s = l.series.filter((s) => s.winner && s.clubs.includes(l.user)).at(-1);
  return s?.winner === l.user ? trophyOf(l, s, l.user) : null;
}
/** The headline of a series the user's club won */
export const wonTitle = (l: League, s: Pick<Series, "clubs" | "round">, foe: string) => {
  const t = trophyOf(l, s, l.user);
  return t ? `You are ${t.name}` : `You beat ${foe}`;
};
