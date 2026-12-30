import { addDays } from "./core.mts";
import type { League, PastOffer } from "./types.mts";

/** The user's offers to a player stay on record this long, and no more than this many. */
const KEPT = { days: 730, each: 8 } as const;

/** Keeps an offer by the user and what came back. Old ones go at the same time. */
export function recordOffer(l: League, playerId: string, offer: Omit<PastOffer, "date">) {
  const all = Object.entries(l.pastOffers ?? {})
    .map(([id, list]): [string, PastOffer[]] => [
      id,
      list.filter((o) => addDays(o.date, KEPT.days) > l.date),
    ])
    .filter(([id, list]) => list.length && l.players[id]);
  const next = Object.fromEntries(all);
  next[playerId] = [...(next[playerId] ?? []), { date: l.date, ...offer }].slice(-KEPT.each);
  l.pastOffers = next;
}
/** What the user offered a player before, newest first */
export const offersTo = (l: League, playerId: string) =>
  [...(l.pastOffers?.[playerId] ?? [])]
    .filter((o) => addDays(o.date, KEPT.days) > l.date)
    .reverse();

const answers = ["accept", "counter", "insult", "ended"];
const clauses = ["NMC", "NTC", "M-NTC"];
export function validPay(o: { salary?: unknown; oneWay?: unknown; minorSalary?: unknown }) {
  return (
    (o.oneWay === undefined || o.oneWay === true) &&
    (o.minorSalary === undefined ||
      (!o.oneWay &&
        Number.isSafeInteger(o.minorSalary) &&
        Number(o.minorSalary) > 0 &&
        Number(o.minorSalary) < Number(o.salary)))
  );
}
const terms = (o: {
  oneWay?: unknown;
  minorSalary?: unknown;
  salary?: unknown;
  years?: unknown;
  clause?: unknown;
}) =>
  validPay(o) &&
  Number.isFinite(o.salary) &&
  Number(o.salary) > 0 &&
  Number.isInteger(o.years) &&
  Number(o.years) > 0 &&
  Number(o.years) <= 8 &&
  (o.clause === undefined || clauses.includes(String(o.clause)));
/** For checkLeague: whether the offers on record are sound */
export const validOffers = (v: unknown, today: string): boolean =>
  !!v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.values(v).every(
    (list) =>
      Array.isArray(list) &&
      list.length <= KEPT.each &&
      list.every(
        (o) =>
          !!o &&
          typeof o === "object" &&
          typeof o.date === "string" &&
          /^\d{4}-\d\d-\d\d$/.test(o.date) &&
          o.date <= today &&
          answers.includes(o.answer) &&
          terms(o) &&
          (o.want === undefined || (!!o.want && terms(o.want))),
      ),
  );
