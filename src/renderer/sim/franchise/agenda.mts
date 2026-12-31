import { addDays, healthy } from "./core.mts";
import { regularOpener, campCalendar } from "./preseason.mts";
import { seasonDates } from "./create.mts";
import { cupDays } from "./cup.mts";
import { medical, windowText } from "./medical.mts";
import { nextPlanReview, planOf } from "./plans.mts";
import { lastDay } from "./promises.mts";
import { walkAway } from "./restricted.mts";
import { growthDays } from "./season.mts";
import type { Subject } from "./subjects.mts";
import type { Deal, Hearing, League, News, Sheet } from "./types.mts";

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
/** Something another club or an arbitrator waits for the user to answer, and the last day for it */
export type Question = { id: string; players: string[]; until: string } & (
  | { kind: "offer"; deal: Deal }
  | { kind: "sheet"; sheet: Sheet }
  | { kind: "award"; hearing: Hearing }
);
export function offerLastDay(l: League, deal: Deal) {
  const expires = addDays(deal.date, 6);
  const { deadline } = seasonDates(l.season);
  return l.config.tradeDeadline && l.phase === "Regular season" && deadline < expires
    ? deadline
    : expires;
}
/** Retain historical deadline dates on the receiving club's calendar. */
const addressedToClub = (l: League, d: Deal) => d.clubs[1] === l.user && d.clubs[0] !== l.user;
export const offersForClub = (l: League) =>
  l.offers.filter((d) => addressedToClub(l, d) && offerLastDay(l, d) >= l.date);
export function questions(l: League): Question[] {
  const list: Question[] = [
    ...l.offers
      .filter((d) => addressedToClub(l, d))
      .map((deal) => ({
        kind: "offer" as const,
        id: deal.id,
        players: deal.players[1],
        until: offerLastDay(l, deal),
        deal,
      }))
      .filter((q) => q.until >= l.date),
    ...l.sheets
      .filter((s) => s.from === l.user)
      .map((sheet) => ({
        kind: "sheet" as const,
        id: sheet.id,
        players: [sheet.playerId],
        until: addDays(sheet.until, -1),
        sheet,
      })),
    ...l.hearings
      .filter((h) => h.clubId === l.user && h.award)
      .map((hearing) => ({
        kind: "award" as const,
        id: "award-" + hearing.playerId,
        players: [hearing.playerId],
        until: addDays(hearing.date, 1),
        hearing,
      })),
  ];
  return list.sort((a, b) => a.until.localeCompare(b.until));
}
const asking = {
  offer: / make an offer$/,
  sheet: /^Offer sheet for /,
  award: /^Award for /,
};
/** What a message asks, while it can still be answered */
export const questionOf = (l: League, n: News) =>
  n.playerId
    ? questions(l).find((q) => q.players.includes(n.playerId!) && asking[q.kind].test(n.title))
    : undefined;
/** The league's season dates, separate from player events. */
export function seasonEntries(l: League): Entry[] {
  const d = seasonDates(l.season),
    out: Entry[] = [];
  const add = (date: string, short: string, text: string, about?: Subject) =>
    void out.push({ date, short, text, ...(about && { about }) });
  if (l.preseason) {
    add(
      campCalendar(l.season).camp,
      "Training camp",
      "Set your lines for four preseason games.",
      page("Coaching", "Lines"),
    );
    add(
      addDays(regularOpener(l), -1),
      "Roster check",
      "Review cuts, waivers and cap space before opening night.",
      page("Roster", "Players"),
    );
  }
  add(regularOpener(l), "Opening night", "The regular season starts.");
  const cup = cupDays(l.season);
  add(
    cup.group[0],
    "World juniors",
    "The world juniors begin.",
    page("League", "Other leagues/World juniors"),
  );
  add(
    cup.finals,
    "World juniors",
    "The world juniors end.",
    page("League", "Other leagues/World juniors"),
  );
  if (l.config.tradeDeadline)
    add(d.deadline, "Deadline", "Last day for trades.", page("Trades", "Trade"));
  add(d.close, "Last games", "The regular season ends.", page("League", "Standings"));
  add(d.playoffs, "Playoffs", "The playoffs start.", page("League", "Playoffs"));
  add(d.draft, "Draft", "The draft is held.", page("Draft"));
  add(
    d.market,
    "Free agency",
    "Contracts end and free agency opens.",
    page("Free agents", "Available"),
  );
  add(d.camp, "Camp", "Training camp opens.", page("Roster", "Players"));
  add(seasonDates(l.season + 1).open, "Opening night", "The next regular season starts.");
  return out;
}

/** Everything with a date besides games: the league's year, and what waits for the user. */
export function agenda(l: League): Entry[] {
  const out = seasonEntries(l);
  const add = (date: string, short: string, text: string, about?: Subject) =>
    void out.push({ date, short, text, ...(about && { about }) });
  for (const date of Object.keys(growthDays(l.season)))
    add(date, "Development", "Ratings of players are updated.", page("Roster", "Development"));

  const reviews = new Map<string, { id: string; name: string }[]>();
  for (const p of Object.values(l.players)) {
    const plan = planOf(l, p);
    const date = plan && nextPlanReview(l, p, plan);
    if (!date) continue;
    const players = reviews.get(date) ?? [];
    players.push(p);
    reviews.set(date, players);
  }
  for (const [date, players] of reviews)
    add(
      date,
      players.length === 1 ? "Plan review" : "Plan reviews",
      `Expected development review for ${players.map((p) => p.name).join(", ")}.`,
      players.length === 1
        ? { kind: "player", id: players[0].id, label: players[0].name }
        : page("Roster", "Development"),
    );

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
        page("Free agents", "Offer sheets"),
      );
  for (const p of Object.values(l.players))
    if (p.promise?.warned && p.clubId === l.user)
      add(lastDay(p.promise), "Promise", `Keep your promise to ${p.name} before this day.`, {
        kind: "player",
        id: p.id,
        label: p.name,
      });
  for (const b of l.bids ?? [])
    add(b.until, "Free agent", `${nameOf(b.playerId)} decides on another club's offer.`, {
      kind: "player",
      id: b.playerId,
      label: nameOf(b.playerId),
    });
  for (const o of l.offers.filter((d) => addressedToClub(l, d)))
    add(
      offerLastDay(l, o),
      "Trade offer",
      `Last day of the trade offer for ${o.players[1].map(nameOf).join(", ") || "your picks"}.`,
      page("Trades", "Offers"),
    );
  for (const p of Object.values(l.players))
    if (p.clubId === l.user && !healthy(l, p)) {
      const m = medical(l, p)!,
        about = { kind: "player", id: p.id, label: p.name } as const;
      add(
        addDays(l.date, m.main.days),
        "Back",
        `${p.name} may be back. The trainer says ${windowText(m.main.window)}.`,
        about,
      );
      if (m.term !== "Day-to-day")
        add(m.next, "Medical check", `The medical staff look at ${p.name} again.`, about);
    }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
