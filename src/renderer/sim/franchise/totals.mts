import type { CareerTotal, Player, SeasonLine } from "./types.mts";

/**
 * Totals of retired players. Their season lines made up most of a long career's file, and no rule
 * reads them once a player is done, so only the sums are kept.
 */
export function addLine(into: CareerTotal | undefined, line: SeasonLine): CareerTotal {
  const { season, playoffs: _, clubId, stints, ...stats } = line;
  const teams = stints?.length ? [...new Set(stints.map((row) => row[0]))] : [clubId];
  if (!into) return { ...stats, seasons: 1, first: season, last: season, clubs: teams };
  const { seasons, first, last, clubs, ...sums } = into;
  const a = sums as Record<string, number | null | undefined>,
    b = stats as Record<string, number | null | undefined>;
  // A number one season does not have makes the total unknown, not lower.
  const added = Object.fromEntries(
    [...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => {
      const x = a[k] ?? null,
        y = b[k] ?? null;
      return [k, x === null || y === null ? null : x + y];
    }),
  ) as typeof stats;
  return {
    ...added,
    seasons: seasons + 1,
    first: Math.min(first, season),
    last: Math.max(last, season),
    clubs: [...new Set([...clubs, ...teams])],
  };
}
/** Replaces the season lines of a retired player by totals. Doing it again changes nothing. */
export function keepTotals(p: Player) {
  // Damaged lines are left as they are. checkLeague refuses the career afterwards.
  if (p.status !== "retired" || !Array.isArray(p.career) || !Array.isArray(p.minors ?? [])) return;
  const totals = { ...p.totals };
  for (const s of p.career) {
    const kind = s.playoffs ? "playoffs" : "regular";
    totals[kind] = addLine(totals[kind], s);
  }
  for (const s of p.minors ?? []) {
    const kind = s.playoffs ? "affiliatePlayoffs" : "affiliate";
    totals[kind] = addLine(totals[kind], s);
  }
  p.career = [];
  delete p.minors;
  if (Object.keys(totals).length) p.totals = totals;
}
