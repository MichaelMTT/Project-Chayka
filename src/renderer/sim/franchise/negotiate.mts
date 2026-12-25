import { clamp } from "./core.mts";
import { trait } from "./form.mts";
import type { ClauseKind, League, Player } from "./types.mts";

/**
 * How contract talks move. All prices are shares of what the player is worth to the club, so a price
 * agreed today still makes sense when the market moves. See docs/CONTRACTS.md.
 */
export type Terms = { salary: number; years: number; clause?: ClauseKind };
export type Wish = { salary: number; years: number };
export type Talk = League["talks"][string];

/** What a clause is worth to a player, as a share of the salary */
export const clauseValue: Record<ClauseKind, number> = { NMC: 0.05, NTC: 0.035, "M-NTC": 0.02 };
const termCost = (entry: boolean) => (entry ? 0.1 : 0.022);
/** One number for an offer: the pay, less for a term the player does not want, more for a clause. */
export const offerWorth = (wish: Wish, o: Terms, entry: boolean) =>
  o.salary / wish.salary -
  Math.abs(o.years - wish.years) * termCost(entry) +
  (o.clause ? clauseValue[o.clause] : 0);
/** The salary that makes an offer with this term and clause worth `value` */
export const salaryFor = (
  wish: Wish,
  value: number,
  years: number,
  clause: ClauseKind | undefined,
  entry: boolean,
) =>
  Math.ceil(
    (wish.salary *
      (value +
        Math.abs(years - wish.years) * termCost(entry) -
        (clause ? clauseValue[clause] : 0))) /
      25000 -
      1e-6,
  ) * 25000;

export const lowball = 0.18;
/** Where the player stands: what he asks for now, and the least he would take. */
export function stance(p: Player, talk: Talk | undefined, entry: boolean) {
  const heat = talk?.heat ?? 0;
  const reserve = entry ? 0.98 : 0.9 + 0.07 * trait(p.id, 42) + heat;
  const open = entry ? 1 : 1.04 + 0.08 * trait(p.id, 41);
  return {
    demand: Math.max(reserve, talk?.at ?? open),
    reserve,
    patience: talk?.patience ?? 4 + Math.round(trait(p.id, 43) * 2),
  };
}
export type Round = { accept: boolean; ended: boolean; insult: boolean; talk: Talk };
/** Answers one offer. Better offers are met part of the way, and poor ones cost patience. */
export function answer(p: Player, before: Talk | undefined, value: number, entry: boolean): Round {
  const s = stance(p, before, entry);
  const talk: Talk = { rounds: (before?.rounds ?? 0) + 1, until: "", heat: before?.heat ?? 0 };
  if (value >= s.demand - 0.005) return { accept: true, ended: false, insult: false, talk };
  const last = before?.last;
  const insult = value < s.reserve - lowball;
  const better = last === undefined || value > last + 0.003;
  let demand = s.demand,
    patience = s.patience - (insult ? 2 : 1);
  if (insult) talk.heat = clamp((talk.heat ?? 0) + 0.02, 0, 0.06);
  else if (better)
    demand -=
      (s.demand - s.reserve) * (0.35 + clamp(last === undefined ? 0 : (value - last) * 4, 0, 0.3));
  const ended = patience <= 0;
  return {
    accept: false,
    ended,
    insult,
    talk: { ...talk, at: demand, last: value, ...(!ended && { patience }) },
  };
}
