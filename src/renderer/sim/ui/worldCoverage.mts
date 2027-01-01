import { deepest } from "../franchise/database.mts";
import type { League } from "../franchise/types.mts";
import type { Entry, Fixture } from "../franchise/hockeyWorld.mts";

export function coverageLabel(e: Entry) {
  if (e.kind === "missing" || (e.kind === "local" && !e.field)) return "Directory only";
  if (e.kind === "generated") return "Simulated · no scores";
  if (e.kind === "local" && (e.trimmed || deepest(e) === "results")) return "Results only";
  return e.kind === "local" ? "Full · simulated" : "Simulated";
}

const key = "chayka.world.favorites";
let session: string[] | undefined;
export function favoriteLeagues(): string[] {
  if (session) return session;
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(ids)) return ids.filter((id): id is string => typeof id === "string");
  } catch {
    /* Private browsing or stale preferences. */
  }
  return [];
}
export function toggleFavorite(id: string) {
  const list = favoriteLeagues();
  session = list.includes(id) ? list.filter((v) => v !== id) : [id, ...list];
  try {
    localStorage.setItem(key, JSON.stringify(session));
  } catch {
    /* Keep session preferences. */
  }
  return session;
}
export function upcoming(l: League, e: Entry, g: Fixture) {
  if (g.score || g.date < l.date) return false;
  return !(e.kind === "generated" && l.world?.season === l.season && g.date <= l.world.date);
}
