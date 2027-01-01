import { addDays, daysBetween } from "./core.mts";
import { czechELJ } from "./czechELJ.mts";
import type { BackgroundLeague } from "./backgroundIndex.mts";
import { backgroundSeason } from "./backgroundRounds.mts";
import type { League, Player } from "./types.mts";
import type { WorldStanding } from "./world.mts";

// https://www.czehockey.cz/competition/description/1
// Phase-two dates are simulated. Resolve groups only after the last first-phase game.
export const groupDates = (season: number) =>
  Array.from({ length: 6 }, (_, i) => addDays(season + 1 + "-02-24", 3 * i));
const seeds = [
  [1, 6, 7, 12],
  [2, 5, 8, 11],
  [3, 4, 9, 10],
  [13, 14, 15, 16],
];
const rounds = [
  [
    [0, 3],
    [1, 2],
  ],
  [
    [2, 0],
    [3, 1],
  ],
  [
    [0, 1],
    [2, 3],
  ],
];

// https://www.czehockey.cz/competition/format/1 article 6.
// Never turn a projected line, a senior game or a later group game into club credit.
export function eligibleForGroup(p: Player, season: number, team: string) {
  const end = daysBetween(season + "-07-01", season + 1 + "-02-20");
  const start = daysBetween(season + "-07-01", season + "-09-04");
  const days = new Set<number>();
  for (const [year, league, club, dates] of p.appearances ?? []) {
    if (year !== season || league !== czechELJ || club !== team) continue;
    for (const day of dates) if (day >= start && day <= end) days.add(day);
  }
  return days.size >= 23;
}
function carry(r: WorldStanding, base: WorldStanding) {
  const row = { ...r };
  for (const k of ["gp", "w", "l", "otl", "gf", "ga", "pts"] as const) row[k] += base[k];
  return row;
}

export function secondPhase(
  l: Pick<League, "season" | "date" | "config" | "players" | "eljHome">,
  field: BackgroundLeague,
  first: ReturnType<typeof backgroundSeason>,
  today = false,
) {
  const { table } = first;
  if (field.name !== czechELJ || table.length !== 16 || table.some((row) => row.gp !== 45)) return;
  const ids = field.clubs.map((c) => c.id).sort();
  const groups = seeds.map((ranks) => ranks.map((n) => ids.indexOf(table[n - 1].team)));
  if (groups.flat().includes(-1)) return;
  const draw = {
    dates: groupDates(l.season),
    pairs(round: number): [number, number][] {
      if (round < 0 || round >= 6) return [];
      return groups.flatMap((g) =>
        rounds[round % 3].map(([a, b]): [number, number] =>
          round < 3 ? [g[a], g[b]] : [g[b], g[a]],
        ),
      );
    },
  };
  const clubs = field.clubs.map((c) => ({
    ...c,
    players: c.players.filter((r) => {
      const p = l.players[r.id];
      if (p) return eligibleForGroup(p, l.season, c.name);
      // Local generated goalies stay at one club all season (Art. 6).
      return (
        r.id.startsWith("depth/") && (r.position === "G" || (first.stats.get(r.id)?.gp ?? 0) >= 23)
      );
    }),
  }));
  const next = { ...field, clubs, draw };
  const result = backgroundSeason(l, next, today);
  const tables = groups.map((indices, i) => {
    const rows = result.table.filter((row) => indices.includes(ids.indexOf(row.team)));
    if (i !== 3) return rows;
    return rows
      .map((r) =>
        carry(
          r,
          table.find((t) => t.team === r.team)!,
        ),
      )
      .sort(
        (a, b) =>
          b.pts - a.pts || b.w - a.w || b.gf - b.ga - (a.gf - a.ga) || (a.team < b.team ? -1 : 1),
      );
  });
  return {
    field: next,
    tables,
    stats: result.stats,
    played: result.table.reduce((n, r) => n + r.gp, 0) / 2,
  };
}
