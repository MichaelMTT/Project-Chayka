import { keepTotals } from "./totals.mts";
import type { Finish, Lines } from "../engine/contract.mts";
import type { Clause, Club, Game, League, Player } from "./types.mts";
import { noAffiliate } from "./affiliate.mts";
import { overall, tell } from "./core.mts";
import { converted, ratingFor } from "../../engine/curve.mts";

export const SCHEMA = 18;
/** The last format before the AHL was played like the NHL. Everything older is brought to it first. */
const BEFORE = 14;
/**
 * Schema 15: AHL games keep a whole result, and the user's lines are part of a bench. A result from
 * before has only its score. Damaged data is left as it is, and checkLeague refuses it.
 */
function wholeAffiliate(l: Omit<League, "schema">): unknown {
  type Old = { lines?: Lines; schedule: (Game & { score?: [number, number]; finish?: Finish })[] };
  const { lines, ...farm } = l.affiliate as unknown as Old & League["affiliate"];
  if (farm.schedule.some((g) => !g || (g.score === undefined) !== (g.finish === undefined)))
    throw Error("The AHL season is damaged.");
  return {
    ...l,
    schema: 15,
    affiliate: {
      ...farm,
      benches: farm.benches ?? (lines ? { [l.user]: { lines } } : {}),
      playoffStats: farm.playoffStats ?? {},
      series: farm.series ?? [],
      past: farm.past ?? [],
      schedule: farm.schedule.map(({ score, finish, ...g }) =>
        score !== undefined && finish !== undefined
          ? {
              ...g,
              result: {
                score,
                finish,
                shots: [0, 0],
                engine: "an earlier version",
                preview: false,
                goals: [],
                stars: [],
                byPeriod: [[], []],
              },
            }
          : g,
      ),
    },
  };
}
export function upgrade(v: unknown): unknown {
  const l = older(v) as Omit<League, "schema"> & { schema: number };
  const bench = (
    l?.schema === BEFORE && Array.isArray(l.affiliate?.schedule) ? wholeAffiliate(l) : l
  ) as typeof l;
  // Schema 16 permits explicit short units. Derive missing ones with the healthy lineup
  // in repairLines, leaving every archived game and manual assignment intact.
  const lines = bench?.schema === 15 ? { ...bench, schema: 16 } : bench;
  // Schema 17 keeps exhibitions separate. Existing calendars stay exactly where they are.
  const camp = lines?.schema === 16 ? { ...lines, schema: 17 } : lines;
  // Older assignments contain no evidence of a separate AHL employment contract.
  return camp?.schema === 17 ? { ...camp, schema: SCHEMA } : camp;
}
/** A damaged player is left as he is. checkLeague refuses the career afterwards. */
function spread(l: League) {
  if (!l.players || typeof l.players !== "object") return;
  const shown = (n: number) => Math.round(ratingFor(n));
  for (const p of Object.values(l.players)) {
    if (!p?.ratings) continue;
    p.ratings = converted(p.ratings, p.position);
    p.potential = Math.max(overall(p), shown(p.potential));
    for (const g of p.growth ?? []) g.overall = shown(g.overall);
  }
  if (Array.isArray(l.news) && l.date)
    tell(
      l,
      "League",
      "Ratings are spread wider",
      "Every player was moved to the new scale once. Nobody became better or worse than anyone else, and contracts stay as they are. Numbers in older messages are from the old scale.",
    );
}
/**
 * Brings a career saved by an earlier version up to date. Schema 2 added suspensions, familiarity,
 * retained salary, arbitration, offer sheets, pick conditions and the affiliate league.
 * Schema 3 replaced the yes or no no-trade mark with typed clauses.
 * Schema 4 replaced the season lines of retired players by totals.
 * Schema 5 spread the ratings as NHL 27 does. Everyone keeps his quality and his place, but the number
 * shown changes: 76 became 77, 80 became 84 and 90 became 91.
 * A career that is up to date comes back unchanged.
 */
function older(v: unknown): unknown {
  const l = v as Omit<League, "schema"> & { schema: number };
  // Opening pick holds only apply when starting a new supplied career.
  if (l?.schema === 13) return { ...l, schema: BEFORE };
  // Both schema 12 branches used optional fields. Preserve whichever terms were saved.
  if (l?.schema === 12) return { ...l, schema: BEFORE };
  // Schema 12 keeps opening estimates on clubs. Older careers retain their negotiated amounts.
  if (l?.schema === 11) return { ...l, schema: BEFORE };
  if (l?.schema === 10) return { ...l, schema: BEFORE };
  if (l?.schema === 9) return { ...l, schema: BEFORE };
  if (l?.schema === 8) return { ...l, schema: BEFORE };
  if (l?.schema === 7) return { ...l, schema: BEFORE };
  if (l?.schema === 6)
    return { ...l, schema: BEFORE, config: l.config && { ...l.config, clubIdentity: false } };
  // Schema 6 opts in at creation only. Never spread schema 5 ratings twice.
  if (l?.schema === 5)
    return { ...l, schema: BEFORE, config: l.config && { ...l.config, nhlRules: false } };
  if (!l || typeof l !== "object" || ![1, 2, 3, 4].includes(l.schema)) return v;
  const next = structuredClone(l);
  if (next.players && typeof next.players === "object")
    for (const p of Object.values(next.players) as Player[]) if (p) p.suspension ??= null;
  if (Array.isArray(next.clubs)) for (const c of next.clubs as Club[]) if (c) c.together ??= {};
  next.hearings ??= [];
  next.sheets ??= [];
  next.conditions ??= [];
  next.affiliate ??= noAffiliate();
  if (next.players && typeof next.players === "object")
    for (const p of Object.values(next.players) as Player[]) {
      const c = p?.contract as (Player["contract"] & { noTrade?: boolean }) | null;
      if (!c || !("noTrade" in c)) continue;
      // The old mark blocked every club, which is what a full no-trade clause does.
      if (c.noTrade) c.clause = { kind: "NTC" } satisfies Clause;
      delete c.noTrade;
    }
  next.waives ??= [];
  next.block ??= [];
  if (next.players && typeof next.players === "object")
    for (const p of Object.values(next.players) as Player[]) if (p) keepTotals(p);
  spread(next as unknown as League);
  if (next.config) next.config.nhlRules = false;
  next.schema = BEFORE;
  return next;
}
