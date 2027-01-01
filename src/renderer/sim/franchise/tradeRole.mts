import { overall, roster } from "./core.mts";
import type { League, Player } from "./types.mts";

const kind = (p: Player) =>
  p.position === "G" ? "G" : /D$/.test(p.position) ? "D" : p.position === "C" ? "C" : "W";
/** How many of a kind play together, and how many units dress */
const units = { C: [1, 4], W: [2, 4], D: [2, 3], G: [1, 2] } as const;
export type Role = { unit: number; text: string };
/**
 * Where a player would stand at a club among the players of the same position, by overall alone.
 * It is not a trade value, and the club's own lines and tactics may say something else.
 */
export const roleAt = (l: League, p: Player, clubId: string): Role => rolesAt(l, clubId)(p);
/** The same for many players: the club's roster is read once */
export function rolesAt(l: League, clubId: string, read: (p: Player) => number | null = overall) {
  const own = roster(l, clubId).map((p) => ({ id: p.id, kind: kind(p), overall: overall(p) }));
  return (p: Player) => {
    const grade = read(p);
    return grade === null ? { unit: Infinity, text: "Unconfirmed" } : roleAmong(own, p, grade);
  };
}
function roleAmong(
  own: { id: string; kind: string; overall: number }[],
  p: Player,
  mine: number,
): Role {
  const k = kind(p),
    [size, dress] = units[k];
  const better = own.filter((x) => x.id !== p.id && x.kind === k && x.overall > mine).length;
  const unit = Math.floor(better / size) + 1;
  if (unit > dress) return { unit, text: "Extra" };
  if (k === "G") return { unit, text: unit === 1 ? "Starter" : "Backup" };
  return { unit, text: `${k === "D" ? "Pair" : "Line"} ${unit}` };
}
