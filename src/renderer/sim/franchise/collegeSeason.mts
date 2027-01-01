import { appearance, recordedLine } from "./appearances.mts";
import { backgroundSeason, roundDates } from "./backgroundRounds.mts";
import { campus, collegeProspects, collegeSchools } from "./collegePath.mts";
import { available } from "./core.mts";
import { atCup } from "./cup.mts";
import type { League, Player, Position } from "./types.mts";

const seasonGames = 32;
const division = "local-d1";
export const collegeDates = (season: number) =>
  roundDates(season, collegeSchools.size, seasonGames);
export const collegeFull = (l: League) => !l.database || l.database[division] === "full";
export function campusLine(l: League, p: Player) {
  const home = campus(l, p);
  if (home?.league !== "NCAA" || !collegeFull(l)) return;
  return recordedLine(p, l.season, home.league, home.team, String(home.school));
}
export function campusSummary(l: League, p: Player) {
  const line = campusLine(l, p);
  if (!line) return;
  return summary(line, p.position);
}
function summary(line: NonNullable<ReturnType<typeof recordedLine>>, position: Position) {
  const stats =
    position === "G"
      ? line.sa + " shots faced · " + line.ga + " GA"
      : line.g + " G · " + line.a + " A";
  return "Simulated NCAA · " + line.gp + " GP · " + stats;
}

// Read the club from the dated stint, never from the current school.
export function lastCollegeLine(l: League, p: Player) {
  if (!p.collegePath || !collegeFull(l)) return;
  const last = p.appearances
    ?.slice()
    .reverse()
    .find(([year, league, , , box]) => year <= l.season && league === "NCAA" && !!box);
  if (!last) return;
  const [year, , club] = last;
  const line = recordedLine(p, year, "NCAA", club, club);
  if (line)
    return (
      year + "–" + String(year + 1).slice(-2) + " · " + club + " · " + summary(line, p.position)
    );
}

// Scoring opportunities belong to full sides, not just tracked prospects.
// Anonymous competition for places never creates a person or recruitment right.
export function campusField(l: League) {
  const away = atCup(l, l.date);
  const clubs = new Map(
    [...collegeSchools].map(([school, name]) => [
      school,
      { id: String(school), name, players: [] as { id: string; position: Position }[] },
    ]),
  );
  const participants = collegeProspects(l).filter(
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
    field: { id: division, name: "NCAA", simulatedGames: seasonGames, clubs: [...clubs.values()] },
  };
}

// The schedule is modeled. File only the day being advanced. A late load,
// injury, pro signing or international absence never rewrites an earlier game.
export function collegeRecorder() {
  let year: number | undefined;
  let dates = new Set<string>();
  return (l: League) => {
    if (!l.realCompetitions || !l.config.nhlRules || l.season < 2027 || !collegeFull(l) || l.level)
      return;
    if (year !== l.season) {
      year = l.season;
      dates = new Set(collegeDates(year));
    }
    if (!dates.has(l.date)) return;
    const { participants, field } = campusField(l);
    if (!participants.length) return;
    const { stats } = backgroundSeason(l, field, true);
    for (const { player, team } of participants) {
      const s = stats.get(player.id);
      if (s?.gp)
        appearance(
          player,
          l.season,
          l.date,
          "NCAA",
          team,
          player.position === "G" ? [s.g, s.a, s.sa!, s.ga!, s.w!] : [s.g, s.a],
        );
    }
  };
}
