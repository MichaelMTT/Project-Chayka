import { addDays } from "./core.mts";
import { seasonDates } from "./create.mts";
import { cupDays } from "./cup.mts";
import { walkAway } from "./restricted.mts";
import { growthDays } from "./season.mts";
import type { Subject } from "./subjects.mts";
import type { League } from "./types.mts";

export type Entry = {
  date: string;
  /** Short enough for a day in the month */
  short: string;
  text: string;
  about?: Subject;
};
const page = (name: string, tab?: string): Subject => ({
  kind: "page",
  page: name,
  ...(tab && { tab }),
});
/** Everything with a date besides games: the league's year, and what waits for the user. */
export function agenda(l: League): Entry[] {
  const d = seasonDates(l.season),
    out: Entry[] = [];
  const add = (date: string, short: string, text: string, about?: Subject) =>
    void out.push({ date, short, text, ...(about && { about }) });
  add(d.open, "Opening night", "The regular season starts.");
  const cup = cupDays(l.season);
  add(cup.group[0], "World juniors", "The world juniors begin.", page("League", "World juniors"));
  add(cup.finals, "World juniors", "The world juniors end.", page("League", "World juniors"));
  if (l.config.tradeDeadline)
    add(d.deadline, "Deadline", "Last day for trades.", page("Transactions", "Trade"));
  add(d.close, "Last games", "The regular season ends.", page("League", "Standings"));
  add(d.playoffs, "Playoffs", "The playoffs start.", page("League", "Playoffs"));
  add(d.draft, "Draft", "The draft is held.", page("Draft"));
  add(
    d.market,
    "Free agency",
    "Contracts end and the market opens.",
    page("Transactions", "Free agents"),
  );
  add(d.camp, "Camp", "Training camp opens.", page("Roster", "Players"));
  add(seasonDates(l.season + 1).open, "Opening night", "The next regular season starts.");
  for (const date of Object.keys(growthDays(l.season)))
    add(date, "Development", "Ratings of players are updated.", page("Roster", "Development"));

  const nameOf = (id: string) => l.players[id]?.name ?? "A player";
  const restricted = page("Contracts", "Restricted");
  for (const h of l.hearings) {
    if (h.clubId !== l.user) continue;
    if (!h.award)
      add(h.date, "Hearing", `Arbitration hearing of ${nameOf(h.playerId)}.`, restricted);
    else if (h.award.salary >= walkAway(l))
      add(
        addDays(h.date, 1),
        "Award",
        `Last day to walk away from the award of ${nameOf(h.playerId)}.`,
        restricted,
      );
  }
  // A sheet is settled in the morning of the day it ends.
  for (const s of l.sheets)
    if (s.from === l.user)
      add(
        addDays(s.until, -1),
        "Offer sheet",
        `Last day to match the offer sheet of ${nameOf(s.playerId)}.`,
        restricted,
      );
    else if (s.to === l.user)
      add(
        s.until,
        "Offer sheet",
        `Answer to your offer sheet for ${nameOf(s.playerId)}.`,
        page("Transactions", "Offer sheets"),
      );
  for (const o of l.offers)
    add(
      addDays(o.date, 6),
      "Trade offer",
      `Last day of the trade offer for ${o.players[1].map(nameOf).join(", ") || "your picks"}.`,
      page("Transactions", "Offers"),
    );
  for (const p of Object.values(l.players))
    if (p.clubId === l.user && p.injury)
      add(p.injury.until, "Back", `${p.name} is expected back.`, {
        kind: "player",
        id: p.id,
        label: p.name,
      });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
