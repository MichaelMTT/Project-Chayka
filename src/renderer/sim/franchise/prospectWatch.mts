import { validAppearances } from "./appearances.mts";
import { collegeSchools, thirdSchools } from "./collegePath.mts";
import { draftYear, eligibilityFor, firstDraft } from "./draftEligibility.mts";
import { rankProspects } from "./prospectRanks.mts";
import { publicProduction, validDate } from "./publicProspects.mts";
import { verifiedName } from "./realLeagues.mts";
import { leagueOfTeam } from "./world.mts";
import { seasonAge } from "./worldProgress.mts";
import type { League, Player } from "./types.mts";

export type ProspectSpotlightSample = Readonly<{
  season: number;
  league: string;
  games: number;
  points: number;
  percentile: number;
  peers: number;
}>;
export type ProspectSpotlight = Readonly<{
  playerId: string;
  draftYear: number;
  asOf: string;
  through: string;
  publicRank: number;
  evidence: readonly [ProspectSpotlightSample, ProspectSpotlightSample];
}>;

const minGames = 24;
const minPeers = 12;

type Line = { league: string; games: number; points: number };
type Comparison = Line & { id: string; season: number; age: number; role: string; rate: number };
function samples(l: League) {
  const schools = new Set(collegeSchools.values());
  const divisionThree = new Set(thirdSchools.values());

  function regular(league: string, team: string) {
    if (/^(IIHF\b|World Juniors\b|International$)/i.test(league)) return false;
    if (league === "NCAA") return schools.has(team) || !!verifiedName(league, team);
    if (league === "NCAA D3") return divisionThree.has(team);
    return leagueOfTeam(team)?.id === league || !!verifiedName(league, team);
  }

  const lines: Comparison[] = [];
  for (const p of Object.values(l.players)) {
    if (
      p.position === "G" ||
      p.estimatedBirth ||
      !validDate(p.birth) ||
      !p.appearances?.length ||
      !validAppearances(p.appearances, l.season, l.date)
    )
      continue;
    const seasons = new Map<number, Map<string, Line>>();
    for (const [season, league, team, days, box] of p.appearances) {
      if (season < l.season - 1 || !box || box.length !== 2 || !regular(league, team)) continue;
      const groups = seasons.get(season) ?? new Map<string, Line>();
      seasons.set(season, groups);
      const line = groups.get(league) ?? { league, games: 0, points: 0 };
      groups.set(league, line);
      line.games += days.length;
      line.points += box[0] + box[1];
    }
    for (const [season, groups] of seasons) {
      const [line, second] = [...groups.values()].sort((a, b) => b.games - a.games);
      // Don't choose an easier context from a split season with equal evidence.
      if (line.games < minGames || line.games === second?.games) continue;
      lines.push({
        ...line,
        id: p.id,
        season,
        age: seasonAge(p, season),
        role: p.position.endsWith("D") ? "D" : "F",
        rate: line.points / line.games,
      });
    }
  }
  return lines;
}

function outstanding(
  lines: readonly Comparison[],
  line: Comparison,
): ProspectSpotlightSample | undefined {
  const peers = lines
    .filter(
      (other) =>
        other.id !== line.id &&
        other.season === line.season &&
        other.league === line.league &&
        other.role === line.role &&
        Math.abs(other.age - line.age) <= 1,
    )
    .map((other) => other.rate)
    .sort((a, b) => a - b);
  if (peers.length < minPeers) return;
  const upper = peers[Math.ceil(peers.length * 0.9) - 1];
  const percentile =
    peers.reduce((sum, rate) => sum + (line.rate > rate ? 1 : Number(line.rate === rate) / 2), 0) /
    peers.length;
  // Clear the top of the local peer group, including a margin over its 90th percentile.
  const floor = line.role === "D" ? 0.35 : 0.5;
  if (upper <= 0 || line.rate < floor || percentile < 0.98 || line.rate <= upper * 1.55) return;
  return {
    season: line.season,
    league: line.league,
    games: line.games,
    points: line.points,
    percentile: Math.round(percentile * 1000) / 10,
    peers: peers.length,
  };
}

function persistent(l: League, p: Player, year: number) {
  return (
    !p.real &&
    !p.worldOrigin &&
    !p.estimatedBirth &&
    p.position !== "G" &&
    p.id.startsWith("cohort-" + year + "-") &&
    firstDraft(p.birth) === year &&
    l.players[p.id] === p
  );
}

/** Select at the annual checkpoint. Every input to the decision is public. */
export function prospectWatch(l: League): ProspectSpotlight | undefined {
  if (l.level || !validDate(l.date)) return;
  const year = draftYear(l);
  const eligible = Object.values(l.players).filter(
    (p) => eligibilityFor(l, p, year) === "eligible",
  );
  if (!eligible.some((p) => persistent(l, p, year))) return;
  const consensus = publicProduction(l, new Set(eligible.map((p) => p.id)));
  if (!consensus?.scores.size) return;
  const board = rankProspects(
    eligible.map((p) => ({
      id: p.id,
      name: p.name,
      position: p.position,
      team: null,
      league: null,
      year,
      eligibility: "eligible",
      publicScore: consensus.scores.get(p.id),
    })),
  );
  const leader = board.find((row) => row.publicRank === 1);
  if (!leader || !persistent(l, l.players[leader.id], year)) return;

  const lines = samples(l);
  const before = lines.find((line) => line.id === leader.id && line.season === l.season - 1);
  const current = lines.find((line) => line.id === leader.id && line.season === l.season);
  if (!before || !current) return;
  const prior = outstanding(lines, before);
  const latest = outstanding(lines, current);
  if (!prior || !latest) return;
  return {
    playerId: leader.id,
    draftYear: year,
    asOf: l.date,
    through: consensus.date,
    publicRank: 1,
    evidence: [prior, latest],
  };
}
