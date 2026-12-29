import { clubOf, daysBetween } from "./core.mts";
import { seasonDates } from "./create.mts";
import { combinations } from "./postseason.mts";
import { standings } from "./records.mts";
import { onClock, turns, type Turn } from "./scouting.mts";
import { evenly } from "./scoutViews.mts";
import { homeIce } from "./season.mts";
import type { Game, League, Player, Series } from "./types.mts";

/*
 * What the season is about right now, for Home. Everything here is read from the career.
 * Nothing is drawn again and nothing is saved.
 */
export type Stage = "Camp" | "Season" | "Deadline" | "Playoffs" | "Draft" | "Free agency";
/** Days before the trade deadline that Home is about it */
const DEADLINE = 14;
export function stageNow(l: League): Stage {
  if (l.phase === "Training camp") return "Camp";
  if (l.phase !== "Regular season") return l.phase;
  const left = daysBetween(l.date, seasonDates(l.season).deadline);
  return l.config.tradeDeadline && left >= 0 && left <= DEADLINE ? "Deadline" : "Season";
}
export type Milestone = {
  name: string;
  date: string;
  page: string;
  tab?: string;
  state: "done" | "now" | "next" | "later";
};
/** The events between the last game of one season and the first of the next */
export function summer(l: League): Milestone[] {
  const d = seasonDates(l.season),
    at = ["Playoffs", "Draft", "Free agency"].indexOf(l.phase);
  const list = [
    { name: "Playoffs", date: d.playoffs, page: "League", tab: "Playoffs" },
    { name: "Draft", date: d.draft, page: "Draft" },
    { name: "Free agency", date: d.market, page: "Transactions", tab: "Free agents" },
    { name: "Training camp", date: d.camp, page: "Roster", tab: "Players" },
    { name: "Opening night", date: seasonDates(l.season + 1).open, page: "Calendar" },
  ];
  return list.map((m, i) => ({
    ...m,
    state: i < at ? "done" : i === at ? "now" : i === at + 1 ? "next" : "later",
  }));
}

// Playoff series
export const needed = (l: League) => Math.floor(l.config.bestOf / 2) + 1;
/** The club's newest series */
export const seriesOf = (l: League, clubId: string) =>
  l.series.filter((s) => s.clubs.includes(clubId)).at(-1);
/** Still playing, or waiting for the next opponent */
export function alive(l: League, clubId: string) {
  const s = seriesOf(l, clubId);
  return l.phase === "Playoffs" && !!s && (!s.winner || s.winner === clubId);
}
/** "Boston lead 2–1", with whatever name the page has room for */
export function seriesText(s: Series, name: (id: string) => string) {
  const [a, b] = s.wins,
    high = Math.max(a, b),
    low = Math.min(a, b);
  if (s.winner) return `${name(s.winner)} win ${high}–${low}`;
  if (a === b) return a ? `Tied ${a}–${b}` : "Not started";
  return `${name(s.clubs[a > b ? 0 : 1])} lead ${high}–${low}`;
}
export type SeriesGame = {
  number: number;
  home: string;
  away: string;
  /** Left out while the day is not set */
  game?: Game;
  /** Only played when nobody has won by then */
  maybe: boolean;
};
export type Scorer = { id: string; clubId: string; g: number; a: number };
export function seriesView(l: League, s: Series) {
  const known = l.schedule
    .filter((g) => g.series === s.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const played = s.wins[0] + s.wins[1],
    sure = played + needed(l) - Math.max(...s.wins);
  const games: SeriesGame[] = known.map((game, i) => ({
    number: i + 1,
    home: game.home,
    away: game.away,
    game,
    maybe: false,
  }));
  if (!s.winner)
    for (let i = known.length; i < l.config.bestOf; i++) {
      const at = homeIce[l.config.bestOf][i];
      games.push({ number: i + 1, home: s.clubs[at], away: s.clubs[1 - at], maybe: i + 1 > sure });
    }
  const goals: [number, number] = [0, 0],
    shots: [number, number] = [0, 0],
    book = new Map<string, Scorer>();
  const line = (id: string, clubId: string) => {
    if (!book.has(id)) book.set(id, { id, clubId, g: 0, a: 0 });
    return book.get(id)!;
  };
  let extra = 0;
  for (const g of known) {
    if (!g.result) continue;
    const flip = g.home === s.clubs[0] ? 0 : 1;
    for (const i of [0, 1]) {
      goals[i] += g.result.score[i ^ flip];
      shots[i] += g.result.shots[i ^ flip];
    }
    if (g.result.finish !== "REG") extra++;
    for (const x of g.result.goals) {
      line(x.player, x.clubId).g++;
      for (const a of x.assists) line(a, x.clubId).a++;
    }
  }
  const scorers = [...book.values()].sort(
    (a, b) => b.g + b.a - a.g - a.a || b.g - a.g || evenly(a.id, b.id),
  );
  return { games, goals, shots, overtime: extra, scorers, next: known.find((g) => !g.result) };
}

// Draft lottery
export type Chance = {
  clubId: string;
  /** Place in the order before the draw, from 1 */
  before: number;
  /** Share of the combinations in the first draw. Zero for a club that may not win again. */
  share: number;
};
/** The clubs in the lottery, worst record first */
export function lotteryField(l: League): Chance[] {
  const inside = new Set(l.series.flatMap((s) => s.clubs));
  const out = standings(l)
    .map((r) => r.clubId)
    .reverse()
    .filter((id) => !inside.has(id));
  // Wins of this year come from the draw itself, so they did not count in it.
  const won = (id: string) =>
    (l.lotteryWins ?? []).filter((w) => w.id === id && w.year < l.season && w.year > l.season - 5)
      .length;
  const weight = (id: string, i: number) =>
    !l.config.nhlRules ? 0.8 ** i : won(id) < 2 ? (combinations[i] ?? 5) : 0;
  const weights = out.map(weight),
    total = weights.reduce((a, b) => a + b, 0) || 1;
  return out.map((clubId, i) => ({ clubId, before: i + 1, share: weights[i] / total }));
}
export type LotteryPick = Chance & {
  place: number;
  /** Who owns the first-round pick now */
  owner: string;
};
/** The result of this year's draw, first pick first. Null while it has not been held. */
export function lotteryResult(l: League): LotteryPick[] | null {
  if (!l.draft) return null;
  const field = lotteryField(l),
    first = turns(l);
  if (field.length < 2) return null;
  const list = l.draft.order.slice(0, field.length).map((id, i) => ({
    ...field.find((c) => c.clubId === id)!,
    place: i + 1,
    owner: first[i].clubId,
  }));
  return list.every((x) => x.clubId) ? list : null;
}
/** How far a club moved in the draw */
export const movedText = (x: LotteryPick) => {
  const by = x.before - x.place;
  return by > 0 ? `Up ${by}` : by < 0 ? `Down ${-by}` : "Same place";
};
// Draft board
export type BoardPick = Turn & { state: "made" | "now" | "later"; player?: Player };
/** Every pick of a round, with who was taken */
export function roundBoard(l: League, round: number): BoardPick[] {
  const made = l.draft?.made ?? [];
  return turns(l)
    .filter((t) => t.round === round)
    .map((t) => ({
      ...t,
      state: t.overall <= made.length ? "made" : t.overall === made.length + 1 ? "now" : "later",
      player: l.players[made[t.overall - 1]?.playerId],
    }));
}
/** The user's next pick after the one on the clock, and how many picks other clubs make first */
export function nextTurn(l: League) {
  const clock = onClock(l);
  const turn = clock && turns(l).find((t) => t.overall > clock.overall && t.clubId === l.user);
  return turn && { turn, wait: turn.overall - clock.overall };
}
/** The club's own picks in the draft of this summer */
export const picksNow = (l: League, clubId: string) =>
  l.picks.filter((k) => k.year === l.season + 1 && k.owner === clubId);
export const daysText = (l: League, date: string) => {
  const n = daysBetween(l.date, date);
  return n <= 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`;
};
export const nameOf = (l: League) => (id: string) => clubOf(l, id).short;

/** Last completed user series. The saved schedule also works without a replay archive. */
export function seriesOutcome(l: League) {
  const s = l.series.filter((s) => s.winner && s.clubs.includes(l.user)).at(-1);
  if (!s) return;
  const game = l.schedule.filter((g) => g.series === s.id && g.result).at(-1);
  if (!game?.result) return;
  const us = s.clubs.indexOf(l.user);
  const won = s.winner === l.user;
  const final = s.round === Math.log2(l.config.playoffClubs);
  const next = l.series.find((t) => t.round === s.round + 1 && t.clubs.includes(l.user));
  return {
    game,
    round: s.round,
    opponent: s.clubs[1 - us],
    tally: [s.wins[us], s.wins[1 - us]],
    score: game.home === l.user ? game.result.score : [...game.result.score].reverse(),
    eliminated: !won && !final,
    title: final ? (won ? "Champions" : "Lost the final") : won ? "Advanced" : "Eliminated",
    pending: won && !final && !next,
    next: next?.clubs.find((c) => c !== l.user),
  };
}
export function newSeriesOutcome(before: League, after: League) {
  const result = seriesOutcome(after);
  return result && !before.schedule.some((g) => g.id === result.game.id && g.result)
    ? result
    : undefined;
}
