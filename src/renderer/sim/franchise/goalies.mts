import { addDays, overall } from "./core.mts";
import { promisesNow } from "./promises.mts";
import type { Club, Game, League } from "./types.mts";

/**
 * Who starts in goal. NHL starters play 50 to 55 games. The best play some 60, and nobody plays
 * every night.
 */
export const workloads = [45, 55, 62] as const;
/** Recent club games a starter's share is measured over */
const WINDOW = 20;
/** Starts in two weeks that cost a goalie nothing */
const EASY = 5;

const played = (l: League, clubId: string, before: string) =>
  l.schedule.filter(
    (g) => g.result?.goalies && g.date < before && [g.home, g.away].includes(clubId),
  );
const starter = (g: Game, clubId: string) => g.result!.goalies![g.home === clubId ? 0 : 1];

/** Goalies who were promised half of the starts this season */
const promised = (l: League, goalies: readonly string[]) =>
  promisesNow(l).filter((p) => p.promise!.kind === "starts" && goalies.includes(p.id));
/**
 * What the assistant asks of the starter in 82 games. The further the backup is behind, the more, but
 * half of the starts go to a goalie who was promised that.
 */
export function usualWorkload(l: League, goalies: readonly string[]): number {
  if (promised(l, goalies).some((p) => p.id === goalies[1])) return 41;
  const [first, second] = goalies.map((id) => overall(l.players[id]));
  return Math.round(Math.min(63, Math.max(44, 46 + 1.6 * (first - second))));
}
export type Start = { id: string; why: string };
/** The goalie for a game, out of the starter and the backup who can play, and the reason */
export function startFor(l: League, club: Club, game: Game, goalies: readonly string[]): Start {
  const [first, second] = goalies;
  if (club.start?.game === game.id && goalies.includes(club.start.id))
    return { id: club.start.id, why: "Your choice for this game" };
  if (club.workload === "own") return { id: first, why: "First goalie in your lines" };
  if (game.series) return { id: first, why: "The starter plays in the playoffs" };
  const games = played(l, club.id, game.date).filter((g) => !g.series);
  const last = games.at(-1);
  const vow = club.workload || club.id !== l.user ? undefined : promised(l, [second])[0]?.promise;
  if (vow && last?.date !== addDays(game.date, -1)) {
    // The promise is judged over ten games, and over five once the goalie has complained.
    const of = vow.warned ? 5 : 10,
      share = vow.warned ? 0.6 : 0.5;
    const lately = vow.log.slice(1 - of);
    const had = lately.filter(Boolean).length;
    return had < share * (lately.length + 1)
      ? { id: second, why: "You promised the backup half of the starts" }
      : { id: first, why: "You promised the backup half of the starts" };
  }
  if (last && starter(last, club.id) !== first) return { id: first, why: "The backup played last" };
  if (last?.date === addDays(game.date, -1))
    return { id: second, why: "The starter played yesterday" };
  const load = club.workload ?? usualWorkload(l, goalies);
  const recent = games.slice(-WINDOW);
  const starts = recent.filter((g) => starter(g, club.id) === first).length;
  // Half a game of room, so rounding does not take starts away.
  return starts + 1 > (load / 82) * (recent.length + 1) + 0.5
    ? { id: second, why: `Rest for the starter, on course for ${load} games` }
    : { id: first, why: `The starter, on course for ${load} games` };
}
/** What a goalie's last two weeks cost, on top of a game yesterday. 0 to 8. */
export function strain(l: League, clubId: string, id: string, date: string) {
  const from = addDays(date, -14);
  const starts = played(l, clubId, date).filter(
    (g) => g.date >= from && starter(g, clubId) === id,
  ).length;
  return Math.min(8, Math.max(0, starts - EASY) * 2);
}
