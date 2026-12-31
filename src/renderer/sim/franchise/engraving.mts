import type { Trophy } from "./trophies.mts";
import type { League } from "./types.mts";

/*
 * What is engraved on a trophy: each winner of this career, the first season first. The champions of a
 * season are saved with it, because a retired player keeps no season lines.
 */
export type Engraving = { year: number; club: string; names: string[] };
const MOST = 24;
const family = (name: string) => name.split(" ").slice(1).join(" ") || name;

/** Who played for the champions in the playoffs, by family name */
export function championNames(l: League, year: number, club: string): string[] {
  const games = Object.values(l.players).map((p) => {
    const line =
      year === l.season && l.playoffStats[p.id]
        ? l.playoffStats[p.id]
        : p.career.find((s) => s.playoffs && s.season === year && s.clubId === club);
    return { name: p.name, gp: line?.clubId === club ? line.gp : 0 };
  });
  return games
    .filter((x) => x.gp)
    .sort((a, b) => b.gp - a.gp || (a.name < b.name ? -1 : 1))
    .slice(0, MOST)
    .map((x) => x.name)
    .sort((a, b) => (family(a) + a < family(b) + b ? -1 : 1));
}
/** The winners on a trophy, oldest first. `pending` is a game that just ended and is not recorded yet. */
export function engravings(
  l: League,
  trophy: Trophy,
  pending?: { club: string; names: string[] },
): Engraving[] {
  const total = Math.round(Math.log2(l.config.playoffClubs)),
    { conference } = trophy;
  const list = conference
    ? [
        ...l.history.map((h) => ({ year: h.year, series: h.series ?? [] })),
        ...(l.history[0]?.year === l.season ? [] : [{ year: l.season, series: l.series }]),
      ].flatMap(({ year, series }) =>
        series.flatMap((s) => {
          if (s.round !== total - 1) return [];
          const [a, b] = s.wins;
          if ("winner" in s && !s.winner) return [];
          const club = s.clubs[a > b ? 0 : 1];
          return l.clubs.find((c) => c.id === club)?.conference === conference
            ? [{ year, club, names: [] }]
            : [];
        }),
      )
    : l.history.map((h) => ({
        year: h.year,
        club: h.champion,
        names: h.names ?? championNames(l, h.year, h.champion),
      }));
  if (pending && !list.some((x) => x.year === l.season))
    list.push({ year: l.season, club: pending.club, names: conference ? [] : pending.names });
  return list.sort((a, b) => a.year - b.year);
}
/** "D. PASTRNAK", as it is stamped in the metal */
export const stamped = (name: string) => {
  const rest = family(name);
  return (rest === name ? name : `${name[0]}. ${rest}`).toUpperCase();
};
