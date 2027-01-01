import { destination } from "./draftEligibility.mts";
import type { League, Player, WorldLine } from "./types.mts";
import { leagueOf, leagueOfTeam, teamOf } from "./world.mts";

export type Numbers = {
  league: string;
  /** The league's name without its last words, for a table */
  short: string;
  team: string;
  /** The same season line as on the League page, or null before the first game */
  now: WorldLine | null;
  /** The season before, in one of these leagues */
  before: WorldLine | null;
  /** The world juniors of this season */
  juniors: WorldLine | null;
};
/** What a prospect has done on the ice. It comes from results only, never from ratings. */
export function numbersOf(l: League, p: Player): Numbers {
  const home = destination(l, p);
  const name = home?.league ?? (l.realCompetitions ? "" : leagueOf(p).name),
    line = l.world?.stats[p.id],
    season = l.world?.season ?? l.season;
  const filed = [...(p.world ?? [])].reverse();
  return {
    league: name,
    short: name.replace(/ (Junior League|Association)$/, ""),
    team: home?.team ?? (l.realCompetitions ? "" : teamOf(p)),
    now: line?.gp ? line : null,
    before: filed.find((x) => x.season < season && leagueOfTeam(x.team)) ?? null,
    juniors: filed.find((x) => x.season === season && !leagueOfTeam(x.team)) ?? null,
  };
}
export const pointsOf = (s: WorldLine) => s.g + s.a;
export const savesOf = (s: WorldLine) => (s.sa ? 1 - (s.ga ?? 0) / s.sa : null);
