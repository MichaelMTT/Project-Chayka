import { archiveCollege } from "./collegeHistory.mts";
import { incomingOfferPriority, permitsInquiry } from "./incomingOfferPriority.mts";
import { closeOffers, repeatedProposal } from "./offerCooldown.mts";
import { logTradeAssets } from "./transactions.mts";
import { interruptLetter } from "./leaders.mts";
import { qualityOf } from "../../engine/curve.mts";
import { proKnowledge } from "./proKnowledge.mts";
import { fixedEntryYears, worldEntry } from "./worldEntry.mts";
import { deadlineChances } from "./deadline.mts";
import { capForecast } from "./salaryCap.mts";
import { draftEvidence, firstRoundCost, pickCredits } from "./pickMarket.mts";
import { neutralPicks, roundValue } from "./pickProjection.mts";
import {
  careerGames,
  contractSeason,
  pendingEntry,
  daysBetween,
  endsIn,
  yearsLeft,
  available,
  ageOf,
  clamp,
  clubName,
  clubOf,
  group,
  healthy,
  hit,
  logPlayers,
  dollars,
  money,
  onReserve,
  onWaivers,
  overall,
  pick,
  roll,
  roster,
  shortDate,
  addDays,
  tell,
  quality,
  promise,
} from "./core.mts";
import { lockedPicks, pickLabel, unlockedPicks } from "./draftInventory.mts";
export { draftInventory, lockedPicks, pickLabel, pickLocks } from "./draftInventory.mts";
import { extra } from "./abilities.mts";
import { noteTalks, swayOn } from "./agents.mts";
import { offersTo, recordOffer } from "./offers.mts";
import { recordTrade } from "./pastTrades.mts";
import {
  activeClause,
  cannotMoveDown,
  clauseNames,
  clauseStops,
  clauseText,
  makeClause,
  usualClause,
  willing,
} from "./clauses.mts";
import { feelTrade, recentlyTraded } from "./friends.mts";
import { awardsOf, form, service, titles, trait } from "./form.mts";
import { newStart } from "./morale.mts";
import { isShopped, rumorRules } from "./rumors.mts";
import {
  addCondition,
  badTerms,
  chance,
  laterPick,
  termChoices,
  termsText,
} from "./conditions.mts";
import { seasonDates, worth } from "./create.mts";
import { gained, perCap, ratingOnly, strength } from "./lift.mts";
import { repairLines } from "./lines.mts";
import { outcome, pointsOf } from "./eras.mts";
import {
  answer,
  clauseValue,
  failure,
  lowball,
  offerWorth,
  salaryFor,
  stance,
  type Bounds,
  type Lean,
  type Terms,
} from "./negotiate.mts";
import type { Bid, Deal, League, Pick, Player } from "./types.mts";
import { letDown, makePromise, promiseKinds } from "./promises.mts";
import { appeal, leaning, promiseWorth, termShift, wantsOf, weightOf } from "./wants.mts";
import { rated, wishYears } from "./scale.mts";

/** Every action takes a career and returns a changed copy, or throws the reason it is not allowed. */
const change = (l: League, edit: (next: League) => void) => {
  const next = structuredClone(l);
  edit(next);
  return next;
};

// Salary cap
/** The most a player in the minors takes off the cap */
export const buried = 1_150_000;
// Preserve the legacy deduction where the actual structure is unknown.
// Explicit terms model flat annual pay, without guarantees or bonuses.
function loanCharge(l: League, net: number, pay: { minorSalary?: number; oneWay?: true }) {
  if (!pay.oneWay && pay.minorSalary === undefined) return Math.max(0, net - buried);
  const limit = l.config.nhlRules ? l.config.minimum + 375_000 : buried;
  return Math.max(0, Math.min(net, pay.minorSalary ?? net) - limit);
}
function affiliateHit(l: League, p: Player, offset = 0) {
  const c = p.contract;
  if (!c) return 0;
  const pay = offset < c.years ? c : c.next;
  return pay ? loanCharge(l, offset ? laterHit(p, offset) : hit(p), pay) : 0;
}
export const recallCost = (l: League, p: Player) => hit(p) - affiliateHit(l, p);
export function payroll(l: League, clubId: string) {
  const waived = new Set(l.waivers.map((w) => w.playerId)),
    away = addDays(l.date, 24),
    reserve = addDays(l.date, 7);
  let base = 0,
    stash = 0,
    retained = 0,
    relief = 0,
    // A signed offer sheet reserves an incoming player. An arbitration case
    // already belongs to this club through the player's retained rights.
    reserveCount = l.sheets.filter((s) => s.to === clubId).length,
    contracts = reserveCount + l.hearings.filter((h) => h.clubId === clubId).length,
    count = 0;
  // Called for every club every day, so everything comes from one pass.
  for (const id in l.players) {
    const p = l.players[id];
    if (p.contract?.retained && !pendingEntry(l, p))
      for (const r of p.contract.retained) if (r.clubId === clubId) retained += r.amount;
    if (p.clubId !== clubId) continue;
    if (p.contract || p.status === "rights") reserveCount++;
    if (p.contract) contracts++;
    // Reserve a signing slot immediately, but no charge against the outgoing season.
    if (pendingEntry(l, p)) {
      if (p.status === "club" && !waived.has(id)) count++;
      continue;
    }
    // A pending non-roster designation frees a spot, but isn't a loan (CBA 16.13(b)).
    // Older leagues keep their original assignment timing.
    const pending = waived.has(id);
    if (p.status === "club" && (!pending || l.config.nhlRules)) {
      base += hit(p);
      if (!pending && (!p.injury || p.injury.until < reserve)) count++;
      // Long-term injuries give relief once the player is out for 24 more days.
      if (p.injury && p.injury.until > away) relief += hit(p);
    } else if (p.status === "club" || p.status === "minors") stash += affiliateHit(l, p);
  }
  const dead = l.dead.reduce((n, d) => n + (d.clubId === clubId ? d.amount : 0), 0);
  const openingAdjustment =
    contractSeason(l) === l.config.startYear ? (clubOf(l, clubId)?.openingAdjustment ?? 0) : 0;
  const used = base + stash + dead + retained - relief + openingAdjustment;
  return {
    contracts,
    reserveCount,
    floorShortfall: Math.max(0, l.config.floor - used - (l.config.nhlRules ? relief : 0)),
    active: base,
    minors: stash,
    dead,
    retained,
    relief,
    openingAdjustment,
    used,
    space: l.config.cap - used,
    count,
    staff: l.staff.reduce((n, s) => n + (s.clubId === clubId ? s.salary : 0), 0),
  };
}
/** How many players a club needs at each position to dress a team */
export const dressed = { G: 2, D: 6, C: 4, W: 8 } as const;
/** Forwards count together, because a centre can play on the wing. Three centres are the least. */
export type Kind = "G" | "D" | "F" | "C";
const least = { G: 2, D: 6, F: 12, C: 3 } as const;
export const kindOf = (p: Player): "G" | "D" | "F" => {
  const g = group(p.position);
  return g === "G" || g === "D" ? g : "F";
};
const centre = (p: Player) => p.position === "C";
export function lineupVacancies(signed: Player[]) {
  const count = (kind: "G" | "D" | "F") => signed.filter((p) => kindOf(p) === kind).length;
  // A missing centre can fill a vacant forward spot at the same time.
  return (
    Math.max(0, least.G - count("G")) +
    Math.max(0, least.D - count("D")) +
    Math.max(0, least.F - count("F"), least.C - signed.filter(centre).length)
  );
}

/** Where these players are too few to dress a team, or null */
export function shortOf(fit: Player[]): Kind | null {
  for (const kind of ["G", "D"] as const)
    if (fit.filter((p) => kindOf(p) === kind).length < least[kind]) return kind;
  if (fit.filter(centre).length < least.C) return "C";
  return fit.filter((p) => kindOf(p) === "F").length < least.F ? "F" : null;
}
/** Those a club can do without at their position, never the ones it would dress. */
export function surplus(fit: Player[]): Player[] {
  const best = [...fit].sort((a, b) => quality(b) - quality(a));
  const centres = best.filter(centre).slice(0, least.C),
    stay = new Set([
      ...(["G", "D"] as const).flatMap((k) =>
        best.filter((p) => kindOf(p) === k).slice(0, least[k]),
      ),
      ...centres,
      ...best
        .filter((p) => kindOf(p) === "F" && !centres.includes(p))
        .slice(0, least.F - centres.length),
    ]);
  return best.filter((p) => !stay.has(p));
}
/**
 * Players past the roster limit who can be sent down. A club with many short injuries may go over the
 * limit, because everyone who is left has to play.
 */
export function spare(l: League, clubId: string) {
  // Article 16.4(a): expansion starts on the deadline date. This only
  // removes a mandatory cut. Payroll and game eligibility still apply.
  if (
    l.config.nhlRules &&
    !l.level &&
    (l.phase === "Playoffs" ||
      (l.phase === "Regular season" && l.date >= seasonDates(l.season).deadline))
  )
    return 0;
  const over = payroll(l, clubId).count - l.config.roster;
  if (over <= 0) return 0;
  return Math.min(over, surplus(roster(l, clubId).filter((p) => available(l, p))).length);
}
/** Salary a club still pays for players it traded away */
export const keptBy = (l: League, clubId: string) =>
  Object.values(l.players).flatMap((p) =>
    (p.contract?.retained ?? [])
      .filter((r) => r.clubId === clubId)
      .map((r) => ({ playerId: p.id, ...r })),
  );
export const retainLimit = { share: 0.5, contracts: 3, perPlayer: 2, cap: 0.15 };
const kept = (p: Player, share: number) => Math.round((hit(p) * share) / 1000) * 1000;
/** What one player costs his club in a later season, with a signed extension counted. */
const laterHit = (p: Player, ahead: number) => {
  const c = p.contract!;
  if (c.years > ahead)
    return (
      c.salary - (c.retained ?? []).filter((r) => r.years > ahead).reduce((n, r) => n + r.amount, 0)
    );
  return c.next && c.years + c.next.years > ahead ? c.next.salary : 0;
};
/** Today's payroll, then signed commitments assuming the same affiliate assignments. */
export function committed(l: League, clubId: string, ahead: number) {
  if (ahead === 0) return payroll(l, clubId).used;
  return signedPayroll(l, clubId, ahead);
}
// Collect lineup coverage in the same pass when pricing a trade. Avoid
// constructing a separate retained-contract list for every counteroffer.
export function signedPayroll(l: League, clubId: string, ahead: number, signed?: Player[]) {
  let total = 0;
  for (const id in l.players) {
    const p = l.players[id];
    if (!p.contract) continue;
    const offset = ahead - Number(pendingEntry(l, p));
    if (p.contract.retained)
      for (const r of p.contract.retained)
        if (r.clubId === clubId && r.years > offset) total += r.amount;
    if (p.clubId !== clubId) continue;
    if (p.status === "club") {
      total += laterHit(p, offset);
      if (signed && yearsLeft(p) > offset) signed.push(p);
    } else if (p.status === "minors") total += affiliateHit(l, p, offset);
  }
  return (
    total +
    l.dead.filter((d) => d.clubId === clubId && d.years > ahead).reduce((n, d) => n + d.amount, 0)
  );
}

export const restricted = (l: League, p: Player) => ageOf(l, p) < 27;

export const entryDeal = (p: Player, l?: League) =>
  !!(l ? fixedEntryYears(l, p) : worldEntry(p)) ||
  (p.status === "rights" && !!p.drafted && !p.firstDeal && !p.career.length && !p.minors?.length);
export const offerLimit = (l: League, p: Player) =>
  fixedEntryYears(l, p) ? Math.min(maxSalary(l), l.config.minimum + 175000) : maxSalary(l);
function entryTerms(l: League, p: Player, terms: Terms): Terms {
  const years = fixedEntryYears(l, p);
  if (!years) return terms;
  return {
    salary: Math.min(terms.salary, offerLimit(l, p)),
    years,
    twoWay: true,
    minorSalary: terms.minorSalary,
  };
}

// Contract talks
export type Ask = {
  salary: number;
  years: number;
  lean?: Lean;
  reason: string;
  /** What moves the price away from the rating alone, as shares of it */
  parts: { label: string; by: number }[];
};
/** Everything besides the rating that changes what a player asks a club for */
function priceParts(l: League, p: Player, clubId: string, own: boolean) {
  const parts: Ask["parts"] = [];
  const add = (label: string, by: number) =>
    void (Math.abs(by) >= 0.005 && parts.push({ label, by }));
  const age = ageOf(l, p),
    club = clubOf(l, clubId),
    mood = p.morale ?? 60;
  const gift = clamp(extra(p) * 0.075, -0.12, 0.2);
  add(gift > 0 ? "Special abilities" : "Few special abilities for the rating", gift);
  const shape = form(l, p);
  if (Math.abs(shape) > 0.4) add(shape > 0 ? "Strong season" : "Poor season", shape * 0.05);
  const won = awardsOf(l, p.id);
  if (won.length)
    add(
      won.length > 1 ? "Recent awards" : `Award: ${won[0].name}`,
      Math.min(0.15, won.length * 0.06),
    );
  // How much loyalty counts differs between players.
  const heart = 0.5 + trait(p.id, 33);
  if (own) {
    const years = service(p);
    if (years >= 4 && mood >= 58) add("Loyal to the club", -Math.min(0.07, years * 0.012) * heart);
    if (mood < 48) add("Unhappy with the club", (48 - mood) * 0.008);
  } else add("Open to every club", 0.05);
  if (letDown(l, p, clubId)) add("You broke a promise", 0.1);
  for (const x of appeal(l, p, clubId)) add(x.label, x.by);
  // Those who put winning first have looked at the standings already.
  if (!weightOf(wantsOf(l, p), "winning")) {
    if (age >= 31 && club.plan === "Contending" && !titles(l, p))
      add("Chance to win a championship", -0.07);
    if (age > 28 && club.plan === "Rebuilding") add("The club is rebuilding", 0.08);
  }
  return parts;
}
export const maxTerm = (l: League, p: Player, clubId: string) =>
  !l.config.nhlRules ? 8 : p.clubId === clubId ? 7 : 6;
/** The highest salary a contract may have: 20% of the cap */
export const maxSalary = (l: League) => Math.floor((l.config.cap * 0.2) / 25000) * 25000;
export const sheetTerm = (l: League) => (l.config.nhlRules ? 6 : 7);

export function asks(l: League, p: Player, clubId: string): Ask {
  const age = ageOf(l, p),
    own = p.clubId === clubId;
  const ovr = quality(p) + (age < 25 ? Math.min(3, (promise(p) - quality(p)) * 0.35) : 0);
  const parts = entryDeal(p, l) ? [] : priceParts(l, p, clubId, own);
  let salary = worth(ovr, l.config) * (1 + parts.reduce((n, x) => n + x.by, 0));
  if (entryDeal(p, l))
    return {
      salary: Math.min(
        offerLimit(l, p),
        Math.max(l.config.minimum, Math.round((l.config.cap * 0.0095) / 25000) * 25000),
      ),
      years: fixedEntryYears(l, p) || 3,
      reason: "Entry-level contract",
      parts,
    };
  // Good players want long deals, but few run past the age of 37.
  const wish = wishYears(ovr) + termShift(l, p);
  const years = clamp(Math.min(wish, age < 24 ? 3 : 8, 38 - age), 1, maxTerm(l, p, clubId));
  // Discount the legal opening ask, including growth. Otherwise stars over
  // the individual maximum never see a change in the price a team can offer.
  salary = Math.min(
    maxSalary(l),
    salary * (1 + ((l.config.capGrowth ?? 0) / 100) * (years - 1) * 0.3),
  );
  // A late depth signing can be a bargain. A regular taking a multi-year deal
  // prices seasons beyond this market and can afford to wait for another club.
  if (p.status === "free") {
    const opened = seasonDates(l.phase === "Free agency" ? l.season : l.season - 1).market;
    const weeks = Math.max(0, daysBetween(opened, l.date) / 7);
    const floor = quality(p) >= rated.regular ? (years >= 3 ? 0.93 : 0.82) : 0.4;
    const late = 1 - (1 - floor) * clamp((weeks - 2 / 3) / 13, 0, 1);
    salary *= late;
    if (late < 1) parts.push({ label: "Still unsigned", by: late - 1 });
  }
  return {
    salary: clamp(Math.round(salary / 25000) * 25000, l.config.minimum, maxSalary(l)),
    years,
    lean: {
      ...leaning(l, p),
      // Only the user makes promises.
      ...(clubId === l.user && { promises: promiseWorth(l, p, clubId) }),
    },
    reason: own
      ? restricted(l, p)
        ? "Restricted free agent when this deal ends"
        : "Can leave when this deal ends"
      : "Free agent",
    parts,
  };
}
/** What a player asks the user for in negotiations, where the agent's view of the club counts too */
function asksUser(l: League, p: Player): Ask {
  const ask = asks(l, p, l.user),
    { by } = entryDeal(p, l) ? { by: 0 } : swayOn(l, p);
  if (!by) return ask;
  return {
    ...ask,
    salary: clamp(
      Math.round((ask.salary * (1 + by)) / 25000) * 25000,
      l.config.minimum,
      maxSalary(l),
    ),
    parts: [
      ...ask.parts,
      { label: by < 0 ? "The agent trusts you" : "The agent distrusts you", by },
    ],
  };
}
export type Reply = {
  answer: "accept" | "counter" | "reject";
  text: string;
  ask: Ask;
  /** Terms the player would sign today. Lower offers can still move them. */
  options?: Terms[];
};
/** How an offer compares with the price alone. Offer sheets and forecasts use it. */
export function interest(l: League, p: Player, clubId: string, offer: Terms) {
  const ask = asks(l, p, clubId);
  return { ask, score: offerWorth(ask, offer, entryDeal(p, l)) };
}
/** Another club's offer to a free agent the user negotiates with */
export const bidFor = (l: League, playerId: string) => l.bids?.find((b) => b.playerId === playerId);
/** What a player thinks of an offer by a club, whichever club it is */
const scoreOf = (l: League, p: Player, b: Bid) =>
  offerWorth(asks(l, p, b.clubId), b, entryDeal(p, l));
/** The user has to beat another club's offer, and nobody can ask for more than the highest salary. */
function boundsFor(l: League, p: Player, ask: Ask): Bounds {
  const bid = bidFor(l, p.id);
  return {
    ...(bid && { rival: scoreOf(l, p, bid) + 0.01 }),
    most: offerLimit(l, p) / ask.salary,
    rounds: entryDeal(p, l) ? 0 : swayOn(l, p).rounds,
  };
}
/** What the player asks the user for now, and how an offer compares with it. */
export function talksWith(l: League, p: Player, offer?: Terms) {
  const ask = asksUser(l, p),
    entry = entryDeal(p, l),
    s = stance(p, l.talks[p.id], entry, boundsFor(l, p, ask));
  const demand: Terms = {
    salary: clamp(
      salaryFor(ask, s.demand, ask.years, undefined, entry),
      l.config.minimum,
      offerLimit(l, p),
    ),
    years: ask.years,
  };
  const value = offer ? offerWorth(ask, offer, entry) : s.demand,
    gap = s.demand - value,
    insult = value < s.reserve - lowball;
  const mood = gap <= 0.005 ? "yes" : insult ? "insult" : gap <= 0.08 ? "close" : "talks";
  /** Sending this offer would end negotiations */
  const ends = mood !== "yes" && s.patience <= (insult ? 2 : 1);
  return { ...s, ask, demand, gap, ends, mood: mood as "yes" | "close" | "talks" | "insult" };
}
export const contractLimit = 50;
export const reserveLimit = 90;
/** For an incoming player only. Signing a player already on the list uses no new place. */
export function reserveListBlock(l: League, cap: Payroll, pending = 0) {
  return l.config.nhlRules && cap.reserveCount + pending >= reserveLimit
    ? "The reserve list is full at 90 players, including unsigned rights. Move a player or rights first."
    : null;
}
export const fullBook = (l: League, id: string) =>
  !!l.config.nhlRules && payroll(l, id).contracts >= contractLimit;

/** Simulation policy for new AHL offers only. NHL assignments can exceed the depth target. */
export const affiliateTarget = 30;
export function affiliatePayroll(l: League, id = l.user) {
  let loans = 0,
    contracts = 0,
    pay = 0,
    undisclosed = 0;
  for (const p of Object.values(l.players)) {
    if (p.status === "minors" && p.clubId === id) loans++;
    if (p.ahlDeal?.clubId !== id) continue;
    contracts++;
    if (p.ahlDeal.salary === undefined) undisclosed++;
    else pay += p.ahlDeal.salary;
  }
  return {
    loans,
    contracts,
    pay,
    undisclosed,
    open: Math.max(0, affiliateTarget - loans - contracts),
  };
}
// Fictional depth players only. A rate here is a simulated offer, never an imported salary.
export function ahlQuote(l: League, p: Player) {
  if (
    l.level ||
    !["Training camp", "Regular season", "Free agency"].includes(l.phase) ||
    p.status !== "free" ||
    p.real ||
    p.ahlDeal ||
    p.contract ||
    p.clubId ||
    p.abroad ||
    !available(l, p) ||
    ageOf(l, p) < 21 ||
    overall(p) > 71 ||
    quality(p) >= rated.regular ||
    l.bids?.some((b) => b.playerId === p.id) ||
    l.hearings.some((h) => h.playerId === p.id) ||
    l.sheets.some((s) => s.playerId === p.id) ||
    l.talks[p.id]
  )
    return null;
  return 80000 + 5000 * clamp(overall(p) - 60, 0, 15);
}
export function signAffiliate(l: League, playerId: string) {
  const p = l.players[playerId];
  const salary = p && ahlQuote(l, p);
  if (!salary) throw Error("This player is unavailable for an AHL contract.");
  if (!affiliatePayroll(l).open) throw Error("The affiliate depth target is full.");
  return change(l, (n) => {
    const q = n.players[playerId];
    if (q.collegePath) q.collegePath.left ??= n.date;
    q.ahlDeal = { clubId: n.user, salary, through: contractSeason(n) };
    q.status = "affiliate";
    logPlayers(
      n,
      q,
      "Signing",
      q.name + ", AHL contract at " + dollars(salary) + " for the season",
      n.user,
    );
  });
}
export const seekingNhl = (p: Player) => p.status === "free" || p.status === "affiliate";
export function canTalk(l: League, p: Player, clubId: string): string | null {
  if (p.ahlDeal && (l.level || !available(l, p) || ageOf(l, p) < 18))
    return "An NHL signing requires an available player.";
  if (p.status === "retired" || p.status === "pool") return "This player cannot sign.";
  if (p.clubId && p.clubId !== clubId)
    return p.status === "rights"
      ? "Another club holds this player's rights."
      : "This player is under contract with another club.";
  if (l.sheets.some((s) => s.playerId === p.id)) return "The player has signed an offer sheet.";
  if (l.hearings.some((h) => h.playerId === p.id && h.award))
    return "The arbitrator has decided this contract.";
  if (!p.contract && l.config.nhlRules) {
    const cap = payroll(l, clubId);
    if (!l.hearings.some((h) => h.playerId === p.id) && cap.contracts >= contractLimit)
      return "The limit is 50 contracts. Move a contract first.";
    const block = !p.clubId && reserveListBlock(l, cap);
    if (block) return block;
  }
  if (p.clubId === clubId && p.contract && p.request)
    return "The player has asked for a trade and will not talk about a new contract.";
  if (p.clubId === clubId && p.contract?.next) return "The next contract is already signed.";
  if (p.clubId === clubId && p.contract && p.contract.years > 1)
    return "Extensions open in the last season of a contract.";
  if ((l.talks[p.id]?.until ?? "") > l.date)
    return `Talks are off until ${shortDate(l.talks[p.id].until)}.`;
  return null;
}
/** A pay structure is separate from a roster move or waiver clearance. */
export const twoWayEligible = (l: League, p: Player) =>
  entryDeal(p, l) ||
  (p.status === "rights" && p.clubId === l.user && !p.contract) ||
  (p.clubId === l.user && !!p.contract && p.contract.years === 1 && !p.contract.next) ||
  (seekingNhl(p) && !p.clubId && healthy(l, p) && !p.suspension && ageOf(l, p) >= 18);
/** Direct AHL placement on signing, separate from a later NHL send-down. */
export function affiliateSigningBlock(l: League, p: Player, salary: number, minorSalary: number) {
  if (!seekingNhl(p) || p.clubId || !available(l, p) || !twoWayEligible(l, p))
    return "Direct AHL signing requires an eligible free agent.";
  if (p.ahlDeal && p.real && !p.firstDeal && l.config.nhlRules)
    return "Waiver history is unavailable. Sign to the NHL roster first.";
  const cap = payroll(l, l.user);
  if (l.config.nhlRules && cap.contracts >= contractLimit)
    return "The limit is 50 contracts. Move a contract first.";
  const block = reserveListBlock(l, cap);
  if (block) return block;
  if (
    l.config.nhlRules &&
    needsWaivers(l, { ...p, firstDeal: p.firstDeal ?? firstDealAt(p, contractSeason(l)) })
  )
    return "This player requires waivers. Sign to the NHL roster first to consider assignment.";
  if (loanCharge(l, salary, { minorSalary }) > cap.space)
    return "Clear cap space for the AHL assignment charge.";
  return null;
}
export const affiliateSalary = (salary: number) => Math.round(salary * 0.25);
// Game floor in USD. Entry-level ceilings follow Article 9.4 by draft class.
export const affiliateMinimum = 60_000;
export function affiliateMaximum(p: Player, salary: number, l?: League) {
  const draft = p.drafted?.year ?? 2026;
  const limit =
    draft <= 2021
      ? 80_000
      : draft <= 2023
        ? 82_500
        : draft <= 2025
          ? 85_000
          : draft <= 2027
            ? 87_500
            : draft <= 2029
              ? 90_000
              : 92_500;
  return Math.min(salary - 1, entryDeal(p, l) ? limit : Infinity);
}
function payTerms(l: League, p: Player, offer: Terms): { minorSalary?: number; oneWay?: true } {
  const entry = entryDeal(p, l);
  if (
    offer.twoWay !== undefined &&
    (typeof offer.twoWay !== "boolean" || !Number.isSafeInteger(offer.salary))
  )
    throw Error("Choose a contract type.");
  if (entry && offer.twoWay === false) throw Error("Entry contracts are two-way.");
  if (!entry && !offer.twoWay) {
    if (offer.minorSalary !== undefined) throw Error("Choose two-way to set affiliate pay.");
    return offer.twoWay === false ? { oneWay: true } : {};
  }
  const max = affiliateMaximum(p, offer.salary, l);
  const minorSalary =
    offer.minorSalary === undefined
      ? entry
        ? max
        : Math.max(affiliateMinimum, affiliateSalary(offer.salary))
      : offer.minorSalary;
  if (!Number.isSafeInteger(minorSalary) || minorSalary < affiliateMinimum || minorSalary > max)
    throw Error(
      "AHL salary must be between " + dollars(affiliateMinimum) + " and " + dollars(max) + ".",
    );
  return { minorSalary };
}
export function payText(t: { minorSalary?: number; oneWay?: true }) {
  return t.minorSalary ? "two-way, " + dollars(t.minorSalary) + " AHL" : t.oneWay ? "one-way" : "";
}

function counterSalary(
  l: League,
  ask: Ask,
  at: number,
  years: number,
  clause: Terms["clause"],
  entry: boolean,
  vow: Terms["promise"],
  minorSalary?: number,
) {
  return Math.max(
    l.config.minimum,
    (minorSalary ?? 0) + 1,
    salaryFor(ask, at, years, clause, entry, vow, minorSalary),
  );
}

/** Reopen today's extension only. A historical offer is never authorization to sign. */
export function extensionCounter(l: League, p: Player): Reply | null {
  const talk = l.talks[p.id];
  if (
    !p.contract ||
    p.clubId !== l.user ||
    talk?.on !== l.date ||
    !talk.at ||
    !talk.rounds ||
    !talk.patience ||
    canTalk(l, p, l.user)
  )
    return null;
  const last = offersTo(l, p.id)[0];
  if (
    !last?.want ||
    last.date !== talk.on ||
    (last.answer !== "counter" && last.answer !== "insult") ||
    (last.promise && !promiseKinds(p).includes(last.promise))
  )
    return null;
  const { minorSalary, promise, clause, want } = last;
  if (
    minorSalary &&
    (promise ||
      clause ||
      !twoWayEligible(l, p) ||
      minorSalary < affiliateMinimum ||
      minorSalary > affiliateMaximum(p, want.salary, l))
  )
    return null;
  const primary: Terms = {
    salary: want.salary,
    years: want.years,
    ...(minorSalary
      ? { twoWay: true, minorSalary, assign: false }
      : last.oneWay
        ? { twoWay: false }
        : {}),
    ...(promise && { promise }),
  };
  const { ask, mood } = talksWith(l, p, primary);
  if (
    mood !== "yes" ||
    want.years !== ask.years ||
    want.years > maxTerm(l, p, l.user) ||
    !Number.isSafeInteger(want.salary) ||
    want.salary < l.config.minimum ||
    want.salary > offerLimit(l, p)
  )
    return null;
  const options = [primary];
  // Only the primary price was recorded. Reprice the alternate term against the live stance.
  if ((last.years !== ask.years || clause) && last.years <= maxTerm(l, p, l.user)) {
    const salary = counterSalary(l, ask, talk.at, last.years, clause, false, promise, minorSalary);
    const alt = { ...primary, years: last.years, salary, ...(clause && { clause }) };
    if (salary <= offerLimit(l, p) && talksWith(l, p, alt).mood === "yes") options.push(alt);
  }
  return {
    answer: "counter",
    ask,
    options,
    text: p.name + "'s counteroffer is still available today.",
  };
}

// Shared read-only checks. Stop before pricing or answering the proposal.
export function validateOffer(l: League, playerId: string, offer: Terms) {
  const clubId = l.user,
    p = l.players[playerId];
  const stop = canTalk(l, p, clubId);
  if (stop) throw Error(stop);
  if (
    p.worldOrigin?.league === "NCAA" &&
    p.status === "rights" &&
    l.season === 2026 &&
    (l.date < "2026-09-16" || (l.date >= "2027-03-01" && l.date < "2027-07-01"))
  )
    throw Error("The opening college signing window has closed.");
  if (!Number.isInteger(offer.years) || offer.years < 1 || offer.years > maxTerm(l, p, clubId))
    throw Error(`A contract runs from 1 to ${maxTerm(l, p, clubId)} years.`);
  if (!Number.isFinite(offer.salary) || offer.salary < l.config.minimum)
    throw Error(`The minimum salary is ${money(l.config.minimum)}.`);
  if (offer.salary > l.config.cap * 0.2)
    throw Error(`One player cannot earn more than 20% of the cap, ${money(l.config.cap * 0.2)}.`);
  if (offer.clause && !(offer.clause in clauseValue)) throw Error("Choose a clause.");
  const entry = entryDeal(p, l),
    extension = p.clubId === clubId && !!p.contract;
  const term = fixedEntryYears(l, p);
  if (term && (term !== offer.years || offer.salary > offerLimit(l, p)))
    throw Error(
      "This entry deal requires " +
        term +
        " year(s) at up to " +
        money(offerLimit(l, p)) +
        " per year.",
    );
  if (entry && offer.clause) throw Error("An entry-level contract has no clauses.");
  if (offer.promise && (entry || !promiseKinds(p).includes(offer.promise)))
    throw Error("That cannot be promised to this player.");
  const cap = payroll(l, clubId);
  const pay = payTerms(l, p, offer);
  // Keep the earlier shorthand for callers that did not specify an affiliate rate or destination.
  const assign =
    offer.assign ?? (!!offer.twoWay && !extension && !entry && offer.minorSalary === undefined);
  if (offer.twoWay && (!twoWayEligible(l, p) || offer.promise || offer.clause))
    throw Error("Two-way terms require an eligible player without a promise or clause.");
  if (typeof assign !== "boolean" || (assign && (!offer.twoWay || extension || entry)))
    throw Error("Choose an eligible free agent for assignment.");
  if (assign) {
    const block = affiliateSigningBlock(l, p, offer.salary, pay.minorSalary!);
    if (block) throw Error(block);
  } else if (!extension && !entry) {
    if (offer.salary > cap.space)
      throw Error(`That is ${money(offer.salary - cap.space)} over your cap space.`);
    if (cap.count >= l.config.roster)
      throw Error("Your roster is full. Send someone down or make a trade first.");
  }
  return { pay, assign, entry, extension };
}

export function offerContract(
  l: League,
  playerId: string,
  offer: Terms,
): { league: League; reply: Reply } {
  const clubId = l.user,
    p = l.players[playerId];
  const { pay, assign, entry, extension } = validateOffer(l, playerId, offer);
  const ask = asksUser(l, p);
  const r = answer(
    p,
    l.talks[playerId],
    offerWorth(ask, offer, entry),
    entry,
    boundsFor(l, p, ask),
  );
  const said = {
    ...pay,
    salary: offer.salary,
    years: offer.years,
    ...(offer.clause && { clause: offer.clause }),
    ...(offer.promise && { promise: offer.promise }),
  };
  if (r.accept)
    return {
      league: change(l, (n) => {
        // An accepted NHL offer replaces the AHL deal atomically. Counters leave it intact.
        const unknownWaivers = p.ahlDeal && p.real && !p.firstDeal;
        if (n.players[playerId].ahlDeal) {
          delete n.players[playerId].ahlDeal;
          n.players[playerId].status = "free";
        }
        sign(n, n.players[playerId], clubId, { ...offer, assign }, extension);
        // An imported veteran may have earlier NHL service. Keep the legacy waiver check.
        if (unknownWaivers) delete n.players[playerId].firstDeal;
        noteTalks(n, n.players[playerId], r, entry);
        recordOffer(n, playerId, { ...said, answer: "accept" });
      }),
      reply: {
        answer: "accept",
        ask,
        text: assign ? `${p.name} signs and reports to the AHL.` : `${p.name} accepts.`,
      },
    };
  // The same value on the player's favourite term, and on the term that was offered.
  const { promise: vow } = offer;
  const at = (years: number, clause?: Terms["clause"]): Terms => ({
    ...(offer.twoWay !== undefined && { twoWay: offer.twoWay }),
    ...(pay.minorSalary && { minorSalary: pay.minorSalary, assign }),
    salary: counterSalary(l, ask, r.talk.at!, years, clause, entry, vow, pay.minorSalary),
    years,
    ...(clause && { clause }),
    ...(vow && { promise: vow }),
  });
  const options = [at(ask.years)];
  options[0].salary = Math.min(options[0].salary, offerLimit(l, p));
  const league = change(l, (n) => {
    n.talks[playerId] = r.talk;
    r.talk.on = n.date;
    noteTalks(n, n.players[playerId], r, entry);
    recordOffer(n, playerId, {
      ...said,
      answer: r.ended ? "ended" : r.insult ? "insult" : "counter",
      ...(!r.ended && { want: { salary: options[0].salary, years: options[0].years } }),
    });
    if (r.ended) {
      r.talk.until = addDays(n.date, r.insult ? 14 : 7);
      // The second time, a player who can leave waits to hear from everyone else.
      const { market } = seasonDates(n.season);
      if (extension && (r.talk.failed ?? 0) > 1 && ageOf({ ...n, date: market }, p) >= 27)
        r.talk.until = [market, r.talk.until].sort()[1];
    }
    const q = n.players[playerId];
    const hurt = (r.insult ? 3 : 0) + (r.ended ? failure.morale : 0);
    if (hurt && extension) q.morale = Math.max(5, (q.morale ?? 60) - hurt);
  });
  if (r.ended)
    return {
      league,
      reply: {
        answer: "reject",
        ask,
        text: `${p.name}'s agent ${r.insult ? "ends negotiations. The offer was too low to answer" : "ends negotiations"}. You can try again after ${shortDate(r.talk.until)}, but it will cost more${extension ? ", and the player is less happy with the club" : ""}.`,
      },
    };
  if (offer.years !== ask.years || offer.clause) {
    const same = at(offer.years, offer.clause);
    if (same.salary <= maxSalary(l)) options.push(same);
  }
  const say = (t: Terms) =>
    `${money(t.salary)} ${t.minorSalary ? "NHL / " + dollars(t.minorSalary) + " AHL " : ""}for ${t.years} year${t.years > 1 ? "s" : ""}${t.clause ? ` with a ${clauseNames[t.clause].toLowerCase()}` : ""}`;
  return {
    league,
    reply: {
      answer: "counter",
      ask,
      options,
      text: `${r.insult ? `${p.name}'s agent calls the offer an insult. The price stays at` : `${p.name} asks for`} ${options.map(say).join(", or ")}${vow ? ", with what you promised" : ""}.`,
    },
  };
}
/** Waiver age and first playing season. Contract slides are a separate rule. */
export function firstDealAt(p: Player, season: number) {
  const age = season - Number(p.birth.slice(0, 4));
  return { season, age: Math.max(age, p.birth.slice(5) > "09-15" ? 19 : 18) };
}
export function sign(l: League, p: Player, clubId: string, offer: Terms, extension = false) {
  if (p.ahlDeal) throw Error("Negotiate an NHL contract before changing employment.");
  if (p.abroad && (extension || (p.status === "rights" && p.clubId !== clubId)))
    throw Error("Only the rights holder can sign this player abroad.");
  const entry = entryDeal(p, l);
  offer = entryTerms(l, p, offer);
  // An extension waits until the running deal ends, so this season's cap hit does not change.
  const clause =
    offer.clause &&
    makeClause(l, p, offer.clause, extension ? contractSeason(l) + p.contract!.years : undefined);
  const deal = {
    ...payTerms(l, p, offer),
    salary: offer.salary,
    years: offer.years,
    ...(clause && { clause }),
  };
  if (extension) p.contract!.next = { ...deal, ...(offer.promise && { promise: offer.promise }) };
  else p.contract = { ...deal, entry };
  if (l.config.nhlRules && !p.firstDeal)
    p.firstDeal = firstDealAt(p, contractSeason(l) + Number(pendingEntry(l, p)));
  if (!extension) {
    archiveCollege(l, p);
    if (p.collegePath) p.collegePath.left ??= l.date;
    p.clubId = clubId;
    delete p.abroad;
    p.status = entry || offer.assign ? "minors" : "club";
    freshNumber(l, p);
    newStart(p);
    if (offer.promise) makePromise(l, p, offer.promise);
  }
  delete l.talks[p.id];
  l.hearings = l.hearings.filter((h) => h.playerId !== p.id);
  l.sheets = l.sheets.filter((s) => s.playerId !== p.id);
  if (l.bids) l.bids = l.bids.filter((b) => b.playerId !== p.id);
  const destination = extension
    ? ""
    : p.status === "minors"
      ? ", reports to AHL"
      : ", reports to NHL";
  const text = `${p.name}, ${offer.years} year${offer.years > 1 ? "s" : ""} at ${money(offer.salary)}${payText(deal) ? ", " + payText(deal) : ""}${destination}`;
  logPlayers(l, p, extension ? "Extension" : "Signing", text, clubId);
  if (clubId === l.user)
    tell(l, "Contract", `${p.name} ${extension ? "extends" : "signs"}`, text + ".", p.id);
}
function freshNumber(l: League, p: Player) {
  const used = new Set(
    Object.values(l.players)
      .filter((q) => q !== p && q.clubId === p.clubId)
      .map((q) => q.number),
  );
  // An organisation with more players than numbers shares one.
  for (let i = 0; i < 97 && used.has(p.number); i++) p.number = 2 + (p.number % 97);
}
export function buyoutCost(p: Player) {
  // Spread two thirds of all signed charges over twice the remaining term.
  const years = yearsLeft(p);
  let total = 0;
  for (let y = 0; y < years; y++) total += laterHit(p, y);
  return { amount: Math.round(total / years / 3 / 25000) * 25000, years: years * 2 };
}
/** Buys a player out. Clubs that kept part of the salary share the cost in the same way. */
export function buyOut(l: League, p: Player) {
  const cost = buyoutCost(p);
  const clubId = p.clubId!;
  l.dead.push({ clubId, playerId: p.id, ...cost });
  for (const r of p.contract!.retained ?? [])
    l.dead.push({
      clubId: r.clubId,
      playerId: p.id,
      amount: Math.round(r.amount / 3 / 1000) * 1000,
      years: r.years * 2,
    });
  logPlayers(
    l,
    p,
    "Buyout",
    `${p.name}, ${money(cost.amount)} a season for ${cost.years} seasons`,
    clubId,
  );
  interruptLetter(l, p);
  release(p);
}
export function buyout(l: League, playerId: string) {
  const p = l.players[playerId];
  if (p.clubId !== l.user || !p.contract)
    throw Error("That player is not under contract with you.");
  return change(l, (n) => buyOut(n, n.players[playerId]));
}
export function release(p: Player) {
  Object.assign(p, { clubId: null, status: "free", contract: null });
  delete p.promise;
}

// Waivers and the affiliate
export function needsWaivers(l: League, p: Player) {
  const games = careerGames(l, p);
  if (l.config.nhlRules && p.firstDeal) {
    const { age, season, eleven } = p.firstDeal;
    const goalie = p.position === "G";
    const i = Math.min(age, 25) - 18;
    const years = (goalie ? [6, 5, 4, 4, 4, 3, 2, 1] : [5, 4, 3, 3, 3, 3, 2, 1])[i];
    const limit = (
      goalie ? [80, 80, 80, 60, 60, 60, 60, Infinity] : [160, 160, 160, 80, 70, 60, 60, Infinity]
    )[i];
    const end = Math.min(season + years, (eleven ?? Infinity) + (goalie ? 4 : 3));
    return l.season >= end || games + (l.playoffStats[p.id]?.gp ?? 0) >= limit;
  }
  return !p.contract?.entry && (ageOf(l, p) >= 23 || games >= 160);
}
/** Immediate room. An eventual assignment may save more after clearance. */
export const assignmentSavings = (l: League, p: Player) =>
  l.config.nhlRules && needsWaivers(l, p) ? 0 : recallCost(l, p);
export function sendDown(l: League, playerId: string) {
  const p = l.players[playerId];
  if (p.clubId !== l.user || p.status !== "club") throw Error("That player is not on your roster.");
  if (!healthy(l, p)) throw Error("An injured player stays on the roster.");
  if (l.waivers.some((w) => w.playerId === playerId)) throw Error("Already on waivers.");
  return change(l, (n) => toMinors(n, n.players[playerId]));
}
export function toMinors(l: League, p: Player) {
  if (cannotMoveDown(l, p)) throw Error(`${p.name} has a no-movement clause.`);
  if (needsWaivers(l, p)) {
    l.waivers.push({ playerId: p.id, clubId: p.clubId!, date: l.date, claims: [] });
    logPlayers(l, p, "Waivers", `${p.name} placed on waivers`, p.clubId!);
  } else {
    interruptLetter(l, p);
    p.status = "minors";
    logPlayers(l, p, "Assignment", `${p.name} sent to the affiliate`, p.clubId!);
  }
}
export function callUp(l: League, playerId: string) {
  const p = l.players[playerId];
  if (p.ahlDeal)
    throw Error("An AHL contract cannot be recalled. Negotiate an NHL contract first.");
  if (p.clubId !== l.user || p.status !== "minors")
    throw Error("That player is not with your affiliate.");
  if (!healthy(l, p))
    throw Error(`${p.name} is hurt. An injured player stays with the affiliate until healthy.`);
  const cap = payroll(l, l.user);
  if (cap.count >= l.config.roster) throw Error("Your roster is full.");
  if (recallCost(l, p) > cap.space) throw Error("There is not enough cap space.");
  return change(l, (n) => {
    n.players[playerId].status = "club";
    logPlayers(n, p, "Recall", `${p.name} recalled`, n.user);
  });
}
export function claim(l: League, playerId: string) {
  const w = l.waivers.find((x) => x.playerId === playerId);
  if (!w || w.clubId === l.user) throw Error("That player cannot be claimed.");
  if (!w.claims.includes(l.user)) {
    const cap = payroll(l, l.user);
    if (l.config.nhlRules && cap.contracts >= contractLimit)
      throw Error("The limit is 50 contracts.");
    const block = reserveListBlock(l, cap);
    if (block) throw Error(block);
    if (hit(l.players[playerId]) > cap.space) throw Error("There is not enough cap space.");
    if (cap.count >= l.config.roster) throw Error("Your roster is full.");
  }
  return change(l, (n) => {
    const x = n.waivers.find((y) => y.playerId === playerId)!;
    x.claims = x.claims.includes(n.user)
      ? x.claims.filter((c) => c !== n.user)
      : [...x.claims, n.user];
  });
}
/** Runs once a day. The claiming club with the worst record gets the player. */
export function settleWaivers(l: League, worstFirst: string[]) {
  for (const w of l.waivers.filter((x) => x.date < l.date)) {
    const p = l.players[w.playerId];
    if (p.clubId !== w.clubId || !p.contract) continue;
    const kind = group(p.position);
    for (const id of worstFirst) {
      if (id === w.clubId || id === l.user || w.claims.includes(id)) continue;
      const same = roster(l, id).filter((q) => group(q.position) === kind);
      const weakest = Math.min(...same.map(quality));
      const cap = payroll(l, id);
      if (
        quality(p) > weakest + 2 &&
        hit(p) < cap.space &&
        cap.count < l.config.roster &&
        hit(p) < worth(quality(p), l.config) * 1.2
      )
        w.claims.push(id);
    }
    const winner = worstFirst.find((id) => {
      if (!w.claims.includes(id)) return false;
      const cap = payroll(l, id);
      return (
        (!l.config.nhlRules || cap.contracts < contractLimit) &&
        !reserveListBlock(l, cap) &&
        cap.count < l.config.roster &&
        cap.space >= hit(p)
      );
    });
    if (winner) {
      // The next claim must see this player's full cap hit and roster spot.
      if (l.config.nhlRules) l.waivers = l.waivers.filter((q) => q !== w);
      interruptLetter(l, p);
      p.clubId = winner;
      p.status = "club";
      freshNumber(l, p);
      logPlayers(
        l,
        p,
        "Waiver claim",
        `${p.name} claimed by ${clubName(clubOf(l, winner))}`,
        w.clubId,
        winner,
      );
      if ([w.clubId, winner].includes(l.user))
        tell(
          l,
          "Club",
          winner === l.user ? `${p.name} claimed` : `${p.name} lost on waivers`,
          `${clubName(clubOf(l, winner))} claimed ${p.name}.`,
          p.id,
        );
    } else {
      interruptLetter(l, p);
      p.status = "minors";
      logPlayers(l, p, "Assignment", `${p.name} cleared waivers`, w.clubId);
      if (w.clubId === l.user)
        tell(l, "Club", `${p.name} cleared waivers`, "Assigned to the affiliate.", p.id);
    }
  }
  l.waivers = l.waivers.filter((x) => x.date >= l.date);
}

// Trades
export const isStar = (p: Player) => overall(p) >= 88;
/** A stable front-office preference, independent of this season's standings.
 * Positive clubs favour development, negative clubs favour established players. */
export function youthBias(l: League, id: string) {
  return l.config.nhlRules && l.config.clubIdentity
    ? trait(l.config.seed + ":" + id, 983) * 2 - 1
    : 0;
}
/** Whether a GM shops the player voluntarily. Unsolicited offers always get a price. */
export function availableForTrade(l: League, p: Player) {
  if (!l.config.nhlRules || p.clubId === l.user || p.request || !p.clubId) return true;
  // A club that quietly takes calls does so for anyone, also for a star.
  if (isShopped(l, p)) return true;
  if (l.config.clubIdentity) {
    const age = ageOf(l, p);
    if (age <= 24 && (overall(p) >= 84 || p.potential >= 87 - 2 * youthBias(l, p.clubId)))
      return false;
    // A rebuilding club keeps proven young players it can field next year, even
    // when they lack star upside. Direct offers still get the normal core price.
    if (
      age <= 25 &&
      p.status === "club" &&
      yearsLeft(p) > 1 &&
      quality(p) >= rated.good &&
      clubOf(l, p.clubId).plan === "Rebuilding"
    )
      return false;
    if (age < 30 && isStar(p) && yearsLeft(p) > 1) return false;
  }
  if (!isStar(p)) return true;
  return clubOf(l, p.clubId).plan === "Rebuilding" || (yearsLeft(p) === 1 && !restricted(l, p));
}

export function playerValue(l: League, p: Player, forClub: string | null, cost = hit(p)) {
  return Math.max(0, tradePrice(l, p, forClub, cost));
}

// Shopping and offer sheets use a nonnegative asset price. In an actual trade
// the cap cost of an underwater contract must survive even in a large package.
// Public roster comparison in neutral units. No private ceiling or team premium.
// The fixed benchmark is first overall, not the largest row in the current list.
export const marketIndex = (l: League, p: Player) =>
  (tradePrice(l, p, null, hit(p), true) * 100) / 45;

// Never feed the outside club's private skills, potential or ability badges
// into the user-facing market comparison. Unobserved assets have no index.
export function displayedMarket(l: League, p: Player) {
  const observed = proKnowledge(l, p);
  if (!observed) return p.status === "rights" ? null : marketIndex(l, p);
  if (observed.midpoint === null) return null;
  return (tradePrice(l, p, null, hit(p), true, undefined, qualityOf(observed.midpoint)) * 100) / 45;
}
function tradePrice(
  l: League,
  p: Player,
  forClub: string | null,
  cost: number,
  visibleOnly = false,
  race?: () => number,
  publishedQuality?: number,
) {
  const age = ageOf(l, p),
    ovr = publishedQuality ?? quality(p) + extra(p) * 0.5;
  const plan = forClub === null ? "Building" : clubOf(l, forClub).plan;
  const future =
    age < 26 && !visibleOnly
      ? (promise(p) - ovr) * (plan === "Rebuilding" ? 0.55 : plan === "Contending" ? 0.25 : 0.4)
      : 0;
  const decline = Math.max(0, age - 30) * (plan === "Rebuilding" ? 1.1 : 0.6);
  let value = Math.exp((ovr + future - decline - 60) / 8.5) * (p.position === "G" ? 0.8 : 1);
  if (l.config.nhlRules) {
    // Replacement players are readily available. Grade a prospect on blended
    // upside before this discount so a developing player keeps his trade value.
    const regular = clamp(
      (ovr + future - rated.replacement) / (rated.regular - rated.replacement),
      0,
      1,
    );
    value *= 0.1 + 0.9 * regular ** 2;
  }
  if (p.contract) {
    const surplus = (worth(ovr, l.config) - cost) / l.config.cap;
    value += surplus * 120 * Math.sqrt(Math.min(4, p.contract.years));
    if (l.config.nhlRules) {
      // Long commitments to aging players carry downside beyond year four.
      // A signed extension has its own salary, never today's retention.
      const years = p.contract.years;
      const risk = Math.max(0, Math.min(years - 1, age + years - 33));
      const overpay = Math.max(0, -surplus);
      value -= overpay * 20 * risk;
      if (p.contract.next) {
        const next = (worth(ovr, l.config) - p.contract.next.salary) / l.config.cap;
        const extraTerm = Math.sqrt(yearsLeft(p)) - Math.sqrt(years);
        value += next * 25 * extraTerm;
      }
    }
    if (yearsLeft(p) === 1 && !restricted(l, p)) {
      // Between the same established rental endpoints, use the actual race
      // when the cutoff arrives. A summer plan can be out of date by March.
      if (race && forClub && value > 0) value *= 0.7 + 0.3 * race();
      else if (plan !== "Contending") value *= 0.7;
    }
  }
  // Injury, rumors or asking to leave cannot make a bad contract cheaper to take.
  if (value <= 0) return l.config.nhlRules ? value : 0;
  if (!healthy(l, p)) value *= 0.75;
  // Everyone knows the club has to move a player who asked to leave.
  if (forClub !== null && l.config.clubIdentity && l.config.nhlRules) {
    const preference = youthBias(l, forClub);
    const fit = age <= 24 ? 1 : age >= 27 && age <= 33 && ovr >= rated.regular ? -0.7 : 0;
    value *= 1 + preference * fit * 0.2;
    if (p.clubId === forClub && !p.request) {
      if (age <= 24 && p.potential >= 83) value *= 1.28;
      else if (ovr >= rated.leading && yearsLeft(p) > 1) value *= 1.16;
    }
  }
  if (forClub !== null && p.request) value *= 0.85;
  else if (forClub !== null && p.clubId === forClub && isShopped(l, p)) value *= rumorRules.price;
  return value;
}
function pickPreference(l: League, forClub: string | null) {
  const plan = forClub === null ? "Building" : clubOf(l, forClub).plan;
  return (
    (forClub ? 1 + youthBias(l, forClub) * 0.15 : 1) *
    (plan === "Rebuilding" ? 1.2 : plan === "Contending" ? 0.85 : 1)
  );
}
// Offer sheets cost future rounds on the existing compensation scale.
export function sheetPickValue(l: League, k: Pick, clubId: string) {
  return (
    roundValue(k.round) * 0.9 ** Math.max(0, k.year - l.season - 1) * pickPreference(l, clubId)
  );
}
export function pickPrices(l: League) {
  const neutral = neutralPicks(l);
  return (
    k: Pick,
    forClub: string | null,
    protectedThrough = 0,
    factor?: ReturnType<typeof firstRoundCost>,
  ) => {
    const later = protectedThrough ? laterPick(l, k) : undefined;
    return (
      neutral(k, protectedThrough, later ? neutral(later, 0, 0, factor) : 0, factor) *
      pickPreference(l, forClub)
    );
  };
}
export function pickValue(l: League, k: Pick, forClub: string | null) {
  return pickPrices(l)(k, forClub);
}
/** Worst record first */
export function standing(l: League) {
  const pts = new Map(l.clubs.map((c) => [c.id, 0]));
  for (const g of l.schedule) {
    if (!g.result || g.series) continue;
    const [h, a] = g.result.score;
    const { finish } = g.result;
    pts.set(g.home, pts.get(g.home)! + pointsOf[outcome(l.config, h, a, finish)]);
    pts.set(g.away, pts.get(g.away)! + pointsOf[outcome(l.config, a, h, finish)]);
  }
  return [...pts].sort((a, b) => a[1] - b[1]).map((x) => x[0]);
}
/** A change that would make a proposal legal */
export type Fix =
  | { kind: "move"; id: string; to: "club" | "minors"; label: string }
  | { kind: "waive"; id: string; to: string; label: string };
export type Payroll = ReturnType<typeof payroll>;
export type Verdict = {
  ok: boolean;
  problems: string[];
  /** Ways to solve the problems on the user's side */
  fixes: Fix[];
  /** Payroll of both clubs now and after the trade, from the same function as every other page */
  caps: { before: Payroll; after: Payroll }[];
  /** Recalls and assignments the other club makes to stay legal */
  auto: { id: string; to: "club" | "minors" }[];
  give: number;
  get: number;
  need: number;
  text: string;
};
const readyGoalies = (l: League, clubId: string) =>
  roster(l, clubId).filter((p) => p.position === "G" && available(l, p));
/** Players a club could send down without leaving a position short, weakest first */
const canGoDown = (l: League, clubId: string) =>
  surplus(roster(l, clubId).filter((p) => available(l, p)))
    .filter((p) => !cannotMoveDown(l, p))
    .reverse();
/**
 * The league as it would be after a trade, with every move that belongs to it. Only the players who
 * move are copied. Clubs run by the computer call up a goalie or send someone down when they have to.
 */
export function project(l: League, d: Deal): { after: League; auto: Verdict["auto"] } {
  const after: League = { ...l, players: { ...l.players }, waivers: [...l.waivers] },
    { players } = after;
  [0, 1].forEach((i) => {
    for (const id of d.players[i]) {
      const p = players[id],
        amount = p.contract ? kept(p, d.retain?.[id] ?? 0) : 0;
      players[id] = {
        ...p,
        clubId: d.clubs[1 - i],
        contract: p.contract && {
          ...p.contract,
          ...(amount && {
            retained: [
              ...(p.contract.retained ?? []),
              { clubId: d.clubs[i], amount, years: p.contract.years },
            ],
          }),
        },
      };
    }
  });
  const put = (id: string, to: "club" | "minors", wire: boolean) => {
    const p = players[id];
    if (to === "minors" && wire && needsWaivers(l, p))
      after.waivers.push({ playerId: id, clubId: p.clubId!, date: l.date, claims: [] });
    else players[id] = { ...p, status: to };
  };
  for (const [id, to] of Object.entries(d.moves ?? {}))
    if (players[id]?.clubId === l.user) put(id, to, true);
  const auto: Verdict["auto"] = [];
  const move = (id: string, to: "club" | "minors") => {
    put(id, to, !!l.config.nhlRules);
    auto.push({ id, to });
  };
  for (const [i, clubId] of d.clubs.entries()) {
    if (clubId === l.user) continue;
    const lostGoalie = d.players[i].some((id) => l.players[id].position === "G");
    while (lostGoalie && readyGoalies(after, clubId).length < 2) {
      const up = roster(after, clubId, "minors")
        .filter((p) => p.position === "G" && available(l, p))
        .sort((a, b) => quality(b) - quality(a))[0];
      if (!up) break;
      move(up.id, "club");
    }
    const before = payroll(l, clubId).count;
    for (let n = 0; n < 6; n++) {
      const { count } = payroll(after, clubId);
      if (count <= l.config.roster || count <= before) break;
      const cut = canGoDown(after, clubId).find((p) => !d.players[1 - i].includes(p.id));
      if (!cut) break;
      move(cut.id, "minors");
    }
  }
  return { after, auto };
}
/** What a partner's current plan favors and where the proposed roster is thin.
 * The same primary-position groups as strength(), without private grades or
 * double-counting a multi-position player. Coverage is advice, not legality. */
export function tradeNeeds(l: League, d: Deal) {
  const id = d.clubs[1];
  const { after } = project(l, d);
  const wants = {
    Rebuilding: "Draft picks and young players",
    Contending: "Immediate lineup upgrades",
    Building: "Youth and proven players",
  }[clubOf(l, id).plan];
  const counts = { C: 0, W: 0, D: 0, G: 0 };
  for (const p of roster(after, id)) if (available(after, p)) counts[group(p.position)]++;
  const positions = Object.keys(counts) as (keyof typeof counts)[];
  const short = positions.filter((k) => counts[k] < dressed[k]);
  const thin = positions.filter((k) => counts[k] === dressed[k]);
  const needs: string[] = [];
  if (payroll(after, id).space < l.config.minimum) needs.push("Cap space");
  if (short.length) needs.push("Help at " + short.join(", "));
  else if (thin.length) needs.push("Depth at " + thin.join(", "));
  return { wants, needs: needs.join(" · ") || "All positions covered" };
}

/** One season ahead, holding assignments fixed like committed(). Reserve only the
 * league minimum for missing lineup spots. No raises, injury relief or future results. */
export function nextLineupCost(l: League, clubId: string) {
  const signed: Player[] = [];
  const signedCost = signedPayroll(l, clubId, 1, signed);
  const vacancies = lineupVacancies(signed);
  const forecast = capForecast(l);
  const room = (forecast ?? l.config.cap) - signedCost - vacancies * l.config.minimum;
  return { signedCost, vacancies, forecast, room };
}

/** Extra compensation for the responding CPU club. A preference only, never a legality check. */
function directionCost(l: League, after: League, d: Deal, swing: number) {
  const clubId = d.clubs[1];
  if (
    !l.config.nhlRules ||
    !l.config.clubIdentity ||
    clubId === l.user ||
    ratingOnly.has(clubId) ||
    !(d.players[0].length || d.players[1].length)
  )
    return { price: 0, reason: "" };
  const plan = clubOf(l, clubId).plan;
  // A deadline rental has little runway to help without an immediate upgrade.
  const deadline = seasonDates(l.season).deadline;
  const near =
    l.config.tradeDeadline &&
    l.phase === "Regular season" &&
    l.date >= addDays(deadline, -21) &&
    l.date <= deadline;
  const rental =
    near && (plan === "Rebuilding" || swing <= 0)
      ? d.players[0].reduce((sum, id) => {
          const p = after.players[id];
          return yearsLeft(p) === 1 && !restricted(l, p)
            ? sum + playerValue(l, l.players[id], clubId, hit(p))
            : sum;
        }, 0)
      : 0;
  const deficit = (league: League) => Math.max(0, -nextLineupCost(league, clubId).room);
  // Only price the added strain. One value point per additional percent of cap.
  const strain = Math.min(4, (Math.max(0, deficit(after) - deficit(l)) * 100) / l.config.cap);
  const shortTerm = Math.min(4, rental * (plan === "Rebuilding" ? 0.25 : 0.12));
  const reason =
    strain > 0 && strain >= shortTerm
      ? "They need room to fill next season's lineup."
      : shortTerm > 0
        ? plan === "Rebuilding"
          ? "They prefer longer control while rebuilding."
          : "The rental would not improve their lineup."
        : "";
  return { price: strain + shortTerm, reason };
}

// A pending assignment still counts today. Separately test the salary that
// would remain after clearance. A claim could remove even more salary.
function clearanceGap(l: League, id: string, cap: Payroll) {
  let lost = 0;
  for (const w of l.waivers) {
    const p = l.players[w.playerId];
    if (w.clubId === id && p?.clubId === id && p.status === "club" && p.contract)
      lost += recallCost(l, p);
  }
  return Math.max(0, l.config.floor - cap.used - cap.relief + lost);
}
export function worsensCap(l: League, before: Payroll, after: Payroll) {
  return after.used > l.config.cap && after.used > before.used;
}

/** clubs[0] proposes, clubs[1] answers. */
export function judge(l: League, d: Deal): Verdict {
  return assess(l, d, draftEvidence(l, d.clubs[1]));
}
// One closing session per day. Standings are unchanged during these
// negotiations. Roster needs, draft assets and payroll update on every call.
export function closingMarket(l: League) {
  const chances = deadlineChances(l);
  return { chances, review: (d: Deal) => assess(l, d, draftEvidence(l, d.clubs[1]), chances) };
}
function assess(
  l: League,
  d: Deal,
  read: ReturnType<typeof draftEvidence>,
  chances?: ReadonlyMap<string, number>,
): Verdict {
  const problems: string[] = [],
    fixes: Fix[] = [];
  const [a, b] = d.clubs;
  if (
    l.config.tradeDeadline &&
    l.phase === "Regular season" &&
    l.date > seasonDates(l.season).deadline
  )
    problems.push("The trade deadline has passed.");
  if (l.phase === "Playoffs") problems.push("Trades are closed during the playoffs.");
  if (a === b) problems.push("Choose another club.");
  for (const ids of [d.players.flat(), d.picks.flat()])
    if (new Set(ids).size !== ids.length) problems.push("Include each player or pick only once.");
  if (!d.players.flat().length && !d.picks.flat().length)
    problems.push("Add something to the trade.");
  const share = (id: string) => d.retain?.[id] ?? 0;
  /** What the new club would pay, and what the old one keeps */
  // Value only the remaining part of this year's retention. The legal
  // payroll projection still transfers the full annual cap hit. Future
  // contracted years carry a full season, never the extension's new rate.
  const relief = (id: string) => {
    const p = l.players[id],
      amount = kept(p, share(id));
    if (!amount || !l.config.nhlRules || l.phase !== "Regular season") return amount;
    const { open, playoffs } = seasonDates(l.season);
    const remaining = clamp(
      daysBetween(l.date, playoffs) / Math.max(1, daysBetween(open, playoffs)),
      0,
      1,
    );
    return amount * (1 - (1 - remaining) / Math.max(1, p.contract?.years ?? 1));
  };
  const cost = (id: string) => hit(l.players[id]) - relief(id);
  const locked = lockedPicks(l);
  const { after, auto } = project(l, d);
  const caps: Verdict["caps"] = [];
  for (const [id, to] of Object.entries(d.moves ?? {})) {
    const p = after.players[id],
      was = l.players[id];
    if (!p || p.clubId !== l.user || !d.clubs.includes(l.user))
      problems.push(`${was?.name ?? "A player"} is not yours to move with this trade.`);
    else if (to === "club" ? was.status !== "minors" : was.status !== "club")
      problems.push(`${p.name} is already there.`);
    else if (to === "minors" && !available(l, was))
      problems.push(`${p.name} is hurt or on waivers and cannot be sent down.`);
    else if (to === "minors" && cannotMoveDown(l, was))
      problems.push(`${p.name} has a no-movement clause and cannot be sent down.`);
  }
  [0, 1].forEach((i) => {
    const owner = d.clubs[i];
    for (const id of d.players[i]) {
      const p = l.players[id];
      if (p.clubId !== owner || !["club", "minors", "rights"].includes(p.status))
        problems.push(`${p.name} is no longer with ${clubOf(l, owner).short}.`);
      const stop = p.clubId === owner && clauseStops(l, p, d.clubs[1 - i]);
      if (stop) {
        const to = clubOf(l, d.clubs[1 - i]).short;
        if (owner === l.user) {
          problems.push(
            stop === "unknown"
              ? `The clubs ${p.name} can block are not recorded, so the player has to agree to ${to} first.`
              : `${p.name} has a ${clauseNames[activeClause(l, p)!.kind].toLowerCase()}${stop === "listed" ? ` that names ${to}` : ""} and has not agreed to go there.`,
          );
          fixes.push({
            kind: "waive",
            id,
            to: d.clubs[1 - i],
            label: `Ask ${p.name} to accept ${to}`,
          });
        } else if (!willing(l, p, d.clubs[1 - i]).yes)
          problems.push(
            `${p.name} has a ${clauseNames[activeClause(l, p)!.kind].toLowerCase()} and will not join ${to}.`,
          );
      }
      if (l.waivers.some((w) => w.playerId === id)) problems.push(`${p.name} is on waivers.`);
      if (l.sheets.some((s) => s.playerId === id) || l.hearings.some((h) => h.playerId === id))
        problems.push(`${p.name}'s next contract is being decided.`);
      const before = p.contract?.retained ?? [];
      if (before.some((r) => r.clubId === d.clubs[1 - i]))
        problems.push(
          `${clubOf(l, d.clubs[1 - i]).short} still pay part of ${p.name}'s salary and cannot take them back.`,
        );
      if (share(id) < 0 || share(id) > retainLimit.share || (share(id) && !p.contract))
        problems.push(`At most half of ${p.name}'s salary can be kept.`);
      if (share(id) && before.length >= retainLimit.perPlayer)
        problems.push(`Two clubs already pay part of ${p.name}'s salary.`);
    }
    const keeping = d.players[i].filter(share).map((id) => kept(l.players[id], share(id)));
    const already = keptBy(l, owner);
    if (keeping.length && already.length + keeping.length > retainLimit.contracts)
      problems.push(
        `${clubOf(l, owner).short} can keep salary on ${retainLimit.contracts} players at most.`,
      );
    const keptPay = keeping.reduce((n, v) => n + v, 0);
    if (
      keptPay &&
      already.reduce((n, r) => n + r.amount, 0) + keptPay > l.config.cap * retainLimit.cap
    )
      problems.push(
        `${clubOf(l, owner).short} can keep at most ${money(l.config.cap * retainLimit.cap)} of salary.`,
      );
    for (const id of d.picks[i]) {
      if (l.picks.find((k) => k.id === id)?.owner !== owner)
        problems.push("A pick has already moved.");
      if (l.draft?.made.some((m) => m.pickId === id))
        problems.push("That pick has already been used.");
      else if (locked.has(id)) problems.push("A pick is promised in another deal.");
      const k = l.picks.find((x) => x.id === id),
        t = d.terms?.[id];
      const bad = k && t && badTerms(l, k, t, owner, new Set([...locked, ...d.picks.flat()]));
      if (bad) problems.push(bad);
    }
    const before = payroll(l, owner),
      then = payroll(after, owner),
      { short } = clubOf(l, owner),
      mine = owner === l.user;
    if (l.config.nhlRules && then.contracts > contractLimit && then.contracts > before.contracts)
      problems.push(short + " would exceed the limit of 50 contracts.");
    if (
      l.config.nhlRules &&
      then.reserveCount > reserveLimit &&
      then.reserveCount > before.reserveCount
    )
      problems.push(short + " would exceed the reserve list limit of 90 players.");
    if (
      l.config.nhlRules &&
      l.phase === "Regular season" &&
      then.floorShortfall > before.floorShortfall
    )
      problems.push(short + " would fall below the salary floor.");
    else if (
      l.config.nhlRules &&
      l.phase === "Regular season" &&
      !l.level &&
      // Clearance is next day. Ordinary floor repair stops on the calendar deadline,
      // even in games where trading remains open.
      addDays(l.date, 1) >= seasonDates(l.season).deadline &&
      clearanceGap(after, owner, then) > clearanceGap(l, owner, before)
    )
      problems.push(short + " would be below the salary floor after pending waivers clear.");
    caps.push({ before, after: then });
    const incoming = new Set(d.players[1 - i]);
    const down = (p: Player, why = "") =>
      fixes.push({ kind: "move", id: p.id, to: "minors", label: `Send ${p.name} down${why}` });
    if (then.count > l.config.roster && then.count > before.count) {
      problems.push(
        `${short} would have ${then.count} players. The limit is ${l.config.roster}, so ${then.count - l.config.roster} must go down or be part of the trade.`,
      );
      if (mine)
        canGoDown(after, owner)
          .filter((p) => !incoming.has(p.id))
          .slice(0, 3)
          .forEach((p) => down(p, needsWaivers(l, p) ? ", through waivers" : ""));
    }
    if (worsensCap(l, before, then)) {
      const over = then.used - l.config.cap;
      problems.push(
        `${short} would be ${money(over)} over the cap. Payroll goes from ${money(before.used)} to ${money(then.used)}.`,
      );
      if (mine)
        canGoDown(after, owner)
          .filter((p) => !incoming.has(p.id) && assignmentSavings(after, p) >= over)
          .slice(0, 2)
          .forEach((p) => down(p, ` to save ${money(assignmentSavings(after, p))}`));
    }
    const nets = readyGoalies(after, owner).length;
    if (nets < 2 && nets < readyGoalies(l, owner).length) {
      problems.push(
        `${short} would have fewer than two goalies ready to play: ${nets} on the roster, ${roster(after, owner, "minors").filter((p) => p.position === "G").length} with the affiliate.`,
      );
      if (mine)
        roster(after, owner, "minors")
          .filter((p) => p.position === "G" && available(l, p))
          .sort((x, y) => quality(y) - quality(x))
          .slice(0, 2)
          .forEach((p) =>
            fixes.push({ kind: "move", id: p.id, to: "club", label: `Call up ${p.name}` }),
          );
    }
  });
  const price = pickPrices(l);
  const costOfSlot = firstRoundCost(l, d, locked, read);
  let valuesEarly = false;

  const reserve = (k: Pick, slot: number) => {
    const factor = costOfSlot(k, slot);
    if (factor > 1) valuesEarly = true;

    return factor;
  };
  const cutoff = seasonDates(l.season).deadline;
  let odds: number | undefined;
  const race =
    l.config.nhlRules &&
    l.config.clubIdentity &&
    l.config.tradeDeadline &&
    l.phase === "Regular season" &&
    l.date >= addDays(cutoff, -2) &&
    l.date <= cutoff &&
    l.schedule.some((g) => g.result)
      ? () => (odds ??= (chances ?? deadlineChances(l)).get(b)!)
      : undefined;
  const value = (i: number, forClub: string | null, firstAsked = 0) => {
    const factor =
      i === 1 && forClub !== null && l.config.nhlRules && l.config.clubIdentity
        ? reserve
        : undefined;
    let first = 0;
    const picks = d.picks[i].map((id) => {
      const k = l.picks.find((x) => x.id === id);
      if (!k) return 0;
      const t = d.terms?.[id];
      const amount =
        t?.kind === "lottery"
          ? price(k, forClub, t.target, factor)
          : price(k, forClub, 0, factor) * (t ? chance(l, t, k) : 1);
      if (k.round === 1) first = Math.max(first, amount);
      return amount;
    });
    const players = d.players[i].map((id) =>
      tradePrice(
        l,
        l.players[id],
        forClub,
        forClub === d.clubs[i] ? hit(l.players[id]) : cost(id),
        false,
        race,
      ),
    );
    const list = [
      ...players,
      ...(i === 0 && forClub !== null
        ? pickCredits(picks, firstAsked, Math.max(0, ...players), pickPreference(l, forClub))
        : picks),
    ].sort((x, y) => y - x);
    // Two additional early selections can both be used, unlike surplus
    // roster pieces. pickCredits still prices the lead and discounts depth.
    const draftSwap = !d.players[0].length && !d.players[1].length;
    const weight = draftSwap ? 0.92 : 0.82;
    const total =
      forClub === null
        ? list.reduce((sum, v) => sum + v, 0)
        : list.reduce((n, v, k) => n + (v < 0 ? v : v * weight ** k), 0);
    const liability = players.reduce((sum, v) => sum + Math.max(0, -v), 0);
    return { first, total, liability };
  };
  // Keeping salary costs the answering club cap space, so it wants something for it.
  const burden = d.players[1].reduce(
    (n, id) =>
      n +
      (relief(id) / l.config.cap) * 130 * Math.min(4, l.players[id].contract?.years ?? 0) ** 0.5,
    0,
  );
  // A club also looks at the lineup it would be left with. One that rebuilds does not mind losing.
  const swing = strength(after, b) - strength(l, b),
    care = ratingOnly.has(b)
      ? 0
      : { Contending: 0.22, Building: 0.12, Rebuilding: 0 }[clubOf(l, b).plan];
  // A core player's replacement cost is separate from the package discount.
  // Apply it to each outgoing player so adding a throw-in cannot dilute the price.
  const core = d.players[1].map((id) => l.players[id]).filter((p) => !availableForTrade(l, p));
  const premium = core.reduce((sum, p) => {
    const rate = isStar(p) ? clamp(0.35 + (overall(p) - 88) * 0.012, 0.35, 0.48) : 0.25;
    return sum + Math.max(1, playerValue(l, p, b)) * rate;
  }, 0);
  const direction = directionCost(l, after, d, swing);
  const outgoing = value(1, b);
  const incoming = value(0, b, outgoing.first);
  // Charge the full liability to the receiving side, outside the package
  // discount. Keep both sides nonnegative for the trade meter and CPU bids.
  const liabilities = incoming.liability + outgoing.liability;
  const give = outgoing.total + liabilities + direction.price + burden + Math.max(0, -swing) * care,
    get = incoming.total + liabilities + Math.max(0, swing) * care * 0.4,
    asking = give * 1.04 + 0.3 + premium;
  // Club fit and a disappearing trade request must not let a GM buy an asset
  // from one club and immediately sell it to another for more. Use the same
  // undiscounted price on both legs, independent of who currently holds it.
  const need =
    // The same neutral floor applies regardless of who proposed the trade.
    l.config.nhlRules
      ? Math.max(asking, get + value(1, null).total - value(0, null).total)
      : asking;
  const gap = need - get;
  const hole = gap > 0 && -swing * care > gap * 0.5;
  // The trade desk already shows Verdict.text. Describe the considerations
  // behind the bid without exposing private ratings or internal prices.
  const plan = clubOf(l, b).plan;
  const explanation = () => {
    if (
      problems.length ||
      !l.config.nhlRules ||
      !l.config.clubIdentity ||
      b === l.user ||
      ratingOnly.has(b)
    )
      return "";
    if (gap > 0) {
      if (direction.reason) return direction.reason;
      if (incoming.liability)
        return "They want compensation for taking on a costly contract. Try retaining salary or adding a pick.";
      if (hole) return "It would weaken their lineup too much.";
      if (core.length) return gap > need * 0.12 ? "" : "They want a premium for a core player.";
      if (burden > 0) return "They want compensation for keeping salary.";
      if (d.picks[0].length > 3)
        return "Extra picks add less to this offer. They want a stronger lead asset.";
      if (valuesEarly) return "They value the chance to choose early in the draft.";
      if (need > asking) return "They need a better return for the assets they give up.";
      return plan === "Rebuilding"
        ? "They put more weight on future value."
        : plan === "Contending"
          ? "They give more weight to the current lineup."
          : "They weigh the current lineup and future value together.";
    }
    if (core.length) return "The return covers their price for a core player.";
    if (direction.price > 0) return "The return covers their extra asking price.";
    if (swing > 0 && care > 0) return "The deal improves their current lineup.";
    if (plan === "Rebuilding" && d.picks[0].length)
      return "They value draft picks more while rebuilding.";
    if (burden > 0) return "The return covers the salary they would keep.";
    return "The package meets their asking price.";
  };
  const text = problems.length
    ? problems[0]
    : core.length && gap > need * 0.12
      ? `They build around ${core[0].name}. Offer a leading player and high picks.`
      : gap <= 0
        ? `${clubName(clubOf(l, b))} would accept.`
        : gap < need * 0.12
          ? `Close. ${clubName(clubOf(l, b))} want a little more.`
          : gap < need * 0.4
            ? `${clubName(clubOf(l, b))} want clearly more for this.`
            : `${clubName(clubOf(l, b))} are not interested at this price.`;
  const reason = explanation();
  return {
    ok: !problems.length && gap <= 0,
    problems: [...new Set(problems)],
    fixes: fixes.filter((x, i) => fixes.findIndex((y) => y.id === x.id) === i),
    caps,
    auto,
    give,
    get,
    need,
    text: reason
      ? text + " " + reason
      : hole && !problems.length
        ? `${text} It would weaken their lineup too much.`
        : text,
  };
}
/** The smallest single addition that would make the other club say yes. */
export function counter(
  l: League,
  d: Deal,
): { kind: "player" | "pick" | "retain"; id: string; label: string; share?: number } | null {
  const [a, b] = d.clubs;
  const read = draftEvidence(l, b);
  // Paying part of the salary costs no asset, so it comes first.
  for (const share of [0.25, 0.5])
    for (const id of d.players[0]) {
      if ((d.retain?.[id] ?? 0) >= share) continue;
      if (assess(l, { ...d, retain: { ...d.retain, [id]: share } }, read).ok)
        return {
          kind: "retain",
          id,
          share,
          label: `${share * 100}% of ${l.players[id].name}'s salary`,
        };
    }
  const price = pickPrices(l);
  const options: { kind: "player" | "pick"; id: string; label: string; v: number }[] = [
    ...unlockedPicks(l, a)
      .filter((k) => !d.picks[0].includes(k.id))
      .map((k) => ({
        kind: "pick" as const,
        id: k.id,
        label: pickLabel(l, k),
        v: price(k, b),
      })),
    ...Object.values(l.players)
      .filter(
        (p) =>
          p.clubId === a &&
          ["club", "minors", "rights"].includes(p.status) &&
          !clauseStops(l, p, b) &&
          !d.players[0].includes(p.id),
      )
      .map((p) => ({ kind: "player" as const, id: p.id, label: p.name, v: playerValue(l, p, b) })),
  ].sort((x, y) => x.v - y.v);
  for (const o of options) {
    const next = structuredClone(d);
    (o.kind === "player" ? next.players : next.picks)[0].push(o.id);
    if (assess(l, next, read).ok) return o;
  }
  return null;
}
export function trade(l: League, d: Deal, byUser = true) {
  const verdict = judge(l, d);
  // An offer from another club was already acceptable to them.
  if (byUser ? !verdict.ok : verdict.problems.length) throw Error(verdict.text);
  return change(l, (n) => swap(n, d));
}
export function swap(l: League, d: Deal) {
  const { auto } = project(l, d);
  feelTrade(l, d);
  recordTrade(l, d);
  const text = [0, 1].map(
    (i) =>
      [
        ...d.players[i].map(
          (id) =>
            l.players[id].name +
            (d.retain?.[id] ? ` (${Math.round(d.retain[id] * 100)}% of salary kept)` : ""),
        ),
        ...d.picks[i].map(
          (id) =>
            pickLabel(
              l,
              l.picks.find((k) => k.id === id)!,
            ) + (d.terms?.[id] ? ` (${termsText(l, d.terms[id])})` : ""),
        ),
      ].join(", ") || "future considerations",
  );
  [0, 1].forEach((i) => {
    for (const id of d.players[i]) {
      const p = l.players[id],
        amount = p.contract ? kept(p, d.retain?.[id] ?? 0) : 0;
      if (amount)
        p.contract!.retained = [
          ...(p.contract!.retained ?? []),
          { clubId: d.clubs[i], amount, years: p.contract!.years },
        ];
      interruptLetter(l, p);
      p.clubId = d.clubs[1 - i];
      newStart(p);
      delete l.talks[id];
    }
    for (const id of d.picks[i]) {
      const k = l.picks.find((x) => x.id === id)!,
        t = d.terms?.[id];
      if (t) addCondition(l, k, t, d.clubs[i], d.clubs[1 - i]);
      else k.owner = d.clubs[1 - i];
    }
  });
  d.players.flat().forEach((id) => freshNumber(l, l.players[id]));
  // Moves that make the trade legal happen on the same day, or the trade does not happen.
  for (const [id, to] of Object.entries(d.moves ?? {}))
    if (to === "minors") toMinors(l, l.players[id]);
    else {
      l.players[id].status = "club";
      logPlayers(
        l,
        l.players[id],
        "Recall",
        `${l.players[id].name} recalled`,
        l.players[id].clubId!,
      );
    }
  for (const { id, to } of auto) {
    if (to === "minors" && l.config.nhlRules) {
      toMinors(l, l.players[id]);
      continue;
    }
    if (to === "minors") interruptLetter(l, l.players[id]);
    l.players[id].status = to;
    logPlayers(
      l,
      l.players[id],
      to === "club" ? "Recall" : "Assignment",
      `${l.players[id].name} ${to === "club" ? "recalled" : "sent to the affiliate"}`,
      l.players[id].clubId!,
    );
  }
  const names = d.clubs.map((id) => clubOf(l, id).short);
  const line = `${names[0]} send ${text[0]} to ${names[1]} for ${text[1]}`;
  logTradeAssets(l, d, line);
  if (d.clubs.includes(l.user)) tell(l, "Trade", "Trade completed", line + ".");
  for (const id of d.clubs) {
    const club = clubOf(l, id);
    // Keep both the user's saved spots and the choice to delegate (null) through a trade.
    if (id !== l.user) club.lines = repairLines(l, club).lines;
  }
  const moved = new Set(d.players.flat());
  l.waives = l.waives.filter((w) => !moved.has(w.playerId));
  l.block = l.block.filter((id) => !moved.has(id));
  // A withdrawn bid still counts as contact, even when the target stayed put.
  if (l.offers.length) {
    const movedPicks = new Set(d.picks.flat());
    const withdrawn = l.offers.filter(
      (o) =>
        o.id !== d.id &&
        (o.players.flat().some((id) => moved.has(id)) ||
          o.picks.flat().some((id) => movedPicks.has(id))),
    );
    if (withdrawn.length) l.closedOffers = closeOffers(l, withdrawn);
    l.offers = l.offers.filter((o) => o.id !== d.id && !withdrawn.includes(o));
  }
}
/** Only automatic listings and offers. A human can still ask about anyone. */
function canShop(l: League, p: Player, recent: Set<string>, cap?: ReturnType<typeof payroll>) {
  return availableForTrade(l, p) && listingCooldownCleared(l, p, recent, cap);
}
function listingCooldownCleared(
  l: League,
  p: Player,
  recent: Set<string>,
  cap?: ReturnType<typeof payroll>,
) {
  if (!recent.has(p.id) || p.request || !p.clubId || p.clubId === l.user) return true;
  const deadline = seasonDates(l.season).deadline;
  if (
    l.config.tradeDeadline &&
    l.phase === "Regular season" &&
    l.date > addDays(deadline, -21) &&
    l.date <= deadline &&
    clubOf(l, p.clubId).plan === "Rebuilding" &&
    yearsLeft(p) === 1 &&
    !restricted(l, p)
  )
    return true;
  const { space, count } = cap ?? payroll(l, p.clubId);
  return space < 0 || count > l.config.roster;
}

/** Now and then another club asks about someone on the user's roster. */
export function incomingOffer(l: League) {
  const contextual = l.config.nhlRules && l.config.clubIdentity;
  const deadline = seasonDates(l.season).deadline;
  if (
    contextual &&
    (l.level || (l.phase === "Regular season" && l.config.tradeDeadline && l.date > deadline))
  )
    return;
  const lead =
    contextual &&
    (l.block.length ||
      roster(l, l.user).some((p) => p.request) ||
      (l.phase === "Regular season" && l.config.tradeDeadline && l.date >= addDays(deadline, -13)))
      ? incomingOfferPriority(l)[0]
      : undefined;
  const them = lead
    ? clubOf(l, lead.buyerId)
    : pick(
        l,
        l.clubs.filter((c) => c.id !== l.user),
      );
  const open = roster(l, l.user).filter((p) =>
      contextual ? permitsInquiry(l, p, them.id) : !clauseStops(l, p, them.id),
    ),
    offered = open.filter((p) => l.block.includes(p.id));
  // Clubs ask about players they know are available first.
  const wants = lead
    ? l.players[lead.targetId]
    : pick(l, offered.length && roll(l) < 0.7 ? offered : open);
  if (!wants) return;
  const recent = recentlyTraded(l);
  const value = playerValue(l, wants, l.user);
  const options = [
    ...roster(l, them.id)
      .filter(
        (p) =>
          (!lead || lead.counterpartIds.includes(p.id)) &&
          canShop(l, p, recent) &&
          (contextual ? permitsInquiry(l, p, l.user) : !clauseStops(l, p, l.user)) &&
          Math.abs(hit(p) - hit(wants)) < l.config.cap * 0.05,
      )
      .map((p) => ({ k: "p", id: p.id, v: playerValue(l, p, l.user) })),
  ].filter((o) => o.v > value * 0.6 && o.v < value * 1.15);
  if (!options.length) return;
  const main = pick(l, options);
  const price = pickPrices(l);
  const picks =
    main.v < value
      ? unlockedPicks(l, them.id)
          .filter((k) => k.round <= 4)
          .sort(
            (a, b) =>
              Math.abs(price(a, l.user) - (value - main.v)) -
              Math.abs(price(b, l.user) - (value - main.v)),
          )
          .slice(0, 1)
          .map((k) => k.id)
      : [];
  const deal: Deal = {
    id: "d" + ++l.serial,
    date: l.date,
    clubs: [them.id, l.user],
    players: [[main.id], [wants.id]],
    picks: [picks, []],
  };
  // A club short of room to make it fit keeps part of the salary.
  for (const share of [0.25, 0.5])
    if (judge(l, deal).problems.some((p) => p.includes("over the cap")))
      deal.retain = { [main.id]: share };
  // Clubs like to tie a high pick to how the player works out for them.
  for (const id of picks) {
    const k = l.picks.find((x) => x.id === id)!;
    const t = termChoices(l, k, them.id, l.user, [wants.id], "cpu");
    if (k.round <= 2 && t.length && roll(l) < 0.4) deal.terms = { [id]: pick(l, t) };
  }
  if (judge(l, deal).problems.length) return;
  // The offering GM must also accept the deal from the other side.
  if (
    l.config.nhlRules &&
    !judge(l, {
      ...deal,
      clubs: [l.user, them.id],
      players: [[wants.id], [main.id]],
      picks: [[], picks],
    }).ok
  )
    return;
  if (l.config.nhlRules && l.config.clubIdentity) {
    if (repeatedProposal(l, deal)) return;
  }
  l.offers.unshift(deal);
  if (l.offers.length > 8) l.closedOffers = closeOffers(l, l.offers.splice(8));
  tell(
    l,
    "Trade",
    `${clubName(them)} make an offer`,
    `They want ${wants.name}. The offer stays open for a week.`,
    wants.id,
  );
}

// Free agents signed by other clubs
/** Days without a new offer after which a free agent no longer waits for the user */
const COURTED = 5;
/** The user is negotiating with this free agent, so another club has to bid instead of signing at once. */
export const courted = (l: League, p: Player) => {
  const talk = l.talks[p.id];
  return !!talk?.on && talk.until <= l.date && daysBetween(talk.on, l.date) <= COURTED;
};
/** Puts an offer on the table, if it is better than the one that is there. Everyone has the same deadline. */
function bid(l: League, p: Player, clubId: string, terms: Terms) {
  const old = bidFor(l, p.id);
  const next: Bid = {
    playerId: p.id,
    clubId,
    ...entryTerms(l, p, terms),
    until: old?.until ?? addDays(l.date, 2 + Math.floor(roll(l) * 3)),
  };
  if (old && (old.clubId === clubId || scoreOf(l, p, next) <= scoreOf(l, p, old))) return;
  l.bids = [...(l.bids ?? []).filter((b) => b !== old), next];
  if (!courted(l, p)) return;
  tell(
    l,
    "Contract",
    `${p.name} has ${old ? "a better" : "another"} offer`,
    `${clubName(clubOf(l, clubId))} offer ${money(next.salary)} for ${next.years} year${next.years > 1 ? "s" : ""}. The player decides on ${shortDate(next.until)}. Beat it before then, or lose them.`,
    p.id,
  );
}
/** Runs once a day. A free agent who has waited long enough signs with the club that made the offer. */
export function settleBids(l: League) {
  for (const b of l.bids ?? []) {
    const p = l.players[b.playerId];
    if (p?.status === "free" && l.date < b.until) continue;
    l.bids = l.bids!.filter((x) => x !== b);
    if (p?.status !== "free") continue;
    const notify = !!l.talks[p.id]?.on;
    const cap = payroll(l, b.clubId),
      name = clubName(clubOf(l, b.clubId));
    if (
      b.salary > cap.space ||
      cap.count >= l.config.roster ||
      (l.config.nhlRules && cap.contracts >= contractLimit) ||
      reserveListBlock(l, cap)
    ) {
      if (notify)
        tell(l, "Contract", `${p.name} is still available`, `${name} withdrew their offer.`, p.id);
      continue;
    }
    const { salary, years, clause } = b;
    sign(l, p, b.clubId, { salary, years, ...(clause && { clause }) });
    if (notify)
      tell(
        l,
        "Contract",
        `${p.name} signs elsewhere`,
        `${name} get the player for ${money(salary)} over ${years} year${years > 1 ? "s" : ""}.`,
        p.id,
      );
  }
}
const signWith = (l: League, p: Player, clubId: string, terms: Terms) => sign(l, p, clubId, terms);
export function clubsShop(l: League, tries: number, only?: string) {
  const free = Object.values(l.players)
    .filter((p) => p.status === "free" && ageOf(l, p) >= 20)
    .sort((a, b) => quality(b) - quality(a))
    .slice(0, 160);
  for (let i = 0; i < tries; i++) {
    const club = only ? clubOf(l, only) : pick(l, l.clubs);
    if (club.id === l.user) continue;
    const cap = payroll(l, club.id),
      own = roster(l, club.id);
    // An offer that is still open keeps its money and its place on the roster.
    const open = (l.bids ?? []).filter((b) => b.clubId === club.id);
    if (l.config.nhlRules && cap.contracts + open.length >= contractLimit) continue;
    if (reserveListBlock(l, cap, open.length)) continue;
    cap.space -= open.reduce((n, b) => n + b.salary, 0);
    const below = cap.used < l.config.floor;
    const spots = l.config.roster - cap.count - open.length;
    const depth = Object.fromEntries(
      (["G", "D", "C", "W"] as const).map((g) => [
        g,
        own.filter((p) => group(p.position) === g).sort((a, b) => quality(b) - quality(a)),
      ]),
    );
    let best: Player | undefined,
      top = 0;
    for (const p of free) {
      if (p.status !== "free" || open.some((b) => b.playerId === p.id)) continue;
      const g = group(p.position),
        same = depth[g],
        age = ageOf(l, p);
      // What the club gains over the last player who dresses at this position
      const over = quality(p) - (same[dressed[g] - 1] ? quality(same[dressed[g] - 1]) : 58);
      if (same.length > dressed[g] + 2 && over < 4) continue;
      if (over <= 0 || (spots <= 0 && over < 2)) continue;
      const smart = !ratingOnly.has(club.id);
      let gain = smart ? gained(same, p) : over;
      if (club.plan === "Rebuilding" && age > 30) gain -= 4;
      // Players and their home club look for each other, some more than others.
      if (p.home) gain += p.home === club.id ? 5 : -2 * trait(p.id, 33);
      if (gain <= top) continue;
      const keep = Math.max(0, spots - 1) * l.config.minimum * 1.5;
      const { salary } = asks(l, p, club.id);
      if (salary > cap.space - keep) continue;
      // Money spent here is missing elsewhere, unless the club has to reach the floor anyway.
      if (smart && !below) gain -= ((salary - l.config.minimum) / l.config.cap) * 100 * perCap;
      if (gain <= top) continue;
      best = p;
      top = gain;
    }
    if (!best) continue;
    const ask = asks(l, best, club.id);
    const years = clamp(ask.years - Number(roll(l) < 0.35), 1, 8);
    // A free agent the user talks to hears both clubs. With a full roster the club looks elsewhere.
    const waits =
      (l.phase === "Free agency" && l.date === seasonDates(l.season).market) ||
      courted(l, best) ||
      !!bidFor(l, best.id);
    if (waits && spots <= 0) continue;
    if (spots <= 0 && !entryDeal(best, l)) {
      const last = depth[group(best.position)].at(-1);
      if (!last || last.injury || last.contract!.years > 2) continue;
      if (l.config.nhlRules) {
        if (!available(l, last) || cannotMoveDown(l, last)) continue;
        toMinors(l, last);
      } else {
        interruptLetter(l, last);
        last.status = "minors";
      }
    }
    (waits ? bid : signWith)(l, best, club.id, {
      // A club that has to reach the salary floor pays more.
      salary: below
        ? Math.min(maxSalary(l), Math.round((ask.salary * 1.15) / 25000) * 25000)
        : ask.salary,
      years,
      ...(quality(best) >= rated.leading &&
        ageOf(l, best) >= 27 &&
        years >= 3 &&
        roll(l) < 0.45 && { clause: usualClause(best) }),
    });
  }
}

/** CPU listing membership controls rumor generation and the simulation calendar. */
export function tradeBlock(l: League) {
  return listings(l, false);
}
/** Possible targets inferred from announced usage, contract situation and public results. */
export function publicTradeBlock(l: League) {
  return listings(l, true);
}
function listings(l: League, projected: boolean): { p: Player; reason: string }[] {
  if (l.phase === "Playoffs") return [];
  const recent = recentlyTraded(l);
  // Announced deployment, dated performance and contract control are public.
  // The public list cannot be a probe into a club's private reserve price.
  const estimates = new Map<string, number | null>();
  const estimate = (p: Player) => {
    if (!estimates.has(p.id)) estimates.set(p.id, proKnowledge(l, p, "")?.midpoint ?? null);
    return estimates.get(p.id) ?? null;
  };
  const order = (a: { p: Player }, b: { p: Player }) =>
    !projected
      ? quality(b.p) - quality(a.p)
      : (estimate(b.p) ?? -1) - (estimate(a.p) ?? -1) ||
        hit(b.p) - hit(a.p) ||
        a.p.id.localeCompare(b.p.id);
  if (l.config.nhlRules && l.config.clubIdentity) {
    return l.clubs
      .filter((c) => c.id !== l.user)
      .flatMap((c) => {
        const own = roster(l, c.id);
        if (!projected) own.sort((a, b) => quality(b) - quality(a));
        const lines = projected ? c.lines : undefined;
        const dressed = new Set(
          lines ? [...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies] : [],
        );
        const leading = new Set(
          lines ? [...lines.forwards[0], ...lines.defence[0], lines.goalies[0]] : [],
        );
        const cap = payroll(l, c.id);
        const candidates = own.flatMap((p) => {
          if (!p.contract || !(projected ? listingCooldownCleared : canShop)(l, p, recent, cap))
            return [];
          if (p.request) return [{ p, reason: "Asked for a trade", priority: 10 }];
          const observed = projected ? estimate(p) : null;
          const grade = !projected ? quality(p) : observed === null ? null : qualityOf(observed);
          if (
            (!projected && isStar(p)) ||
            (observed !== null && observed >= 88) ||
            (leading.has(p.id) && (observed === null || yearsLeft(p) > 1)) ||
            ageOf(l, p) < 25 ||
            p.contract.next ||
            !healthy(l, p) ||
            clauseStops(l, p, l.user) ||
            (grade !== null && grade < rated.replacement)
          )
            return [];
          const age = ageOf(l, p);
          const unit = (q: Player) =>
            q.position === "G" ? "G" : q.position.endsWith("D") ? "D" : "F";
          const rank = projected ? -1 : own.filter((q) => unit(q) === unit(p)).indexOf(p);
          const surplus = projected
            ? !!lines && !dressed.has(p.id)
            : rank >= { G: 2, D: 6, F: 12 }[unit(p)];

          const rental = yearsLeft(p) === 1 && !restricted(l, p);
          const costly =
            cap.space < l.config.cap * 0.035 &&
            hit(p) > l.config.cap * 0.025 &&
            grade !== null &&
            grade < rated.leading &&
            hit(p) > worth(grade, l.config) * 1.2;
          const priority =
            rental && c.plan === "Rebuilding"
              ? 4
              : costly
                ? 3
                : surplus
                  ? 2
                  : rental &&
                      age >= 29 &&
                      c.plan === "Building" &&
                      grade !== null &&
                      grade < rated.good
                    ? 1
                    : 0;
          if (!priority) return [];
          return [
            {
              p,
              reason: [
                "",
                "Expiring contract",
                "Outside the regular lineup",
                "Needs cap space",
                "Rebuilding with a pending free agent",
              ][priority],
              priority,
            },
          ];
        });
        const limit = c.plan === "Rebuilding" ? 3 : c.plan === "Building" ? 2 : 1;
        return candidates
          .sort(
            (a, b) =>
              b.priority - a.priority ||
              youthBias(l, c.id) * (ageOf(l, b.p) - ageOf(l, a.p)) ||
              a.p.id.localeCompare(b.p.id),
          )
          .filter((v, i) => i < limit || !!v.p.request)
          .map(({ p, reason }) => ({ p, reason }));
      })
      .sort(order);
  }
  return Object.values(l.players)
    .filter(
      (p) =>
        p.status === "club" &&
        p.contract &&
        p.clubId !== l.user &&
        (projected
          ? listingCooldownCleared(l, p, recent) &&
            (p.request || estimate(p) === null || qualityOf(estimate(p)!) >= rated.useful)
          : canShop(l, p, recent) && quality(p) >= rated.useful),
    )
    .flatMap((p) => {
      const club = clubOf(l, p.clubId),
        age = ageOf(l, p);
      const reason = p.request
        ? "Asked for a trade"
        : club.plan === "Rebuilding" && age >= 28
          ? "The club is rebuilding"
          : (!projected || estimate(p) !== null) &&
              hit(p) > worth(projected ? qualityOf(estimate(p)!) : quality(p), l.config) * 1.35 &&
              hit(p) > l.config.cap * 0.02
            ? "Paid above his level"
            : "";
      return reason ? [{ p, reason }] : [];
    })
    .sort(order);
}
export function toggleBlock(l: League, playerId: string): League {
  if (l.players[playerId]?.clubId !== l.user) throw Error("That player is not yours.");
  return {
    ...l,
    block: l.block.includes(playerId)
      ? l.block.filter((id) => id !== playerId)
      : [...l.block, playerId],
  };
}
/** When a club loses an unsigned player: at training camp, the 20th of September. */
export function rightsUntil(l: League, p: Player): string {
  const next = l.date < seasonDates(l.season - 1).camp ? l.season - 1 : l.season;
  let { camp } = seasonDates(next);
  if (entryDeal(p, l))
    while (ageOf({ ...l, date: camp }, p) < 22) camp = `${+camp.slice(0, 4) + 1}${camp.slice(4)}`;
  return camp;
}
/** Everything about a deal in one line, the same on every page */
export function dealText(l: League, p: Player): string {
  if (p.ahlDeal) {
    const { salary, through } = p.ahlDeal;
    return [
      "AHL SPC",
      salary ? dollars(salary) : "Pay undisclosed",
      through ? "Through " + (through + 1) : "Term undisclosed",
    ].join(" · ");
  }
  if (!p.contract)
    return p.status === "rights"
      ? p.clubId
        ? `Unsigned, rights until ${shortDate(rightsUntil(l, p))} ${rightsUntil(l, p).slice(0, 4)}`
        : "Unsigned"
      : "No contract";
  const c = p.contract,
    ends = endsIn(l, p);
  const age = ageOf({ ...l, date: `${ends}-06-30` }, p);
  return [
    `${money(hit(p))} × ${c.years} year${c.years > 1 ? "s" : ""}`,
    ...(payText(c) ? [dollars(c.salary) + " NHL, " + payText(c)] : []),
    ...(c.next
      ? [
          `then ${money(c.next.salary)} x ${c.next.years}${payText(c.next) ? ", " + payText(c.next) : ""}`,
        ]
      : []),
    `ends ${ends}, ${age < 27 ? "restricted" : "unrestricted"}`,
    ...(c.entry ? ["entry level"] : []),
    ...(c.clause ? [clauseText(l, p).replace(/^\w/, (x) => x.toLowerCase())] : []),
    ...(c.retained ?? []).map((r) => `${clubOf(l, r.clubId).short} pay ${money(r.amount)}`),
  ].join(", ");
}
