import { backgroundSeason } from "./backgroundRounds.mts";
import type { BackgroundLeague } from "./backgroundIndex.mts";
import { validCzechHomeClubs } from "./czechDraw.mts";
import { czechELJ } from "./czechELJ.mts";
import type { League } from "./types.mts";

/** Freeze the completed first-phase top eight as a proxy for next year's home allocation. */
export function recordHome(l: League, field: BackgroundLeague) {
  const target = String(l.season + 1);
  if (
    l.level ||
    !l.realCompetitions ||
    field.name !== czechELJ ||
    l.date !== target + "-02-20" ||
    (l.database && !Object.hasOwn(l.database, field.id))
  )
    return;

  const prior = l.eljHome;
  if (prior && Object.hasOwn(prior, target) && validCzechHomeClubs(prior[target])) return;

  const bare = { ...field, clubs: field.clubs.map((club) => ({ ...club, players: [] })) };
  const { games, table } = backgroundSeason(l, bare);
  if (games !== 45 || table.length !== 16 || table.some((row) => row.gp !== games)) return;

  const names = new Map(field.clubs.map((club) => [club.id, club.name]));
  const next = table.slice(0, 8).map((row) => names.get(row.team));
  if (validCzechHomeClubs(next)) l.eljHome = { ...prior, [target]: next };
}
