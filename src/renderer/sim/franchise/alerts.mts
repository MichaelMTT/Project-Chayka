import { briefing } from "./briefing.mts";
import { clubOf, shortDate } from "./core.mts";
import { conferenceOf } from "./records.mts";
import { awardRaces } from "./season.mts";
import type { Subject } from "./subjects.mts";
import type { League } from "./types.mts";

/*
 * What is worth a word after time has passed. Everything is read from the career before and after,
 * so nothing is saved, and the same career always gives the same alerts.
 */
export type Alert = {
  id: string;
  /** Decide: it needs an answer by a day. Bad and good: it happened. */
  tone: "decide" | "bad" | "good";
  title: string;
  text: string;
  playerId?: string;
  about: Subject;
};
const MOST = 4;
const streaks = [5, 8, 10, 15, 20];
const page = (page: string, tab?: string): Subject => ({ kind: "page", page, ...(tab && { tab }) });

/** Wins (above 0) or losses (below 0) in a row at the end of the user's games */
export function streak(l: League): number {
  const games = l.schedule
    .filter((g) => g.result && !g.series && [g.home, g.away].includes(l.user))
    .sort((a, b) => a.date.localeCompare(b.date));
  let n = 0;
  for (const g of games.reverse()) {
    const [home, away] = g.result!.score;
    if (home === away) break;
    const sign = home > away === (g.home === l.user) ? 1 : -1;
    if (n && Math.sign(n) !== sign) break;
    n += sign;
  }
  return n;
}
/** The user's place in the conference counted from 1, and how many places reach the playoffs */
function placeOf(l: League) {
  const list = conferenceOf(l, clubOf(l, l.user).conference);
  return {
    at: list.findIndex((r) => r.clubId === l.user) + 1,
    cut: l.config.playoffClubs / 2,
    gp: list.find((r) => r.clubId === l.user)?.gp ?? 0,
  };
}
/** The user's players who lead a race. A tie counts for nobody, so the lead does not jump about. */
const leading = (l: League) =>
  new Map(
    awardRaces(l).flatMap(({ name, list: [first, second] }) =>
      first && first.score > (second?.score ?? 0) && l.players[first.playerId].clubId === l.user
        ? [[name, first] as const]
        : [],
    ),
  );
export function alertsOf(before: League, after: League): Alert[] {
  const out: Alert[] = [];
  const asked = briefing(before),
    known = new Set([...asked.items, ...asked.overflow].map((x) => x.id));
  const now = briefing(after);
  for (const item of [...now.items, ...now.overflow]) {
    if (known.has(item.id)) continue;
    const question = "question" in item;
    out.push({
      id: item.id,
      tone: "decide",
      title: question ? "A decision is waiting" : item.name,
      text: `${item.reason} Last day ${shortDate(item.until)}.`,
      playerId: item.playerId ?? (question ? item.question.players[0] : undefined),
      about: question ? page("Inbox", "Decisions") : item.about,
    });
  }
  for (const p of Object.values(after.players)) {
    if (p.clubId !== after.user || p.status !== "club" || !p.injury) continue;
    const was = before.players[p.id]?.injury;
    if (was?.description === p.injury.description && was.until <= p.injury.until) continue;
    out.push({
      id: "hurt-" + p.id,
      tone: "bad",
      title: `${p.name} is hurt`,
      text: p.injury.description,
      playerId: p.id,
      about: page("Roster", "Injuries"),
    });
  }
  const heard = new Set((before.rumors ?? []).map((r) => r.date));
  for (const r of after.rumors ?? []) {
    const p = after.players[r.playerId];
    if (!p || r.end || heard.has(r.date)) continue;
    out.push({
      id: "rumor-" + r.playerId,
      tone: r.clubId === after.user ? "bad" : "good",
      title: `A rumor about ${p.name}`,
      text:
        r.kind === "shopped"
          ? `${clubOf(after, r.clubId).short} are said to take calls.`
          : `Not happy with ${clubOf(after, r.clubId).short}, an insider hears.`,
      playerId: p.id,
      about: page("Social", "Insiders"),
    });
  }
  if (after.phase === "Regular season" && before.season === after.season) {
    const a = placeOf(before),
      b = placeOf(after);
    // Places mean little in the first weeks.
    if (a.gp >= after.config.games / 4 && a.at <= a.cut !== b.at <= b.cut) {
      const inside = b.at <= b.cut;
      out.push({
        id: "place",
        tone: inside ? "good" : "bad",
        title: inside ? "You moved into a playoff place" : "You fell out of the playoff places",
        text: `Number ${b.at} in the ${clubOf(after, after.user).conference}. The top ${b.cut} get in.`,
        about: page("League", "Standings"),
      });
    }
    const n = streak(after),
      was = streak(before);
    const mark = streaks.filter((x) => Math.abs(n) >= x).at(-1);
    if (mark && !(Math.sign(was) === Math.sign(n) && Math.abs(was) >= mark))
      out.push({
        id: "streak",
        tone: n > 0 ? "good" : "bad",
        title: n > 0 ? `${n} wins in a row` : `${-n} losses in a row`,
        text:
          n > 0
            ? "The room is flying. Keep the lines together."
            : "Look at your lines and tactics.",
        about: n > 0 ? page("Calendar") : page("Coaching", "Lines"),
      });
    // Before a quarter of the season a lead changes hands almost every night.
    if (b.gp >= after.config.games / 4) {
      const had = leading(before);
      for (const [name, x] of leading(after))
        if (had.get(name)?.playerId !== x.playerId)
          out.push({
            id: "award-" + name,
            tone: "good",
            title: `${after.players[x.playerId].name} leads a race`,
            text: `${name}, ${x.value}.`,
            playerId: x.playerId,
            about: page("League", "Awards"),
          });
    }
  }
  const rank = { decide: 0, bad: 1, good: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]).slice(0, MOST);
}
