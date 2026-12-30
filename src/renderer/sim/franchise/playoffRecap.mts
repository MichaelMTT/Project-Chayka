import { points } from "./records.mts";
import type { League, Season } from "./types.mts";

type SavedSeries = NonNullable<Season["series"]>[number];

/** Describe the rule saved with the award, including older rules with fewer tiebreakers. */
export function playoffMvpRule(name2?: string) {
  const rule = name2?.trim();
  if (rule === "playoff points for the champions, then goals, then player ID")
    return "Most playoff points by a skater on the winning team, then goals, then player ID.";
  if (rule === "playoff points for the champions")
    return "Playoff points among players on the winning team.";
  return rule || "Selection criteria unavailable";
}

/** Only the current season keeps its schedule. A series tally alone cannot tell us a game score. */
export function clincher(l: League, h: Season, s: SavedSeries) {
  if (h.year !== l.season || s.wins[0] === s.wins[1]) return;
  const winner = s.clubs[s.wins[0] > s.wins[1] ? 0 : 1];
  const series = l.series.find(
    (x) =>
      x.round === s.round &&
      x.winner === winner &&
      x.clubs.every((id, i) => id === s.clubs[i] && x.wins[i] === s.wins[i]),
  );
  if (!series) return;
  const n = s.wins[0] + s.wins[1];
  const game = l.schedule.find((g) => g.series === series.id && g.id === series.id + "-g" + n);
  if (
    !game?.result ||
    game.date > l.date ||
    game.home === game.away ||
    !s.clubs.includes(game.home) ||
    !s.clubs.includes(game.away)
  )
    return;
  const { score, finish } = game.result;
  const side = game.home === winner ? 0 : 1;
  if (score[side] <= score[1 - side] || finish === "TIE") return;
  return { n, winner, goals: score[side], against: score[1 - side], finish };
}

/** Missing or partial brackets are not proof the club missed the playoffs. */
export function clubSeries(l: League, h: Season) {
  const mine = h.series?.filter((s) => s.clubs.includes(l.user));
  if (mine?.length) return mine;
  const entrants = new Set(h.series?.filter((s) => s.round === 1).flatMap((s) => s.clubs));
  if (h.champion === l.user || h.runnerUp === l.user || entrants.size !== l.config.playoffClubs)
    return;
  return [];
}

/** PlayerList uses clubId for the crest and label. Keep these on the recorded playoff club. */
export function playoffScorers(l: League, h: Season, clubId?: string) {
  if (h.year !== l.season) return [];
  return Object.entries(l.playoffStats)
    .filter(([id, s]) => {
      const p = l.players[id];
      return (
        p &&
        p.position !== "G" &&
        s.gp > 0 &&
        s.season === h.year &&
        (!clubId || s.clubId === clubId)
      );
    })
    .sort(([a, x], [b, y]) => points(y) - points(x) || y.g - x.g || (a < b ? -1 : 1))
    .slice(0, 8)
    .map(([id, s]) => ({
      ...l.players[id],
      clubId: l.clubs.find((c) => c.id === s.clubId)?.id ?? null,
    }));
}
