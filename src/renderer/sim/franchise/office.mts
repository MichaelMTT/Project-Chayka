import {
  activeRosters,
  ageOn,
  ageOf,
  available,
  clamp,
  clubOf,
  daysBetween,
  money,
  quality,
  roster,
  tell,
} from "./core.mts";
import { regularOpener } from "./preseason.mts";
import { seasonDates } from "./create.mts";
import { trait } from "./form.mts";
import { divisionPairs } from "./postseason.mts";
import { rosterStrength } from "./lift.mts";
import { standings } from "./records.mts";
import type { Game, Goal, League, Office, Ledger, Player } from "./types.mts";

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
  l.config.officeVersion === 3 && l.config.games > 40
    ? 0.87 + trait(clubId, 71) * 0.26
    : l.source.kind === "original"
      ? 0.92 + trait(clubId, 71) * 0.16
      : 1;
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

type Policy = NonNullable<Office["sales"]>["mode"];
export const policies = ["Delegated", "Access", "Renewals", "Premium"] as const;
export function policyFor(l: League, mode: Policy) {
  if (mode !== "Delegated") return mode;
  const demand = market(l) + (officeOf(l).interest - 50) * 0.003;
  return demand > 1.055 ? "Premium" : demand < 0.955 ? "Access" : "Renewals";
}
const policyPrices = { Access: 0.83, Renewals: 0.98, Premium: 1.17 };
function priceNext(l: League) {
  const o = l.office!;
  if (o.sales) o.price = policyPrices[policyFor(l, o.sales.mode)];
}
function openSales(l: League) {
  if (l.config.officeVersion !== 3 || l.config.games <= 40) return;
  const o = l.office!,
    old = o.sales;
  const demand = market(l);
  const average = old?.dates ? old.priceSum / old.dates : 1;
  const renew = clamp(0.86 + (o.interest - 50) * 0.002 - (average - 1) * 0.45, 0.55, 0.98);
  const base = economy.arena * (0.48 + (demand - 1) * 1.4);
  const sold = old ? old.sold * renew + base * 0.14 : base;
  o.sales = {
    mode: old?.mode ?? "Delegated",
    sold: Math.round(clamp(sold, 0, economy.arena * 0.8)),
    memberPrice: Math.round(usualPrice(l) * 0.82),
    priceSum: 0,
    dates: 0,
    approved: 0,
    protectedStaff: wages(l).staff,
  };
  priceNext(l);
}
export function setPolicy(l: League, mode: Policy) {
  if (
    !l.office?.sales ||
    !policies.includes(mode) ||
    !["Regular season", "Training camp"].includes(l.phase)
  )
    throw Error("Ticket policies are closed.");
  const n = structuredClone(l);
  n.office!.sales!.mode = mode;
  priceNext(n);
  return n;
}
export function investment(l: League) {
  const o = officeOf(l),
    amount = Math.round(l.config.cap * 0.005),
    reserve = (amount + earnedStaff(l)) * 4;
  const reason =
    !o.sales || !["Regular season", "Training camp"].includes(l.phase)
      ? "Requests open at camp."
      : o.sales.approved
        ? "This season’s increase is already included."
        : o.trust < 45
          ? "The owner requires 45 trust."
          : balance(o.book) < reserve
            ? "The owner requires " + money(reserve) + " in reserve."
            : "";
  return { amount, reason };
}
export function requestInvestment(l: League) {
  const { amount, reason } = investment(l);
  if (reason) throw Error(reason);
  const n = structuredClone(l);
  n.office!.sales!.approved = amount;
  tell(
    n,
    "Club",
    "Staff budget approved",
    "You can spend another " +
      money(amount) +
      " on staff this season. Only signed salaries come out of cash.",
  );
  return n;
}

/** Seats sold for a home game: interest and the size of the town against the price */
export function crowdFor(l: League, price: number, series = false) {
  const { interest, sales } = officeOf(l);
  if (sales && !series) {
    const share = sales.sold / economy.arena,
      marketSize = market(l);
    const demand =
      0.8 +
      (marketSize - 1) * 1.35 +
      (interest - 50) * 0.006 -
      (price - 1) * (1.15 - (marketSize - 1) * 3);
    return share + (1 - share) * clamp(demand, 0, 1);
  }
  const share =
    economy.usual * market(l) + (interest - 50) * 0.006 + (series ? 0.12 : 0) - (price - 1) * 0.9;
  return clamp(share, 0.2, 1);
}
function gateFor(l: League, price: number, series: boolean, luck = 0) {
  const sales = series ? undefined : l.office?.sales;
  const sold = sales?.sold ?? 0,
    committed = sold * (sales?.memberPrice ?? 0);
  const crowd = Math.max(
    sold,
    Math.round(economy.arena * clamp(crowdFor(l, price, series) + luck, 0.15, 1)),
  );
  const base = usualPrice(l);
  return {
    crowd,
    committed,
    tickets:
      committed + Math.round((crowd - sold) * base * price * (series ? economy.playoffs : 1)),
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
    if (p.ahlDeal?.clubId === l.user) players += p.ahlDeal.salary ?? 0;
    const c = p.contract;
    if (!c) continue;
    const rate = p.status === "minors" && c.minorSalary ? c.minorSalary : c.salary;
    let remaining = rate;
    for (const r of c.retained ?? []) {
      const share = Math.round((rate * r.amount) / c.salary);
      if (r.clubId === l.user) players += share;
      remaining -= share;
    }
    if (p.clubId === l.user) players += remaining;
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
  const { playoffs } = seasonDates(l.season);
  const open = regularOpener(l);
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
  if (o.owner && l.date === seasonDates(l.season).deadline) ownerUpdate(l, "Trade deadline");
}
/** Only the game report has per-game ice time and the club at the time of a trade. */
export function watchUsage(
  l: League,
  g: Game,
  played: Record<string, { toi: number }>,
  farm: boolean,
) {
  if (g.series || ![g.home, g.away].includes(l.user)) return;
  const usage = l.office?.goals.find((goal) => goal.kind === "usage");
  if (!usage?.cohort) return;
  // Regular AHL minutes or an NHL role that teaches at least as much (growth.mts).
  const enough = (p: Player) => 60 * (p.position.endsWith("D") ? (farm ? 20 : 21) : farm ? 15 : 16);
  for (const [id, line] of Object.entries(played)) {
    const p = l.players[id];
    if (
      p?.clubId !== l.user ||
      p.position === "G" ||
      ageOn(p.birth, g.date) > 22 ||
      line.toi < enough(p)
    )
      continue;
    usage.used = (usage.used ?? 0) + 1;
    if (farm) usage.farmUsed = (usage.farmUsed ?? 0) + 1;
  }
  if (!farm)
    usage.missed =
      (usage.missed ?? 0) +
      usage.cohort.filter((id) => {
        const p = l.players[id];
        return p?.clubId === l.user && p.injury && (played[id]?.toi ?? 0) < enough(p);
      }).length;
}
function atPosition(p: Player, need: "centres" | "defencemen") {
  return need === "centres"
    ? p.position === "C" || p.alternate === "C"
    : p.position.endsWith("D") || !!p.alternate?.endsWith("D");
}
const required = { centres: 4, defencemen: 6 };
/** A single genuine vacancy with a veteran option. Do not require a prospect recall. */
function depthGoal(l: League): Goal | undefined {
  const own = roster(l, l.user);
  for (const kind of ["centres", "defencemen"] as const) {
    const count = own.filter((p) => atPosition(p, kind)).length;
    if (count !== required[kind] - 1) continue;
    const ready = roster(l, l.user, "minors").some(
      (p) => available(l, p) && ageOf(l, p) > 22 && atPosition(p, kind),
    );
    if (ready)
      return { kind, target: Math.max(1, Math.round(l.config.games * 0.2)), worth: 9, used: 0 };
  }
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
  watchUsage(l, g, played, false);
  if (!g.series) {
    for (const goal of o.goals) {
      const kind = goal.kind;
      if (kind !== "centres" && kind !== "defencemen") continue;
      const playedHere = Object.entries(played).filter(([id, line]) => {
        const p = l.players[id];
        return p?.clubId === l.user && line.toi >= 600 && atPosition(p, kind);
      });
      if (playedHere.length >= required[kind]) goal.used = (goal.used ?? 0) + 1;
    }
  }
  if (g.home === l.user) {
    const gate = gateFor(l, o.price, !!g.series, (trait(g.id, 72) - 0.5) * 0.08);
    if (o.sales && !g.series) {
      o.sales.priceSum += o.price;
      o.sales.dates++;
    }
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
  if (o.owner && !g.series) {
    if (o.mandate?.choice === "Open") o.mandate.choice = "Accepted";
    if (row.gp === 20) ownerUpdate(l, "Game 20");
    if (row.gp === Math.ceil(l.config.games / 2)) ownerUpdate(l, "Midseason");
  }
  // A few games say little, so the club starts from an average record.
  const rate = (row.pts + 11) / (row.gp * 2 + 20);
  const target = clamp(50 + (rate - 0.55) * 160 - (o.price - 1) * 30, 5, 95);
  o.interest = clamp(o.interest + (target - o.interest) * 0.03, 0, 100);
  if (o.sales && !g.series) priceNext(l);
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
  if (l.office?.sales) throw Error("Choose a ticket policy instead.");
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
type Stage = NonNullable<Office["updates"]>[number]["stage"];
function prepareMandate(l: League, o: Office) {
  // Short schedules have no distinct game 20 and midseason reviews.
  if ((l.config.officeVersion ?? 0) < 2 || l.config.games <= 40) return;
  const level = (salt: number) => 1 + Math.floor(trait(l.config.seed + "-" + l.user, salt) * 3);
  const owner = (o.owner ??= {
    patience: level(81),
    ambition: level(82),
    spending: level(83),
    involvement: level(84),
    priority: level(85) === 1 ? "Development" : "Results",
  });
  o.updates ??= [];
  const club = clubOf(l, l.user);
  if (!o.mandate || l.season >= o.mandate.start + o.mandate.years) {
    const rank = lastPlace(l);
    if (o.mandate && rank)
      club.plan =
        rank <= l.config.playoffClubs
          ? "Contending"
          : rank > l.clubs.length * 0.75
            ? "Rebuilding"
            : "Building";
    o.mandate = {
      start: l.season,
      years: owner.patience === 3 ? 3 : 2,
      plan: club.plan,
      choice: "Open",
      cost: owner.involvement + 1,
    };
  }
}
export function canAgree(l: League) {
  const o = l.office;
  return !!(
    o?.mandate?.choice === "Open" &&
    o.mandate.start === l.season &&
    o.goals.length &&
    (l.phase === "Training camp" || l.phase === "Regular season") &&
    !l.schedule.some((g) => g.result && !g.series && [g.home, g.away].includes(l.user))
  );
}
export function acceptMandate(l: League, counter: boolean) {
  if (!canAgree(l)) throw Error("The agreement is closed.");
  const n = structuredClone(l),
    o = n.office!,
    m = o.mandate!;
  m.choice = counter ? "Countered" : "Accepted";
  if (counter) {
    const next = counterGoal(n);
    if (!next) throw Error("No target can be adjusted.");
    o.trust = Math.max(0, o.trust - m.cost);
    o.goals = o.goals.map((g) => (g.kind === next.kind ? next : g));
  }
  tell(
    n,
    "Club",
    "Owner agreement",
    m.plan +
      " for " +
      m.years +
      " seasons. " +
      (counter
        ? "Adjusted target for " + m.cost + " trust. " + goalText(counterGoal(l)!) + "."
        : "The original targets stand."),
  );
  return n;
}
export function ownerUpdate(l: League, stage: Stage) {
  const o = l.office;
  if (
    !o?.updates ||
    !o.mandate ||
    !o.goals.length ||
    o.updates.some((r) => r.season === l.season && r.stage === stage)
  )
    return;
  if (o.mandate.choice === "Open") o.mandate.choice = "Accepted";
  const text = o.goals.map((g) => goalText(g) + " — " + goalNow(l, g).text).join(". ") + ".";
  o.updates.unshift({ stage, season: l.season, text });
  if (stage !== "Final")
    tell(l, "Club", "Owner review · " + stage, text + " Trust is settled after the final.");
}
export function reviewChange(l: League, g: Goal) {
  const o = officeOf(l),
    now = goalNow(l, g);
  if (!scored(l, g)) return 0;
  if (now.met) return g.worth;
  if (!o.owner) return -g.worth;
  const credit = goalCredit(l, g, now);
  const loss = g.worth * (1 - (o.owner.patience - 1) * 0.1);
  return Math.min(g.worth - 1, Math.round((g.worth + loss) * credit - loss));
}
function goalCredit(l: League, g: Goal, now: ReturnType<typeof goalNow>) {
  if (now.met) return 1;
  let credit = 0;
  switch (g.kind) {
    case "place":
      credit = now.value > 0 ? 1 - (now.value - g.target) / Math.max(3, l.clubs.length * 0.25) : 0;
      break;
    case "rounds":
      credit = goalNow(l, { ...g, kind: "playoffs", target: 1 }).met ? 0.5 : 0;
      break;
    case "playoffs":
      credit = 0;
      break;
    case "result":
    case "crowd":
      return 0;
    case "offence":
    case "defence":
      return now.value > 0 ? clamp(1 - Math.abs(g.target - now.value) / 0.4, 0, 1) : 0;
    case "wins":
      return clamp(1 - (g.target - now.value) / Math.max(2, l.config.games * 0.15), 0, 1);
    case "centres":
    case "defencemen":
      return now.value / g.target;
    case "usage":
      return now.value / usageTarget(l, g);
    case "young":
      credit = now.value / g.target;
      break;
  }
  return clamp(credit, 0, 1);
}
/** A final review locks in dollar amounts for the following season only.
 * Use the same close-finish scale as trust, before owner patience softens losses. */
export function staffReward(l: League) {
  const o = officeOf(l);
  if (!o.sales || !o.owner || !o.goals.length) return;

  const goals = o.goals.filter((g) => scored(l, g));
  const weight = goals.reduce((sum, g) => sum + g.worth, 0);
  if (!weight) return;
  const shares = o.goals.map((g) => (scored(l, g) ? g.worth * goalCredit(l, g, goalNow(l, g)) : 0));
  const score = shares.reduce((sum, v) => sum + v, 0);
  const amount = Math.floor(l.config.cap * 0.005 * (score / weight));
  // Round cumulative shares so the displayed contributions add up to the award.
  let total = 0,
    allocated = 0;
  const contributions = shares.map((v) => {
    total += v;
    const next = score ? Math.round((amount * total) / score) : 0;
    const part = next - allocated;
    allocated = next;
    return part;
  });
  return { amount, contributions };
}

export function earnedStaff(l: League) {
  const last = l.office?.reviews.find((r) => r.season === l.season - 1);
  const amount = last?.staffReward?.amount ?? 0;
  return l.office?.sales && Number.isSafeInteger(amount) && amount > 0 ? amount : 0;
}
export function usableStaff(l: League) {
  const o = l.office;
  if (!o?.sales) return 0;
  return Math.min(
    earnedStaff(l),
    Math.floor(l.config.cap * 0.005),
    Math.max(0, Math.floor(balance(o.book) / 4) - o.sales.approved),
  );
}
function scored(l: League, g: Goal) {
  return g.kind !== "result" && g.kind !== "crowd" && (g.kind !== "usage" || usageTarget(l, g) > 0);
}
function usageTarget(l: League, g: Goal) {
  const opportunities = l.config.games * (g.cohort?.length ?? 1);
  return Math.max(0, Math.round(g.target * (1 - (g.missed ?? 0) / opportunities)));
}

/** New targets are fixed at camp. Never assign a new task halfway through a saved season. */
export function hockeyOffice(l: League): League {
  const o = l.office;
  if (!o) return l;
  const goals = o.goals.filter((g) => g.kind !== "result" && g.kind !== "crowd");
  if (goals.length === o.goals.length && o.owner?.priority !== "Attendance") return l;
  const next = { ...o, goals };
  if (o.owner?.priority === "Attendance")
    next.owner = {
      ...o.owner,
      priority: o.mandate?.plan === "Rebuilding" ? "Development" : "Results",
    };
  if (goals.length !== o.goals.length) {
    if (o.updates)
      next.updates = o.updates.map((u) =>
        u.season === l.season
          ? { ...u, text: "Business targets retired. Only the original hockey goals count." }
          : u,
      );
    if (o.mandate?.choice === "Countered" && o.mandate.start === l.season) {
      next.trust = Math.min(100, o.trust + o.mandate.cost);
      next.mandate = { ...o.mandate, choice: "Accepted" };
    }
  }
  return { ...l, office: next };
}

export function vision(m: NonNullable<Office["mandate"]>) {
  return {
    Rebuilding: "Develop young players and climb the standings.",
    Building: "Build toward a playoff place by the final year.",
    Contending: "Return to the playoffs and compete for series wins.",
  }[m.plan];
}

function teamTarget(l: League, place: number): Goal {
  const last = l.history[0]?.standings;
  const own = last?.find((r) => r.clubId === l.user);
  const games = l.config.games;
  if (last && own && own.gp >= 40 && games >= 40 && last.every((r) => r.gp >= 40)) {
    const avg = last.reduce((sum, r) => sum + r.gf, 0) / last.reduce((sum, r) => sum + r.gp, 0);
    const attack = own.gf / own.gp,
      against = own.ga / own.gp;
    const weak = Math.max(avg - attack, against - avg);
    if (weak >= 0.15) {
      const offence = avg - attack >= against - avg;
      const from = offence ? attack : against;
      const change = Math.min(0.2, weak / 2);
      return {
        kind: offence ? "offence" : "defence",
        target: Math.round((from + (offence ? change : -change)) * 100) / 100,
        baseline: from,
        worth: 9,
      };
    }
  }
  const plan = l.office?.mandate?.plan;
  const rate =
    plan === "Rebuilding"
      ? 0.38
      : plan === "Contending"
        ? 0.55
        : clamp(0.58 - (0.2 * place) / l.clubs.length, 0.38, 0.55);
  return { kind: "wins", target: Math.max(1, Math.round(rate * games)), worth: 9 };
}

function usageGoal(l: League): Goal | undefined {
  const end = seasonDates(l.season).playoffs;
  const projected = (status: "club" | "minors") => {
    const active = roster(l, l.user, status)
      .filter((p) => available(l, p))
      .sort((a, b) => quality(b) - quality(a));
    return [
      ...active.filter((p) => ["C", "LW", "RW"].includes(p.position)).slice(0, 6),
      ...active.filter((p) => p.position.endsWith("D")).slice(0, 4),
    ];
  };
  const cohort = [...projected("club"), ...(l.affiliate.schedule.length ? projected("minors") : [])]
    .filter((p) => ageOn(p.birth, end) <= 22)
    .map((p) => p.id);
  if (!cohort.length) return;
  return {
    kind: "usage",
    target: Math.max(1, Math.round(l.config.games * Math.min(2, cohort.length * 0.4))),
    worth: l.office?.owner?.priority === "Development" ? 12 : 8,
    cohort,
    used: 0,
    missed: 0,
  };
}
function eased(g: Goal, l: League) {
  if (g.kind === "wins" || g.kind === "centres" || g.kind === "defencemen")
    return Math.max(1, g.target - Math.max(1, Math.round(l.config.games * 0.04)));
  if (g.kind === "offence" || g.kind === "defence")
    return Math.round((g.target + g.baseline!) * 50) / 100;
  return g.target;
}
export function counterGoal(l: League) {
  const g = l.office?.goals.find((g) =>
    ["wins", "offence", "defence", "centres", "defencemen"].includes(g.kind),
  );
  return g && eased(g, l) !== g.target ? { ...g, target: eased(g, l) } : undefined;
}

export function setGoals(l: League) {
  const o = (l.office ??= officeOf(l));
  const teams = activeRosters(l);
  const place =
    l.clubs
      .map((c) => ({ id: c.id, v: rosterStrength(teams.get(c.id)!) }))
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
  prepareMandate(l, o);
  if (o.owner && o.mandate) {
    const a = o.owner,
      m = o.mandate,
      year = l.season - m.start;
    const push =
      m.plan === "Contending" ||
      (m.plan === "Building" && (year === m.years - 1 || place <= spots));
    goals[0] = push
      ? {
          kind:
            m.plan === "Contending" && a.ambition === 3 && place <= spots / 2
              ? "rounds"
              : "playoffs",
          target: 1,
          worth: a.priority === "Results" ? 18 : 14,
        }
      : {
          kind: "place",
          target: Math.min(size - 1, Math.max(spots + 1, place + 2 - a.ambition - year)),
          worth: m.plan === "Rebuilding" ? 8 : 12,
        };
  }
  const secondary = depthGoal(l) ?? teamTarget(l, place);
  if (o.mandate?.choice === "Countered") secondary.target = eased(secondary, l);
  goals.push(secondary);
  const usage = usageGoal(l);
  if (usage) goals.push(usage);
  o.goals = goals;
  tell(
    l,
    "Club",
    "The owner's goals for the season",
    goals.map((g) => goalText(g)).join(". ") +
      "." +
      (canAgree(l) ? " Terms apply automatically. You can counter before the first game." : ""),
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
    case "wins":
      return "Win " + g.target + " regular-season games";
    case "offence":
      return "Score at least " + g.target.toFixed(2) + " goals per game";
    case "defence":
      return "Allow at most " + g.target.toFixed(2) + " goals per game";
    case "centres":
    case "defencemen":
      return (
        "Play " +
        (g.kind === "centres" ? "four centres" : "six defencemen") +
        " for 10+ minutes each in " +
        g.target +
        " games"
      );
    case "usage":
      return "Develop skaters aged 22 or younger over " + g.target + " combined appearances";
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
    case "wins": {
      const r = rows.find((r) => r.clubId === l.user)!;
      return make(
        r.w,
        r.w + (r.w === 1 ? " win in " : " wins in ") + r.gp + (r.gp === 1 ? " game" : " games"),
      );
    }
    case "centres":
    case "defencemen":
      return make(
        g.used ?? 0,
        (g.used ?? 0) + " games with full depth · Listed or alternate positions count",
      );
    case "usage": {
      const value = g.used ?? 0,
        target = usageTarget(l, g);
      if (!target) return { value, met: false, text: "Waived after injuries" };
      return {
        value,
        met: value >= target,
        text:
          value +
          " of " +
          target +
          " appearances (" +
          (g.farmUsed ?? 0) +
          " AHL)" +
          (target < g.target ? " after injury relief" : ""),
      };
    }
    case "offence":
    case "defence": {
      const r = rows.find((r) => r.clubId === l.user)!;
      const value = r.gp ? (g.kind === "offence" ? r.gf : r.ga) / r.gp : 0;
      return {
        value,
        met: !!r.gp && (g.kind === "offence" ? value >= g.target : value <= g.target),
        text:
          "Last year " +
          g.baseline!.toFixed(2) +
          (r.gp ? " · Now " + value.toFixed(2) : " · No games yet"),
      };
    }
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
  if (o.reviews.some((r) => r.season === l.season)) return;
  o.goals = o.goals.filter((g) => scored(l, g));
  const reward = staffReward(l);
  ownerUpdate(l, "Final");
  const goals = o.goals.map((g) => {
    const { met, text } = goalNow(l, g);
    return { ...g, met, text, ...(o.owner && { change: reviewChange(l, g) }) };
  });
  let trust = before + goals.reduce((n, g) => n + (g.change ?? (g.met ? g.worth : -g.worth)), 0);
  if (champion === l.user) trust += 20;
  const { cap } = l.config,
    now = balance(o.book);
  let settled = "";
  const last = lastPlace(l),
    place = standings(l).findIndex((r) => r.clubId === l.user) + 1;
  const played = l.series.some((s) => s.clubs.includes(l.user));
  if (!o.owner && last && !played && place - last >= 3) {
    trust -= fallCost;
    settled = ` The club fell from ${ordinal(last)} to ${ordinal(place)}, which cost ${fallCost} trust.`;
  }
  if (now < 0) {
    o.book.in.owner = -now;
  } else if (now > cap * economy.most) {
    o.book.out.payout = Math.round(now - cap * economy.most);
  }
  // A season only partly on the books is settled, but nothing was asked of it.
  o.trust = goals.length || champion === l.user ? Math.round(clamp(trust, 0, 100)) : before;
  o.goals = [];
  o.reviews.unshift({
    season: l.season,
    goals,
    ...(reward && { staffReward: reward }),
    trust: o.trust,
    champion: champion === l.user,
  });
  if (reward) settled += ` Goals earned ${money(reward.amount)} in staff spending at next camp.`;
  const met = goals.filter((g) => g.met).length;
  tell(
    l,
    "Club",
    "The owner looks back on the season",
    (goals.length ? `${met} of ${goals.length} goals met.` : "No goals were set for this season.") +
      `${settled} Trust went from ${before} to ${o.trust}. See Owner for the current staff budget.`,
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
  openSales(l);
  setGoals(l);
}
/** The first day of a career. One that is already under way gets its goals at the next camp. */
export function openOffice(l: League) {
  if (l.office) return;
  l.office = officeOf(l);
  openSales(l);
  if (l.phase === "Training camp" || (l.phase === "Regular season" && payDays(l).day <= 1)) {
    delete l.office.book.since;
    setGoals(l);
  }
}
/** What the owner lets the club spend on staff in a season */
const baseBudget = (l: League) =>
  Math.round(
    (l.config.cap *
      (0.03 + officeOf(l).trust * 0.0005 + ((l.office?.owner?.spending ?? 2) - 2) * 0.005)) /
      50_000,
  ) * 50_000;
export function staffBudget(l: League) {
  const limit =
    Math.max(baseBudget(l), l.office?.sales?.protectedStaff ?? 0) +
    usableStaff(l) +
    (l.office?.sales?.approved ?? 0);
  // Reserve changes after signing cannot cancel a contract.
  return earnedStaff(l) > 0 ? Math.max(limit, wages(l).staff) : limit;
}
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
