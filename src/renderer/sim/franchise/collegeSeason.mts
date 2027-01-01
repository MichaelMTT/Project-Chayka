import { appearance, recordedLine } from "./appearances.mts";
import { backgroundSeason, roundDates } from "./backgroundRounds.mts";
import { hash } from "./affiliate.mts";
import { campus, collegeProspects, collegeSchools, thirdSchools } from "./collegePath.mts";
import { available, between } from "./core.mts";
import { atCup } from "./cup.mts";
import type { League, Player, Position } from "./types.mts";

const divisions = {
  NCAA: { id: "local-d1", games: 32 },
  "NCAA D3": { id: "local-d3", games: 24 },
};
type Division = keyof typeof divisions;
export const collegeDates = (season: number, name: Division = "NCAA") =>
  roundDates(season, name === "NCAA D3" ? 9 : collegeSchools.size, divisions[name].games);
export const collegeFull = (l: League, name: Division = "NCAA") =>
  !l.database || l.database[divisions[name].id] === "full";

// Shuffle schools into nine groups of eleven. Each group has a bye once per
// nine rounds and faces every other group once. Shift opponents within each
// pairing on each pass, so the 24 games are all against different schools.
function thirdDraw(l: League) {
  const order = Array.from({ length: thirdSchools.size }, (_, i) => i);
  if (order.length !== 99) throw Error("Division III schedule requires 99 schools");
  const box = { rng: hash([l.config.seed, l.season, "local-d3"].join("/")) };
  for (let i = order.length - 1; i > 0; i--) {
    const j = between(box, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    dates: collegeDates(l.season, "NCAA D3"),
    pairs(round: number) {
      const pairs: [number, number][] = [];
      const shift = Math.floor(round / 9);
      // The group at the centre rests. Every group is on each side four times per pass.
      for (let i = 1; i <= 4; i++) {
        const home = (round + i) % 9,
          away = (round + 9 - i) % 9;
        for (let j = 0; j < 11; j++)
          pairs.push([order[home * 11 + j], order[away * 11 + ((j + shift) % 11)]]);
      }
      return pairs;
    },
  };
}
export function campusLine(l: League, p: Player) {
  return currentLine(l, p, campus(l, p));
}
function currentLine(l: League, p: Player, home: ReturnType<typeof campus>) {
  if (!home || !collegeFull(l, home.league)) return;
  return recordedLine(p, l.season, home.league, home.team, String(home.school));
}
export function campusSummary(l: League, p: Player) {
  const home = campus(l, p);
  if (!home) return;
  const line = currentLine(l, p, home);
  if (line) return summary(line, p.position, home.league);
}
function summary(
  line: NonNullable<ReturnType<typeof recordedLine>>,
  position: Position,
  league: string,
) {
  const stats =
    position === "G"
      ? line.sa + " shots faced · " + line.ga + " GA"
      : line.g + " G · " + line.a + " A";
  return "Simulated " + league + " · " + line.gp + " GP · " + stats;
}

// Read the club from the dated stint, never from the current school.
export function lastCollegeLine(l: League, p: Player) {
  if (!p.collegePath) return;
  const last = p.appearances
    ?.slice()
    .reverse()
    .find(
      ([year, competition, , , box]) =>
        year <= l.season && (competition === "NCAA" || competition === "NCAA D3") && !!box,
    );
  if (!last) return;
  const [year, league, club] = last;
  if ((league !== "NCAA" && league !== "NCAA D3") || !collegeFull(l, league)) return;
  const line = recordedLine(p, year, league, club, club);
  if (line)
    return (
      year +
      "–" +
      String(year + 1).slice(-2) +
      " · " +
      club +
      " · " +
      summary(line, p.position, league)
    );
}

// Scoring opportunities belong to full sides, not just tracked prospects.
// Anonymous competition for places never creates a person or recruitment right.
export function campusField(l: League, name: Division = "NCAA") {
  const division = divisions[name];
  const away = atCup(l, l.date);
  const clubs = new Map(
    [...(name === "NCAA" ? collegeSchools : thirdSchools)].map(([school, name]) => [
      school,
      { id: String(school), name, players: [] as { id: string; position: Position }[] },
    ]),
  );
  const participants = collegeProspects(l, name).filter(
    ({ player }) => !away.has(player.id) && available(l, player),
  );
  for (const { player, school } of participants)
    clubs.get(school)!.players.push({ id: player.id, position: player.position });
  for (const club of clubs.values()) {
    const goalies = club.players.filter((p) => p.position === "G").length;
    const skaters = club.players.length - goalies;
    for (let i = goalies; i < 3; i++)
      club.players.push({ id: "bench/" + club.id + "/G/" + i, position: "G" });
    for (let i = skaters; i < 20; i++)
      club.players.push({ id: "bench/" + club.id + "/S/" + i, position: i < 7 ? "LD" : "LW" });
  }
  return {
    participants,
    field: {
      id: division.id,
      name,
      simulatedGames: division.games,
      ...(name === "NCAA D3" && { draw: thirdDraw(l) }),
      clubs: [...clubs.values()],
    },
  };
}

// The schedule is modeled. File only the day being advanced. A late load,
// injury, pro signing or international absence never rewrites an earlier game.
export function collegeRecorder() {
  const first = recordDivision("NCAA"),
    third = recordDivision("NCAA D3");
  return (l: League) => {
    first(l);
    third(l);
  };
}
function recordDivision(name: Division) {
  let year: number | undefined;
  let dates = new Set<string>();
  return (l: League) => {
    if (
      !l.realCompetitions ||
      !l.config.nhlRules ||
      l.season < 2027 ||
      !collegeFull(l, name) ||
      l.level
    )
      return;
    if (year !== l.season) {
      year = l.season;
      dates = new Set(collegeDates(year, name));
    }
    if (!dates.has(l.date)) return;
    const { participants, field } = campusField(l, name);
    if (!participants.length) return;
    const { stats } = backgroundSeason(l, field, true);
    for (const { player, team } of participants) {
      const s = stats.get(player.id);
      if (s?.gp)
        appearance(
          player,
          l.season,
          l.date,
          name,
          team,
          player.position === "G" ? [s.g, s.a, s.sa!, s.ga!, s.w!] : [s.g, s.a],
        );
    }
  };
}
