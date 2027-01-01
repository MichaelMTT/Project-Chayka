import { addDays, daysBetween } from "./core.mts";
import { finnishClubs } from "./finnishU20.mts";

type Club = Readonly<{ id: string; name: string }>;
type Pair = [home: number, away: number];

function doubleRoundRobin(indices: number[]): Pair[][] {
  const ring = [...indices];
  const firstLeg = Array.from({ length: ring.length - 1 }, (_, round) => {
    const pairs = Array.from({ length: ring.length / 2 }, (_, i): Pair => {
      const a = ring[i];
      const b = ring[ring.length - 1 - i];
      return (round + i) % 2 ? [b, a] : [a, b];
    });
    ring.splice(1, 0, ring.pop()!);
    return pairs;
  });
  return [...firstLeg, ...firstLeg.map((round) => round.map(([a, b]): Pair => [b, a]))];
}

// The association retained the 34 league-wide and 10 group games for 2026–27.
// Group assignments and match dates here are simulated.
// https://www.finhockey.fi/ajankohtaista/sarjatoiminta/2026/03/12/u16-ja-u20-ikaluokan-sarjajarjestelmat-paatetty
// https://www.finhockey.fi/ajankohtaista/sarjatoiminta/2025/05/16/lohkojakoja-ja-pelaamistapoja-u16-u20-sarjoihin-paatetty
export function finnishDraw(season: number, clubs: readonly Club[]) {
  if (!Number.isSafeInteger(season) || season < 2026 || season >= 9999 || clubs.length !== 18)
    return;
  if (
    !clubs.every((club) => club.id && finnishClubs.includes(club.name)) ||
    new Set(clubs.map((club) => club.id)).size !== 18 ||
    new Set(clubs.map((club) => club.name)).size !== 18
  )
    return;

  // Fixture consumers index into the same ID-sorted field.
  const sorted = [...clubs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const indexByName = new Map(sorted.map((club, i) => [club.name, i]));
  const regionalOrder = finnishClubs.map((name) => indexByName.get(name)!);
  const groups = [0, 6, 12].map((start) => doubleRoundRobin(regionalOrder.slice(start, start + 6)));
  const leagueRounds = doubleRoundRobin(sorted.map((_, i) => i));
  const groupRounds = groups[0].map((_, round) => groups.flatMap((group) => group[round]));
  const rounds = leagueRounds.length + groupRounds.length;
  let leagueRound = 0;
  let groupRound = 0;

  // Space the group games across the regular season.
  const pairs = Array.from({ length: rounds }, (_, round) => {
    const groupsDue = Math.floor(((round + 1) * groupRounds.length) / rounds);
    if (groupRound < groupsDue) return groupRounds[groupRound++];
    return leagueRounds[leagueRound++];
  });
  const start = season + "-09-04";
  const span = daysBetween(start, season + 1 + "-03-06");
  return {
    dates: Array.from({ length: rounds }, (_, round) =>
      addDays(start, Math.floor((span * round) / (rounds - 1))),
    ),
    pairs(round: number): Pair[] {
      if (!Number.isInteger(round) || round < 0 || round >= rounds) return [];
      return pairs[round];
    },
  };
}
