import { available, clubOf, overall, roster } from "./core.mts";
import { repairLines } from "./lines.mts";
import { points, savePct, tabulate } from "./records.mts";
import { linesNow } from "./season.mts";
import type { Game, League, Player, SeasonLine } from "./types.mts";

/** The line that counts now: this season, the playoffs once they started, or the affiliate */
export function seasonOf(l: League, p: Player): { s: SeasonLine; affiliate: boolean } | null {
  const main = (l.phase === "Playoffs" && l.playoffStats[p.id]) || l.stats[p.id];
  const farm = l.affiliate.stats[p.id];
  if (p.status === "minors" && farm?.gp) return { s: farm, affiliate: true };
  return main?.gp ? { s: main, affiliate: false } : farm?.gp ? { s: farm, affiliate: true } : null;
}
/** Where a skater's points or a goalie's save percentage place in the league. Null for a goalie with few games. */
export function placeOf(l: League, p: Player): number | null {
  const now = seasonOf(l, p);
  if (!now || now.affiliate) return null;
  const all = now.s.playoffs ? l.playoffStats : l.stats,
    goalie = p.position === "G";
  const list = Object.entries(all).filter(([id]) => (l.players[id]?.position === "G") === goalie);
  if (!goalie) return 1 + list.filter(([, s]) => points(s) > points(now.s)).length;
  // Half the games of the busiest goalie, so one good night does not lead the league.
  const least = Math.max(...list.map(([, s]) => s.gp)) / 2;
  if (now.s.gp < least) return null;
  const own = savePct(now.s) ?? 0;
  return 1 + list.filter(([, s]) => s.gp >= least && (savePct(s) ?? 0) > own).length;
}
export type Duel = {
  label: string;
  kind: "count" | "rate" | "rating";
  /** Away club first, as on the scoreboard */
  sides: [{ p: Player; value: number }, { p: Player; value: number }];
};
/** The players to watch in a game: this season's leaders of both clubs, or the best rated ones before anyone has played */
export function duels(l: League, away: string, home: string): Duel[] {
  const clubs = [away, home].map((id) => {
    const ready = roster(l, id).filter((p) => available(l, p)),
      stats = linesNow(l, id);
    return { ready, stats, played: ready.some((p) => stats[p.id]?.gp) };
  });
  const best = (
    label: string,
    kind: Duel["kind"],
    test: (p: Player) => boolean,
    value: (p: Player, s: SeasonLine | undefined) => number | null,
  ): Duel[] => {
    const sides = clubs.map(({ ready, stats }) =>
      ready
        .filter(test)
        .map((p) => ({ p, value: value(p, stats[p.id]) }))
        .filter((x): x is { p: Player; value: number } => x.value !== null)
        // The better rated of two equal players, then a fixed order.
        .sort(
          (a, b) => b.value - a.value || overall(b.p) - overall(a.p) || (a.p.id < b.p.id ? -1 : 1),
        ),
    );
    return sides[0][0] && sides[1][0] ? [{ label, kind, sides: [sides[0][0], sides[1][0]] }] : [];
  };
  const skater = (p: Player) => p.position !== "G",
    defense = (p: Player) => /D$/.test(p.position);
  if (!clubs.every((c) => c.played))
    return [
      ...best(
        "Best forward",
        "rating",
        (p) => skater(p) && !defense(p),
        (p) => overall(p),
      ),
      ...best("Best defenseman", "rating", defense, (p) => overall(p)),
      ...best(
        "Best goalie",
        "rating",
        (p) => !skater(p),
        (p) => overall(p),
      ),
    ];
  // The goalie who plays most, and not a backup with one good night.
  const first = new Set(
    clubs.flatMap(({ ready, stats }) => {
      const [g] = ready
        .filter((p) => !skater(p) && stats[p.id]?.gp)
        .sort((a, b) => stats[b.id].gp - stats[a.id].gp || (a.id < b.id ? -1 : 1));
      return g ? [g.id] : [];
    }),
  );
  return [
    ...best("Points", "count", skater, (_, s) => (s?.gp ? points(s) : null)),
    ...best("Goals", "count", skater, (_, s) => (s?.gp ? s.g : null)),
    ...best("Assists", "count", skater, (_, s) => (s?.gp ? s.a : null)),
    ...best(
      "Save percentage",
      "rate",
      (p) => first.has(p.id),
      (_, s) => (s ? savePct(s) : null),
    ),
  ];
}
/** The goalie at the top of the lines as they would be used now. Null when the club cannot dress a lineup. */
export function likelyGoalie(l: League, clubId: string): Player | null {
  const id = repairLines(l, clubOf(l, clubId)).lines?.goalies[0];
  return (id && l.players[id]) || null;
}
/** Games these two clubs have already played this season, newest first */
export const meetings = (l: League, g: Game) =>
  l.schedule
    .filter((x) => x.result && [x.home, x.away].sort().join() === [g.home, g.away].sort().join())
    .reverse();
/** A club's record in the playoffs, or in the regular season before them */
export const recordNow = (l: League, clubId: string, playoffs: boolean) =>
  tabulate(
    l,
    l.schedule.flatMap((g) =>
      g.result && !!g.series === playoffs ? [{ home: g.home, away: g.away, ...g.result }] : [],
    ),
  ).find((r) => r.clubId === clubId)!;
