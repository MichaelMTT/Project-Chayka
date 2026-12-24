import type { MatchReport } from "./contract.mts";

/**
 * A short fingerprint of how a game went: every event in order and the full box score. A replay
 * with the same score but a different game has a different digest.
 * Routine passes are left out, because results without tracking do not list them. Numbers are
 * rounded so the last bits of a float do not matter. The prefix is the version of this recipe.
 */
export function digest(r: MatchReport): string {
  const { finish, score, final, injuries, suspensions, stars } = r;
  const text = JSON.stringify(
    [
      r.matchId,
      finish,
      score,
      final.players,
      final.teams,
      final.byPeriod,
      injuries,
      suspensions ?? [],
      stars,
      // Ids count passes too, so they differ with tracking.
      r.events.filter((e) => e.type !== "pass").map((e) => ({ ...e, id: 0 })),
    ],
    (_, v) => (typeof v === "number" ? Math.round(v * 1e5) / 1e5 : v),
  );
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return "1:" + hex(a) + hex(b);
}
