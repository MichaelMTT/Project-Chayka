import type { Club, League, Player } from "./types.mts";

export const SCHEMA = 2;
/**
 * Brings a career saved by an earlier version up to date. Schema 2 added suspensions, familiarity,
 * retained salary, arbitration, offer sheets, pick conditions and the affiliate league.
 * It only adds what is missing, so running it again changes nothing.
 */
export function upgrade(v: unknown): unknown {
  const l = v as Omit<League, "schema"> & { schema: number };
  if (!l || typeof l !== "object" || l.schema !== 1) return v;
  const next = structuredClone(l);
  if (next.players && typeof next.players === "object")
    for (const p of Object.values(next.players) as Player[]) if (p) p.suspension ??= null;
  if (Array.isArray(next.clubs)) for (const c of next.clubs as Club[]) if (c) c.together ??= {};
  next.hearings ??= [];
  next.sheets ??= [];
  next.conditions ??= [];
  next.affiliate ??= { schedule: [], stats: {} };
  next.schema = SCHEMA;
  return next;
}
