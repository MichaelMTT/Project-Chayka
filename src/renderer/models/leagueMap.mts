import type { League } from "../types";
import { clubNamed, divisionNames } from "./nhlClubs.mts";

export const LEAGUES = ["NHL", "AHL", "OHL", "QMJHL", "WHL"] as const;
export type LeagueName = (typeof LEAGUES)[number];
/** Junior clubs hold fixed team numbers in NHL 27. */
const junior = (team: number): LeagueName | null =>
  team >= 66 && team <= 85 ? "OHL" : team >= 86 && team <= 103 ? "QMJHL" : team >= 104 && team <= 126 ? "WHL" : null;

const known = new WeakMap<League, Map<number, LeagueName>>();
/** The league each club plays in: the NHL from the standings, the AHL from its stat lines. */
export function clubLeagues(d: League) {
  let map = known.get(d);
  if (map) return map;
  map = new Map();
  for (const p of d.players) for (const s of p.stats) if (s.league === 1) map.set(s.team, "AHL");
  if (d.overview.affiliate !== null) map.set(d.overview.affiliate, "AHL");
  for (const id of Object.keys(d.teams)) {
    const league = junior(+id);
    if (league) map.set(+id, league);
  }
  for (const row of d.overview.season.records) map.set(row.team, "NHL");
  if (d.controlledTeam !== null) map.set(d.controlledTeam, "NHL");
  known.set(d, map);
  return map;
}

export function clubsIn(d: League, league: string) {
  return [...clubLeagues(d)].filter(([id, name]) => name === league && d.teams[id])
    .map(([id]) => id).sort((a, b) => d.teams[a].localeCompare(d.teams[b]));
}

/** NHL clubs by division. Other leagues come back as one group. */
export function clubGroups(d: League, league: string) {
  const clubs = clubsIn(d, league);
  if (league !== "NHL") return clubs.length ? [{ name: "", clubs }] : [];
  const groups = [...divisionNames, ""].map((name, i) => ({
    name, clubs: clubs.filter((id) => (clubNamed(d.teams[id])?.division ?? divisionNames.length) === i),
  }));
  return groups.filter((g) => g.clubs.length);
}
