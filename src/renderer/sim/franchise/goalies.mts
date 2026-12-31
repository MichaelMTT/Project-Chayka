import { addDays, available, clubOf, overall } from "./core.mts";
import { calendarGames, isExhibition } from "./preseason.mts";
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
  calendarGames(l).filter(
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
/** A narrowly delegated alternative to using the listed starter every night.
 * The permission follows the role. Replacing it with any other workload revokes it. */
export function chooseWorkload(l: League, value: string) {
  const club = clubOf(l, l.user);
  if (l.level && value === "rest")
    throw Error("Goalie coach rest is available for the NHL team only.");
  const load = workloads.find((n) => String(n) === value);
  if (!load && !["auto", "own", "rest"].includes(value)) throw Error("Choose a goalie workload.");
  if (value === "rest") club.goalieRest = true;
  else delete club.goalieRest;
  if (value === "auto") delete club.workload;
  else club.workload = load ?? "own";
}

function coachForRest(l: League, club: Club) {
  if (l.level || club.id !== l.user || club.workload !== "own" || club.goalieRest !== true) return;
  return l.staff.find((s) => s.role === "Goalie coach" && s.clubId === club.id && s.years > 0);
}

/** Project the healthy tandem over the actual regular schedule. No prediction of injuries or overrides. */
export function starterShare(l: League, club: Club, goalies: readonly string[]) {
  if (club.workload !== "own") return (club.workload ?? usualWorkload(l, goalies)) / 82;
  if (!coachForRest(l, club)) return 1;
  const dates = l.schedule
    .filter((g) => !g.series && (g.home === club.id || g.away === club.id))
    .map((g) => g.date)
    .sort();
  let last = "",
    starts = 0;
  for (const d of dates) {
    if (last === addDays(d, -1)) continue;
    starts++;
    last = d;
  }
  return dates.length ? starts / dates.length : 1;
}

function restChoice(l: League, club: Club, game: Game, goalies: readonly string[]): Start {
  const [first, second] = goalies;
  const coach = coachForRest(l, club);
  const listed = { id: first, why: "First goalie in your lines" };
  if (!coach)
    return club.goalieRest === true && !l.level && club.id === l.user
      ? { id: first, why: "No goalie coach on staff. Using the listed starter" }
      : listed;
  if (game.series)
    return { id: first, why: "The goalie coach rests starters only in the regular season" };
  // The repaired sheet may promote a backup. Do not put a call-up in over that cover.
  if (club.lines && club.lines.goalies.some((id, i) => goalies[i] !== id))
    return { id: first, why: "Using injury or roster cover before the rest plan" };
  const yesterday = addDays(game.date, -1);
  const previous = calendarGames(l).find(
    (g) =>
      !g.series && g.date === yesterday && [g.home, g.away].includes(club.id) && g.result?.goalies,
  );
  if (!previous || starter(previous, club.id) !== first)
    return { id: first, why: "Goalie coach rests only the goalie of record from yesterday" };
  const p = l.players[second];
  if (
    !p ||
    first === second ||
    p.clubId !== club.id ||
    p.position !== "G" ||
    p.status !== "club" ||
    !available(l, p)
  )
    return { id: first, why: "The backup is unavailable" };
  return {
    id: second,
    why: `Goalie coach ${coach.name} rests ${l.players[first].name}, yesterday's goalie of record`,
  };
}

/** The goalie for a game, out of the starter and the backup who can play, and the reason */
export function startFor(l: League, club: Club, game: Game, goalies: readonly string[]): Start {
  const [first, second] = goalies;
  if (club.start?.game === game.id && goalies.includes(club.start.id))
    return { id: club.start.id, why: "Your choice for this game" };
  if (club.workload === "own") return restChoice(l, club, game, goalies);
  if (game.series) return { id: first, why: "The starter plays in the playoffs" };
  const games = played(l, club.id, game.date).filter(
    (g) => !g.series && isExhibition(g) === isExhibition(game),
  );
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
