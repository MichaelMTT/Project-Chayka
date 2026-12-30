import { available, clubOf, healthy, onWaivers } from "./core.mts";
import type { Bench, Club, League, LineLock, Player } from "./types.mts";

export type LineSlot = Omit<LineLock, "playerId">;
const same = (a: LineSlot, b: LineSlot) =>
  a.unit === b.unit && a.row === b.row && a.slot === b.slot;
function validSlot(s: LineSlot) {
  return (
    !!s &&
    Number.isInteger(s.row) &&
    Number.isInteger(s.slot) &&
    s.row >= 0 &&
    s.slot >= 0 &&
    (s.unit === "forwards"
      ? s.row < 4 && s.slot < 3
      : s.unit === "defence" && s.row < 3 && s.slot < 2)
  );
}
const fits = (p: Player, s: LineSlot) =>
  s.unit === "defence" ? ["LD", "RD"].includes(p.position) : ["LW", "C", "RW"].includes(p.position);

/** A traded or reassigned player may still be referenced, but cannot dress here. */
export function validLineLocks(l: League, bench: Bench) {
  const locks = bench.lineLocks;
  if (locks === undefined) return true;
  if (!Array.isArray(locks) || locks.length > 18) return false;
  const seen: LineLock[] = [];
  for (const s of locks) {
    if (!validSlot(s) || typeof s.playerId !== "string" || !Object.hasOwn(l.players, s.playerId))
      return false;
    const p = l.players[s.playerId];
    if (!p || !fits(p, s) || seen.some((x) => same(x, s) || x.playerId === s.playerId))
      return false;
    if (bench.lines && bench.lines[s.unit]?.[s.row]?.[s.slot] !== s.playerId) return false;
    seen.push(s);
  }
  return true;
}
function reason(l: League, c: Club, id: string) {
  const p = l.players[id];
  if (!p || p.clubId !== c.id) return "No longer with this club";
  if (p.status !== "club") return "Off this roster";
  if (!healthy(l, p)) return "Injured";
  if (p.suspension) return "Suspended";
  if (onWaivers(l, p)) return "On waivers";
  return "";
}
export function lineLockStatus(l: League, club: Club) {
  return (club.lineLocks ?? []).map((s) => ({ ...s, reason: reason(l, club, s.playerId) }));
}
export function storeLocks(bench: Bench, locks: LineLock[]) {
  if (locks.length) bench.lineLocks = locks;
  else delete bench.lineLocks;
}
/** Explicit, idempotent pin or release. In manual mode move the player first. */
export function setLineLock(l: League, spot: LineSlot, playerId: string | null): League {
  if (!validSlot(spot)) throw Error("Choose a forward line or defense pair slot.");
  const c = clubOf(l, l.user);
  const locks = (c.lineLocks ?? []).filter((x) => !same(x, spot));
  if (playerId !== null) {
    const p = l.players[playerId];
    if (
      !p ||
      p.clubId !== c.id ||
      p.status !== "club" ||
      !available(l, p) ||
      playerId.startsWith("x-") ||
      !fits(p, spot)
    )
      throw Error("Choose an available roster player for this slot.");
    if (locks.some((x) => x.playerId === playerId))
      throw Error("Unlock this player’s other slot first.");
    if (c.lines && c.lines[spot.unit][spot.row][spot.slot] !== playerId)
      throw Error("Move the player into this manual slot before locking it.");
    const { unit, row, slot } = spot;
    locks.push({ unit, row, slot, playerId });
  }
  const n = structuredClone(l);
  storeLocks(clubOf(n, n.user), locks);
  return n;
}
