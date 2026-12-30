import { clamp } from "./core.mts";
import { trait } from "./form.mts";
import type { ClauseKind, League, Player, PromiseKind } from "./types.mts";
import { agentOf, styles } from "./wants.mts";

/**
 * How contract talks move. All prices are shares of what the player is worth to the club, so a price
 * agreed today still makes sense when the market moves. See docs/CONTRACTS.md.
 */
export type Terms = {
  twoWay?: boolean;
  minorSalary?: number;
  assign?: boolean;
  salary: number;
  years: number;
  clause?: ClauseKind;
  promise?: PromiseKind;
};
/** What counts for this player: the cost of a year too many or too few, clauses and promises */
export type Lean = {
  term: number;
  clause: number;
  promises?: Partial<Record<PromiseKind, number>>;
};
export type Wish = { salary: number; years: number; lean?: Lean };
export type Talk = League["talks"][string];

/** What a clause is worth to a player, as a share of the salary */
export const clauseValue: Record<ClauseKind, number> = { NMC: 0.05, NTC: 0.035, "M-NTC": 0.02 };
const termCost = (wish: Wish, entry: boolean) => (entry ? 0.1 : (wish.lean?.term ?? 0.022));
const clauseWorth = (wish: Wish, clause: ClauseKind | undefined) =>
  clause ? clauseValue[clause] * (wish.lean?.clause ?? 1) : 0;
const promised = (wish: Wish, kind: PromiseKind | undefined) =>
  (kind && wish.lean?.promises?.[kind]) || 0;
/**
 * One number for an offer: the pay, less for a term the player does not want, more for a clause or a
 * promise the player cares about.
 */
// A lower affiliate salary makes a split contract less attractive.
const splitCost = (wish: Wish, entry: boolean, rate?: number) =>
  entry || !rate ? 0 : 0.08 * Math.max(0, 1 - rate / wish.salary);
export const offerWorth = (wish: Wish, o: Terms, entry: boolean) =>
  o.salary / wish.salary -
  splitCost(wish, entry, o.minorSalary) -
  Math.abs(o.years - wish.years) * termCost(wish, entry) +
  clauseWorth(wish, o.clause) +
  promised(wish, o.promise);
/** The salary that makes an offer with this term, clause and promise worth `value` */
export const salaryFor = (
  wish: Wish,
  value: number,
  years: number,
  clause: ClauseKind | undefined,
  entry: boolean,
  promise?: PromiseKind,
  minorSalary?: number,
) =>
  Math.ceil(
    (wish.salary *
      (value +
        splitCost(wish, entry, minorSalary) +
        Math.abs(years - wish.years) * termCost(wish, entry) -
        clauseWorth(wish, clause) -
        promised(wish, promise))) /
      25000 -
      1e-6,
  ) * 25000;

export const lowball = 0.18;
/** What negotiations that end without a deal cost: on the least the player takes, and in morale */
export const failure = { heat: 0.03, morale: 4 } as const;
const most = { heat: 0.1 } as const;
/**
 * The least comes from another club's offer, and the most from the highest salary there is. `rounds`
 * is how many more offers the agent sits through at the start.
 */
export type Bounds = { rival?: number; most?: number; rounds?: number };
/** Offers an agent sits through. Even one who does not like the club hears two. */
export function patienceOf(p: Player, more = 0) {
  const { rounds } = styles[agentOf(p)];
  return Math.max(2, rounds[0] + Math.round(trait(p.id, 43) * rounds[1]) + more);
}
/** Where the player stands: what they ask for now, and the least they would take. */
export function stance(
  p: Player,
  talk: Talk | undefined,
  entry: boolean,
  { rival = 0, most = Infinity, rounds = 0 }: Bounds = {},
) {
  const heat = talk?.heat ?? 0,
    style = styles[agentOf(p)];
  const least = (entry ? 0.98 : 0.88 + 0.12 * trait(p.id, 42)) + heat;
  const open = entry ? 1 : least + style.opens[0] + style.opens[1] * trait(p.id, 41);
  const reserve = Math.min(most, Math.max(least, rival));
  return {
    demand: Math.min(most, Math.max(reserve, talk?.at ?? open)),
    reserve,
    patience: talk?.patience ?? patienceOf(p, rounds),
  };
}
export type Round = { accept: boolean; ended: boolean; insult: boolean; talk: Talk };
/** Answers one offer. Better offers are met part of the way, and poor ones cost patience. */
export function answer(
  p: Player,
  before: Talk | undefined,
  value: number,
  entry: boolean,
  bounds: Bounds = {},
): Round {
  const s = stance(p, before, entry, bounds);
  const talk: Talk = {
    rounds: (before?.rounds ?? 0) + 1,
    until: "",
    heat: before?.heat ?? 0,
    ...(before?.failed && { failed: before.failed }),
  };
  if (value >= s.demand - 0.005) return { accept: true, ended: false, insult: false, talk };
  const last = before?.last;
  const insult = value < s.reserve - lowball;
  const better = last === undefined || value > last + 0.003;
  let demand = s.demand,
    patience = s.patience - (insult ? 2 : 1);
  if (insult) talk.heat = clamp((talk.heat ?? 0) + 0.02, 0, most.heat);
  else if (better)
    demand -=
      (s.demand - s.reserve) *
      (styles[agentOf(p)].gives + clamp(last === undefined ? 0 : (value - last) * 4, 0, 0.3));
  const ended = patience <= 0;
  // Nothing agreed so far counts any more, and the next time costs more.
  if (ended)
    return {
      accept: false,
      ended,
      insult,
      talk: {
        rounds: 0,
        until: "",
        heat: clamp((talk.heat ?? 0) + failure.heat, 0, most.heat),
        failed: (talk.failed ?? 0) + 1,
      },
    };
  return {
    accept: false,
    ended,
    insult,
    talk: { ...talk, at: demand, last: value, patience },
  };
}
