import type { MatchReport, Side } from "../engine/contract.mts";
import { streak } from "./alerts.mts";
import { decisionGoal } from "./decisionGoal.mts";
import { needed } from "./events.mts";
import { recordNow } from "./preview.mts";
import { recordText } from "./records.mts";
import { roundName } from "./season.mts";
import { theClub } from "./stakes.mts";
import { trophyOf, wonTitle, type Trophy } from "./trophies.mts";
import type { Game, League } from "./types.mts";

/*
 * What a game that just ended means, before it is recorded. Everything is read from the career and
 * the report, so nothing is saved.
 */
export type Horn = {
  tone: "win" | "loss" | "even";
  title: string;
  text: string;
  trophy?: Trophy;
};
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);
const extra: Partial<Record<MatchReport["finish"], string>> = {
  OT: " in overtime",
  SO: " in the shootout",
};

export function hornOf(l: League, g: Game, r: Pick<MatchReport, "score" | "finish">): Horn {
  const [home, away] = r.score;
  if (home === away) return { tone: "even", title: "It ends in a tie", text: standing(l, g, r) };
  const winner = home > away ? g.home : g.away,
    mine = [g.home, g.away].includes(l.user),
    won = winner === l.user;
  const tone = !mine ? "even" : won ? "win" : "loss",
    how = extra[r.finish] ?? "";
  const title = mine
    ? `You ${won ? "win" : "lose"}${how}`
    : `${upper(theClub(l, winner))} win${how}`;
  const s = l.series.find((x) => x.id === g.series);
  if (!s) return { tone, title, text: mine ? standing(l, g, r) : "" };
  const wins = s.wins.map((n, i) => n + +(s.clubs[i] === winner)),
    at = s.clubs.indexOf(winner),
    [high, low] = [wins[at], wins[1 - at]],
    loser = theClub(l, s.clubs[1 - at]),
    who = theClub(l, winner);
  if (high >= needed(l)) {
    const trophy = trophyOf(l, s, winner),
      last = s.round === Math.round(Math.log2(l.config.playoffClubs));
    const next = roundName(l, s.round + 1).toLowerCase();
    return {
      tone,
      title: !mine
        ? trophy
          ? `${upper(who)} are ${trophy.name}`
          : `${upper(who)} beat ${loser}`
        : won
          ? wonTitle(l, s, loser)
          : "Your season is over",
      text: won
        ? `You beat ${loser} ${high}–${low}.` +
          (last ? "" : ` On to ${next.startsWith("round") ? next : `the ${next}`}.`)
        : `${upper(who)} win the series ${high}–${low}.`,
      ...(trophy && (won || !mine) && { trophy }),
    };
  }
  if (!mine)
    return {
      tone,
      title,
      text:
        high === low
          ? `The series is tied ${high}–${low}.`
          : `${upper(high > low ? who : loser)} lead the series ${Math.max(high, low)}–${Math.min(high, low)}.`,
    };
  const [us, them] = won ? [high, low] : [low, high];
  return {
    tone,
    title,
    text:
      us === them
        ? `The series is tied ${us}–${them}.`
        : `You ${us > them ? "lead" : "trail"} the series ${us}–${them}.`,
  };
}
/** The club's record with this game in it */
function standing(l: League, g: Game, r: Pick<MatchReport, "score" | "finish">) {
  if (![g.home, g.away].includes(l.user) || g.series) return "";
  const after = {
    ...l,
    schedule: l.schedule.map((x) =>
      x.id === g.id
        ? { ...x, result: { score: r.score, finish: r.finish } as NonNullable<Game["result"]> }
        : x,
    ),
  };
  const row = recordNow(after, l.user, false),
    run = streak(after);
  return (
    `You are ${recordText(row)}, with ${row.pts} ${row.pts === 1 ? "point" : "points"}.` +
    (Math.abs(run) >= 3 ? ` ${Math.abs(run)} ${run > 0 ? "wins" : "losses"} in a row.` : "")
  );
}
/**
 * How the game was won, in a sentence from the user's side of it, or "" for an ordinary night. `names`
 * are the clubs as they read in a sentence, home first.
 */
export function storyOf(
  r: Pick<MatchReport, "score" | "finish" | "events">,
  names: [string, string],
  user: Side | null,
): string {
  const [home, away] = r.score;
  if (home === away) return "";
  const winner: Side = home > away ? "home" : "away",
    who = names[winner === "home" ? 0 : 1],
    mine = user === winner;
  let up = 0,
    down = 0,
    worst = [0, 0];
  for (const e of r.events) {
    if (e.type !== "goal") continue;
    if (e.side === winner) up++;
    else down++;
    if (down - up > worst[1] - worst[0]) worst = [up, down];
  }
  const [low, high] = worst;
  if (high - low >= 2)
    return user && !mine
      ? `You had a ${high}–${low} lead.`
      : `${mine ? "You" : upper(who)} came back from ${high}–${low} down.`;
  if (Math.min(home, away) === 0 && r.finish !== "SO")
    return user && !mine ? "You were shut out." : `${mine ? "You" : upper(who)} allowed nothing.`;
  if (high === low && Math.abs(home - away) >= 3)
    return user && !mine ? "You never led." : `${mine ? "You" : upper(who)} never trailed.`;
  return "";
}
/** The goal that decided the game, and the score it made. A shootout has no such score. */
export function winnerOf(r: MatchReport) {
  const won = decisionGoal(r);
  if (!won) return null;
  if (won.shootout) return { event: won.event, score: null };
  const score: [number, number] = [0, 0];
  for (const e of r.events.filter((e) => e.type === "goal").slice(0, won.index + 1))
    score[e.side === "home" ? 0 : 1]++;
  return { event: won.event, score };
}
