import {
  ageOn,
  ageOf,
  clamp,
  clubOf,
  daysBetween,
  hit,
  money,
  quality,
  roster,
  tell,
} from "./core.mts";
import { seasonDates } from "./create.mts";
import { trait } from "./form.mts";
import { divisionPairs } from "./postseason.mts";
import { strength } from "./lift.mts";
import { standings } from "./records.mts";
import type { Game, Goal, League, Office, Ledger } from "./types.mts";

/**
 * The money and the owner of the user's club. Every sum is a share of the salary cap, so it grows with
 * the league. The shares are design choices, set so that an average club at the usual ticket price
 * ends a season without playoffs a little above zero. docs/FINANCES.md has the table.
 */
export const economy = {
  arena: 18000,
  /** Income of an average season, as shares of the cap */
  tickets: 0.8,
  concessions: 0.2,
  sponsors: 0.3,
  league: 0.45,
  /** Arena, travel, equipment and offices */
  operations: 0.6,
  /** Money in the bank when a career begins */
  start: 0.25,
  /** The owner takes out what is above this after a season */
  most: 0.6,
  /** Share of the seats sold at the usual price to a club with average interest */
  usual: 0.9,
  /** A playoff ticket costs this much more */
  playoffs: 1.5,
} as const;
export const priceRange = { from: 0.6, to: 1.6 } as const;
/** An average season has this many games. A shorter one has fewer gates, and the league pays more. */
const usualGames = 82;

export const incomes = ["tickets", "concessions", "sponsors", "league", "owner"] as const;
export const costs = ["players", "buyouts", "staff", "operations", "payout"] as const;
const blankLedger = (season: number, open: number): Ledger => ({
  season,
  open,
  in: { tickets: 0, concessions: 0, sponsors: 0, league: 0, owner: 0 },
  out: { players: 0, buyouts: 0, staff: 0, operations: 0, payout: 0 },
  gates: 0,
  crowd: 0,
});
const total = (row: Record<string, number>) => Object.values(row).reduce((n, v) => n + v, 0);
/** What the season brought in, less what it cost. Money to or from the owner is not a result. */
export const result = (b: Ledger) => total(b.in) - b.in.owner - (total(b.out) - b.out.payout);
/** Money in the bank after everything in this ledger */
export const balance = (b: Ledger) => b.open + total(b.in) - total(b.out);

/** Clubs of an original league differ a little in the size of their town. Roster files say nothing about it. */
export const market = (l: League, clubId = l.user) =>
  l.source.kind === "original" ? 0.92 + trait(clubId, 71) * 0.16 : 1;
/** The usual price of a ticket in this league */
export const usualPrice = (l: League) =>
  (l.config.cap * economy.tickets) / ((usualGames / 2) * economy.arena * economy.usual);

/** The books of a career. One from before 0.3.0 opens them on the day it is looked at. */
export const officeOf = (l: League): Office =>
  l.office ?? {
    ...(l.config.officeVersion && { youthGames: 0 }),
    price: 1,
    interest: 50,
    trust: 60,
    book: {
      ...blankLedger(l.season, Math.round(l.config.cap * economy.start)),
      since: l.date,
    },
    past: [],
    goals: [],
    reviews: [],
    home: [],
  };

/** Seats sold for a home game: interest and the size of the town against the price */
export function crowdFor(l: League, price: number, series = false) {
  const { interest } = officeOf(l);
  const share =
    economy.usual * market(l) + (interest - 50) * 0.006 + (series ? 0.12 : 0) - (price - 1) * 0.9;
  return clamp(share, 0.2, 1);
}
function gateFor(l: League, price: number, series: boolean, luck = 0) {
  const crowd = Math.round(economy.arena * clamp(crowdFor(l, price, series) + luck, 0.15, 1));
  const base = usualPrice(l);
  return {
    crowd,
    tickets: Math.round(crowd * base * price * (series ? economy.playoffs : 1)),
    concessions: Math.round((crowd * base * economy.concessions) / economy.tickets),
  };
}
/** Income that comes with every regular season home game besides the crowd */
const sponsorsFor = (l: League) =>
  Math.round(
    ((l.config.cap * economy.sponsors) / (l.config.games / 2)) *
      market(l) *
      (0.75 + officeOf(l).interest / 200),
  );
/** Salaries of a whole season as they stand today, in cash. Cap relief does not save money. */
function wages(l: League) {
  let players = 0,
    staff = 0;
  for (const p of Object.values(l.players)) {
    if (p.contract && p.clubId === l.user) players += hit(p);
    for (const r of p.contract?.retained ?? []) if (r.clubId === l.user) players += r.amount;
  }
  for (const s of l.staff) if (s.clubId === l.user) staff += s.salary;
  const buyouts = l.dead.reduce((n, d) => n + (d.clubId === l.user ? d.amount : 0), 0);
  return { players, buyouts, staff, operations: l.config.cap * economy.operations };
}
/** The league shares its television money. It pays more where a short season leaves out home games. */
const leagueShare = (l: League) =>
  l.config.cap *
  (economy.league +
    (economy.tickets + economy.concessions) * (1 - Math.min(1, l.config.games / usualGames)));

const payDays = (l: League) => {
  const { open, playoffs } = seasonDates(l.season);
  return { days: daysBetween(open, playoffs), day: daysBetween(open, l.date) };
};
/** One day of the regular season. Every season has the same number of pay days for everyone. */
export function payDay(l: League) {
  const o = (l.office ??= officeOf(l));
  const { days, day } = payDays(l);
  if (day < 1 || day > days) return;
  // The difference of two rounded sums, so a season adds up to the cent.
  const part = (sum: number) =>
    Math.round((sum * day) / days) - Math.round((sum * (day - 1)) / days);
  for (const [k, sum] of Object.entries(wages(l))) o.book.out[k as "players"] += part(sum);
  o.book.in.league += part(leagueShare(l));
}
/** Files the gate of a home game, and what the result does to the interest in the club. */
export function clubGame(l: League, g: Game, played: Record<string, { toi: number }> = {}) {
  if (![g.home, g.away].includes(l.user) || !g.result) return;
  const o = (l.office ??= officeOf(l));
  if (l.config.officeVersion && !g.series)
    for (const [id, line] of Object.entries(played)) {
      const p = l.players[id];
      if (line.toi > 0 && p?.clubId === l.user && ageOn(p.birth, g.date) <= 22)
        o.youthGames = (o.youthGames ?? 0) + 1;
    }
  if (g.home === l.user) {
    const gate = gateFor(l, o.price, !!g.series, (trait(g.id, 72) - 0.5) * 0.08);
    o.book.in.tickets += gate.tickets;
    o.book.in.concessions += gate.concessions;
    if (!g.series) o.book.in.sponsors += sponsorsFor(l);
    o.book.gates++;
    o.book.crowd += gate.crowd;
    o.home.unshift({
      id: g.id,
      crowd: gate.crowd,
      income: gate.tickets + gate.concessions,
    });
  }
  const row = standings(l).find((r) => r.clubId === l.user)!;
  // A few games say little, so the club starts from an average record.
  const rate = (row.pts + 11) / (row.gp * 2 + 20);
  const target = clamp(50 + (rate - 0.55) * 160 - (o.price - 1) * 30, 5, 95);
  o.interest = clamp(o.interest + (target - o.interest) * 0.03, 0, 100);
}
/** The season as it would end if nothing changes. Playoff games are not counted. */
export function forecast(l: League, price = officeOf(l).price): Ledger {
  const o = officeOf(l),
    b = structuredClone(o.book);
  // Nothing regular is added after the regular season, so the ledger is its own forecast.
  const over = l.phase === "Draft" || l.phase === "Free agency" || l.phase === "Playoffs";
  if (over) return b;
  const { days, day } = payDays(l),
    left = clamp((days - Math.max(0, day)) / days, 0, 1);
  for (const [k, sum] of Object.entries(wages(l))) b.out[k as "players"] += Math.round(sum * left);
  b.in.league += Math.round(leagueShare(l) * left);
  const games = l.schedule.filter((g) => g.home === l.user && !g.result && !g.series).length,
    gate = gateFor(l, price, false);
  b.in.tickets += gate.tickets * games;
  b.in.concessions += gate.concessions * games;
  b.in.sponsors += sponsorsFor(l) * games;
  b.gates += games;
  b.crowd += gate.crowd * games;
  return b;
}
export function setPrice(l: League, price: number): League {
  if (!Number.isFinite(price) || price < priceRange.from || price > priceRange.to)
    throw Error("That ticket price is not allowed.");
  const n = structuredClone(l);
  openOffice(n);
  n.office!.price = Math.round(price * 100) / 100;
  return n;
}
/** What one home game brings at a price, for comparing prices. */
export const gateAt = (l: League, price: number) => gateFor(l, price, false);

// The owner
/** Games by the user's players who are 22 or younger */
export const youngGames = (l: League) =>
  l.config.officeVersion
    ? (officeOf(l).youthGames ?? 0)
    : Object.entries(l.stats).reduce((n, [id, s]) => {
        const p = l.players[id];
        return n + (p?.clubId === l.user && ageOf(l, p) <= 22 ? s.gp : 0);
      }, 0);
/** Where the user's club finished last season, or 0 in the first one */
const lastPlace = (l: League) =>
  (l.history[0]?.standings.findIndex((r) => r.clubId === l.user) ?? -1) + 1;
/** Trust lost when the club falls three places or more and misses the playoffs */
export const fallCost = 8;
/** Three goals for a season, from what the club looks able to do on the day they are set */
export function setGoals(l: League) {
  const o = (l.office ??= officeOf(l));
  const place =
    l.clubs
      .map((c) => ({ id: c.id, v: strength(l, c.id) }))
      .sort((a, b) => b.v - a.v)
      .findIndex((c) => c.id === l.user) + 1;
  const spots = l.config.playoffClubs,
    size = l.clubs.length;
  // One better than last season too, so a club that gets worse is not asked for less each year.
  const asked = Math.min(place, lastPlace(l) || size) - 1;
  const goals: Goal[] = [
    place <= Math.max(1, Math.round(size * 0.12))
      ? { kind: "rounds", target: 1, worth: 15 }
      : place <= spots
        ? { kind: "playoffs", target: 1, worth: 15 }
        : { kind: "place", target: Math.max(spots + 1, asked), worth: 13 },
  ];
  // Room for a cheap mistake, but not for a payroll the club cannot carry.
  const expected = result(forecast(l)) - l.config.cap * 0.05;
  const step = l.config.cap * 0.005;
  goals.push({
    kind: "result",
    target: Math.round(clamp(expected, -0.12 * l.config.cap, 0.08 * l.config.cap) / step) * step,
    worth: 9,
  });
  // The third one differs from year to year and does not touch the career's luck.
  const third = trait(l.id + l.season, 73);
  if (third < 0.5) {
    const now = crowdFor(l, 1) - 0.02;
    goals.push({ kind: "crowd", target: Math.round(clamp(now, 0.6, 0.97) * 100) / 100, worth: 6 });
  } else {
    // Only those who are good enough to dress count, and nobody is asked to rush a prospect.
    const own = roster(l, l.user),
      young = [
        [["C", "LW", "RW"], 12],
        [["LD", "RD"], 6],
        [["G"], 1],
      ].reduce(
        (n, [places, size]) =>
          n +
          own
            .filter((p) => (places as string[]).includes(p.position))
            .sort((a, b) => quality(b) - quality(a))
            .slice(0, size as number)
            .filter((p) => ageOf(l, p) <= 22).length,
        0,
      );
    goals.push({
      kind: "young",
      target: Math.round((l.config.games * clamp(young * 0.5, 0.15, 2)) / 5) * 5,
      worth: 6,
    });
  }
  o.goals = goals;
  tell(
    l,
    "Club",
    "The owner's goals for the season",
    goals.map((g) => goalText(g)).join(". ") + ".",
  );
}
const ordinal = (n: number) =>
  n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th");
export function goalText(g: Goal): string {
  switch (g.kind) {
    case "rounds":
      return g.target > 1 ? `Win ${g.target} playoff rounds` : "Win a playoff round";
    case "playoffs":
      return "Make the playoffs";
    case "place":
      return `Finish ${ordinal(g.target)} or better in the league`;
    case "result":
      return g.target >= 0
        ? `Make at least ${money(g.target)}`
        : `Lose no more than ${money(-g.target)}`;
    case "crowd":
      return `Fill ${Math.round(g.target * 100)}% of the seats over the season`;
    case "young":
      return `Give players aged 22 or younger ${g.target} games in all`;
  }
}
/** Where a goal stands today: the number so far, what it says, and whether it is met right now */
export function goalNow(l: League, g: Goal): { value: number; text: string; met: boolean } {
  const o = officeOf(l),
    rows = standings(l),
    place = rows.findIndex((r) => r.clubId === l.user) + 1;
  const make = (value: number, text: string) => ({ value, text, met: value >= g.target });
  if (
    l.config.officeVersion &&
    ["rounds", "place", "playoffs"].includes(g.kind) &&
    !l.series.length &&
    !rows.find((r) => r.clubId === l.user)?.gp
  )
    return { value: 0, text: "Season has not started", met: false };
  switch (g.kind) {
    case "rounds": {
      const won = l.series.filter((s) => s.winner === l.user).length;
      return make(won, l.series.length ? `${won} won` : `${ordinal(place)} in the league`);
    }
    case "playoffs": {
      const per = l.config.playoffClubs / 2,
        { conference } = clubOf(l, l.user);
      if (l.config.officeVersion) {
        if (l.series.length) {
          const qualified = l.series.some((s) => s.round === 1 && s.clubs.includes(l.user));
          return make(Number(qualified), qualified ? "Qualified" : "Missed the playoffs");
        }
        const ranked = rows
          .filter((r) => clubOf(l, r.clubId).conference === conference)
          .map((r) => r.clubId);
        const field = divisionPairs(l, ranked)?.flat() ?? ranked.slice(0, per);
        const inside = field.includes(l.user);
        return make(Number(inside), inside ? "In a playoff spot" : "Outside the playoff spots");
      }
      const at =
        rows
          .filter((r) => clubOf(l, r.clubId).conference === conference)
          .findIndex((r) => r.clubId === l.user) + 1;
      return make(Number(at <= per), `${ordinal(at)} in the conference, the first ${per} get in`);
    }
    case "place":
      return { value: place, text: `${ordinal(place)} now`, met: place <= g.target };
    case "result": {
      const v = result(forecast(l));
      return make(v, `Forecast ${money(v)}`);
    }
    case "crowd": {
      const v = o.book.gates ? o.book.crowd / o.book.gates / economy.arena : 0;
      return {
        value: v,
        text: o.book.gates ? `${Math.round(v * 100)}% so far` : "No home game yet",
        met: Math.round(v * 100) >= Math.round(g.target * 100),
      };
    }
    case "young": {
      const v = youngGames(l);
      return make(v, `${v} games so far`);
    }
  }
}
/** After the final: the goals are judged and the money of the season is settled. */
export function reviewSeason(l: League, champion: string) {
  const o = (l.office ??= officeOf(l)),
    before = o.trust;
  const goals = o.goals.map((g) => {
    const { met, text } = goalNow(l, g);
    return { ...g, met, text };
  });
  let trust = before + goals.reduce((n, g) => n + (g.met ? g.worth : -g.worth), 0);
  if (champion === l.user) trust += 20;
  const { cap } = l.config,
    now = balance(o.book);
  let settled = "";
  const last = lastPlace(l),
    place = standings(l).findIndex((r) => r.clubId === l.user) + 1;
  const played = l.series.some((s) => s.clubs.includes(l.user));
  if (last && !played && place - last >= 3) {
    trust -= fallCost;
    settled = ` The club fell from ${ordinal(last)} to ${ordinal(place)}, which cost ${fallCost} trust.`;
  }
  if (now < 0) {
    o.book.in.owner = -now;
    trust -= 8;
    settled += ` The owner paid ${money(-now)} to cover the club's debt.`;
  } else if (now > cap * economy.most) {
    o.book.out.payout = Math.round(now - cap * economy.most);
    settled += ` The owner took out ${money(o.book.out.payout)}.`;
  }
  // A season only partly on the books is settled, but nothing was asked of it.
  o.trust =
    goals.length || champion === l.user || now < 0 ? Math.round(clamp(trust, 0, 100)) : before;
  o.goals = [];
  o.reviews.unshift({ season: l.season, goals, trust: o.trust, champion: champion === l.user });
  const met = goals.filter((g) => g.met).length;
  tell(
    l,
    "Club",
    "The owner looks back on the season",
    (goals.length ? `${met} of ${goals.length} goals met.` : "No goals were set for this season.") +
      ` The season ended with ${money(result(o.book))}.${settled} Trust went from ${before} to ${o.trust}, and the staff budget is now ${money(staffBudget(l))}.`,
  );
}
/** Training camp closes the old books and opens new ones with the money that is left. */
export function newBooks(l: League) {
  const o = (l.office ??= officeOf(l));
  if (o.book.season !== l.season) {
    o.past.unshift(o.book);
    o.book = blankLedger(l.season, balance(o.book));
  }
  o.home = [];
  if (l.config.officeVersion) o.youthGames = 0;
  // Interest fades towards average over the summer.
  o.interest = 50 + (o.interest - 50) * 0.8;
  setGoals(l);
}
/** The first day of a career. One that is already under way gets its goals at the next camp. */
export function openOffice(l: League) {
  if (l.office) return;
  l.office = officeOf(l);
  if (l.phase === "Training camp" || (l.phase === "Regular season" && payDays(l).day <= 1)) {
    delete l.office.book.since;
    setGoals(l);
  }
}
/** What the owner lets the club spend on staff in a season */
export const staffBudget = (l: League) =>
  Math.round((l.config.cap * (0.03 + officeOf(l).trust * 0.0005)) / 50_000) * 50_000;
export const trustText = (v: number) =>
  v >= 80
    ? "Full support"
    : v >= 60
      ? "Content"
      : v >= 40
        ? "Watching closely"
        : v >= 20
          ? "Unhappy"
          : "Out of patience";
