import { clubOf, available, roster, shortDate } from "./core.mts";
import { streak } from "./alerts.mts";
import { needed } from "./events.mts";
import { meetings } from "./preview.mts";
import { conferenceOf, points } from "./records.mts";
import { nextUserGame } from "./season.mts";
import type { Subject } from "./subjects.mts";
import type { Game, League } from "./types.mts";

/*
 * What the next game can change, the biggest thing first. Everything is read from the career, so
 * nothing is saved. A line that says "win and" is true whatever the other clubs do, unless it says so.
 */
export type Stake = { id: string; text: string; playerId?: string; about?: Subject };
const MOST = 3;
const table: Subject = { kind: "page", page: "League", tab: "Standings" };
export const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));

export function stakesOf(l: League): Stake[] {
  const g = nextUserGame(l);
  if (!g) return [];
  const foe = g.home === l.user ? g.away : g.home;
  return (g.series ? inSeries(l, g, foe) : inSeason(l, g, foe)).slice(0, MOST);
}
/** "the Islanders", or the city of a club without a nickname */
export const theClub = (l: League, id: string) => {
  const { nickname, city } = clubOf(l, id);
  return nickname ? `the ${nickname}` : city;
};
function inSeries(l: League, g: Game, foe: string): Stake[] {
  const s = l.series.find((x) => x.id === g.series);
  if (!s) return [];
  const at = s.clubs.indexOf(l.user),
    us = s.wins[at],
    them = s.wins[1 - at],
    goal = needed(l),
    last = s.round >= Math.round(Math.log2(l.config.playoffClubs));
  const out: Stake[] = [];
  const add = (id: string, text: string) =>
    out.push({ id, text, about: { kind: "page", page: "League", tab: "Playoffs" } });
  if (us === goal - 1) add("win", last ? "Win and you are champions." : "Win and you go through.");
  if (them === goal - 1) add("lose", "Lose and your season is over.");
  if (!out.length)
    add(
      "series",
      us + them === 0
        ? `Game 1. First to ${goal} wins.`
        : us === them
          ? `Tied ${us}–${them}. The winner takes the lead.`
          : us > them
            ? `You lead ${us}–${them}. ${goal - us} more to go through.`
            : `You trail ${us}–${them}. ${goal - them} more losses end it.`,
    );
  return [...out, ...before(l, g, foe)];
}
function inSeason(l: League, g: Game, foe: string): Stake[] {
  const out: Stake[] = [],
    name = (id: string) => theClub(l, id);
  const conference = conferenceOf(l, clubOf(l, l.user).conference),
    at = conference.findIndex((r) => r.clubId === l.user),
    me = conference[at];
  // Places mean little in the first weeks.
  if (me.gp >= l.config.games / 10) {
    const cut = l.config.playoffClubs / 2;
    /** Points another club can still get up to and on the day of this game */
    const more = (id: string, mine: boolean) =>
      2 *
      l.schedule.filter(
        (x) =>
          !x.result &&
          !x.series &&
          x.date <= g.date &&
          [x.home, x.away].includes(id) &&
          (mine || x.id !== g.id),
      ).length;
    const above = conference.slice(0, at),
      behind = conference.slice(at + 1);
    const passed = above.find((r) => me.pts + 2 > r.pts + more(r.clubId, false));
    const place =
      1 + conference.filter((r) => r !== me && r.pts + more(r.clubId, false) >= me.pts + 2).length;
    const slip = above.find((r) => more(r.clubId, false) === 2 && me.pts + 2 > r.pts + 1);
    if (at >= cut && place <= cut)
      out.push({ id: "in", text: "Win and you are in a playoff place.", about: table });
    else if (passed)
      out.push({ id: "pass", text: `Win and you pass ${name(passed.clubId)}.`, about: table });
    else if (slip)
      out.push({
        id: "slip",
        text: `Win while ${name(slip.clubId)} lose, and you pass them.`,
        about: table,
      });
    const chasing = behind.filter((r) => r.pts + more(r.clubId, true) > me.pts);
    if (at < cut && at + 1 + chasing.length > cut)
      out.push({
        id: "out",
        text: "Lose and you could fall out of the playoff places.",
        about: table,
      });
    else if (chasing.length)
      out.push({
        id: "caught",
        text: `Lose and ${name(chasing[0].clubId)} can pass you.`,
        about: table,
      });
  }
  const run = streak(l);
  if (run >= 3)
    out.push({
      id: "streak",
      text: `Win for ${/^(8|11|18)/.test(String(run + 1)) ? "an" : "a"} ${nth(run + 1)} in a row.`,
    });
  if (run <= -3) out.push({ id: "streak", text: `Win to end a run of ${-run} losses.` });
  out.push(...marks(l), ...before(l, g, foe));
  // On a quiet day, who they are.
  if (!out.length) {
    const list = conferenceOf(l, clubOf(l, foe).conference),
      place = list.findIndex((r) => r.clubId === foe);
    if (list[place]?.gp)
      out.push({
        id: "foe",
        text: `They are ${nth(place + 1)} in the ${clubOf(l, foe).conference}.`,
        about: table,
      });
  }
  return out;
}
/** A round number that one good night can bring */
function marks(l: League): Stake[] {
  const out: (Stake & { size: number })[] = [];
  for (const p of roster(l, l.user)) {
    const s = l.stats[p.id];
    if (!s || p.position === "G" || !available(l, p)) continue;
    const goals = Math.ceil((s.g + 1) / 10) * 10,
      pts = Math.ceil((points(s) + 1) / 50) * 50;
    const about: Subject = { kind: "player", id: p.id, label: p.name };
    if (goals >= 20 && goals - s.g === 1)
      out.push({
        id: "goals-" + p.id,
        text: `${p.name} is one goal from ${goals}.`,
        playerId: p.id,
        about,
        size: goals * 2,
      });
    else if (pts - points(s) <= 2)
      out.push({
        id: "points-" + p.id,
        text: `${p.name} is ${pts - points(s) === 1 ? "one point" : "two points"} from ${pts}.`,
        playerId: p.id,
        about,
        size: pts,
      });
  }
  return out
    .sort((a, b) => b.size - a.size || a.id.localeCompare(b.id))
    .slice(0, 1)
    .map(({ size: _, ...x }) => x);
}
/** What these two clubs did to each other, and last year's champions */
function before(l: League, g: Game, foe: string): Stake[] {
  const last = meetings(l, g)[0],
    out: Stake[] = [];
  if (last) {
    const [us, them] =
      last.home === l.user ? last.result!.score : [last.result!.score[1], last.result!.score[0]];
    out.push({
      id: "last",
      text:
        us > them
          ? `You beat them ${us}–${them} on ${shortDate(last.date)}.`
          : us < them
            ? `They beat you ${them}–${us} on ${shortDate(last.date)}.`
            : `You tied them ${us}–${them} on ${shortDate(last.date)}.`,
    });
  }
  if (l.history[0]?.champion === foe)
    out.push({ id: "champions", text: "They are the defending champions." });
  return out;
}
