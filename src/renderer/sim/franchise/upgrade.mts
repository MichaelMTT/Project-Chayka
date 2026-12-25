import type { Clause, Club, League, Player } from "./types.mts";

export const SCHEMA = 3;
/**
 * Brings a career saved by an earlier version up to date. Schema 2 added suspensions, familiarity,
 * retained salary, arbitration, offer sheets, pick conditions and the affiliate league.
 * Schema 3 replaced the yes or no no-trade mark with typed clauses.
 * It only adds what is missing, so running it again changes nothing.
 */
export function upgrade(v: unknown): unknown {
  const l = v as Omit<League, "schema"> & { schema: number };
  if (!l || typeof l !== "object" || ![1, 2].includes(l.schema)) return v;
  const next = structuredClone(l);
  if (next.players && typeof next.players === "object")
    for (const p of Object.values(next.players) as Player[]) if (p) p.suspension ??= null;
  if (Array.isArray(next.clubs)) for (const c of next.clubs as Club[]) if (c) c.together ??= {};
  next.hearings ??= [];
  next.sheets ??= [];
  next.conditions ??= [];
  next.affiliate ??= { schedule: [], stats: {} };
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
  next.schema = SCHEMA;
  return next;
}
