import { ageOn, group } from "./core.mts";
import type { League, Player, WorldLine } from "./types.mts";
import { leagueOfTeam, worldLines } from "./world.mts";

export const seasonAge = (p: Pick<Player, "birth">, season: number) =>
  ageOn(p.birth, season + "-10-01");

const count = (value: number | undefined): value is number =>
  value !== undefined && Number.isSafeInteger(value) && value >= 0;

export function observedRate(s: WorldLine, goalie: boolean) {
  if (!count(s.gp) || !s.gp) return null;
  if (!goalie) return count(s.g) && count(s.a) ? (s.g + s.a) / s.gp : null;
  return count(s.sa) && s.sa > 0 && count(s.ga) && s.ga <= s.sa ? (s.sa - s.ga) / s.sa : null;
}

const minPeers = 3;
const minShots = 150;

// Compare adjacent seasons only. The saved sample excludes players without retained lines.
// Historical positions are unavailable, so use current groups for both seasons.
export function worldProgress(l: League, p: Player) {
  if (p.estimatedBirth)
    return { reason: "A confirmed birth date is needed to compare ages." } as const;
  // The world book may still hold the prior season at camp. The league season is the upper bound.
  const lines = worldLines(l, p).filter(
    (s) => Number.isSafeInteger(s.season) && s.season <= l.season,
  );
  const [latest, earlier] = lines;
  if (!earlier || earlier.season + 1 !== latest.season)
    return { reason: "Two consecutive seasons needed." } as const;
  const league = leagueOfTeam(latest.team);
  if (!league || leagueOfTeam(earlier.team) !== league)
    return { reason: "No comparison across different or unknown leagues." } as const;
  const goalie = p.position === "G";
  const minGames = Math.ceil(league.games / 4);
  const qualifies = (s: WorldLine) =>
    s.gp >= minGames && (!goalie || (s.sa ?? 0) >= minShots) && observedRate(s, goalie) != null;
  if (!qualifies(latest) || !qualifies(earlier))
    return {
      reason:
        "Each season needs " +
        minGames +
        " GP" +
        (goalie ? " and " + minShots + " shots with goals against recorded" : "") +
        ".",
    } as const;

  const position = group(p.position);
  const players = Object.values(l.players).filter(
    (q) => q.id !== p.id && !q.estimatedBirth && group(q.position) === position,
  );
  function compare(line: WorldLine) {
    const age = seasonAge(p, line.season);
    let count = 0,
      total = 0,
      exposure = 0;
    for (const q of players) {
      if (seasonAge(q, line.season) !== age) continue;
      const s = worldLines(l, q).find((r) => r.season === line.season);
      if (!s || !qualifies(s) || leagueOfTeam(s.team) !== league) continue;
      count++;
      total += goalie ? s.sa! - s.ga! : s.g + s.a;
      exposure += goalie ? s.sa! : s.gp;
    }
    const rate = observedRate(line, goalie)!;
    return { rate, count, gap: count >= minPeers ? rate - total / exposure : null };
  }
  return {
    before: compare(earlier),
    after: compare(latest),
    position,
    minPeers,
    minGames,
    minShots,
  };
}
