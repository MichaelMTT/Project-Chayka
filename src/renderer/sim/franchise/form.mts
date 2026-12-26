import { group, overall, quality } from "./core.mts";
import { points, savePct } from "./records.mts";
import type { League, Player } from "./types.mts";

/** A fixed number from 0 to 1 for one player and one question. Hidden traits need no saved field. */
export function trait(id: string, salt: number) {
  let h = 2166136261 ^ Math.imul(salt, 0x9e3779b1);
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

type Book = { key: string; map: Map<string, number> };
const books = new WeakMap<League, Book>();
/**
 * How a player's season compares with others of the same quality and position, from -2 to 2. It uses
 * points for skaters and save percentage for goalies, whatever engine played the games.
 */
export function form(l: League, p: Player) {
  const key = l.date + l.phase;
  let book = books.get(l);
  if (book?.key !== key) books.set(l, (book = { key, map: measure(l) }));
  return book!.map.get(p.id) ?? 0;
}
function measure(l: League) {
  const out = new Map<string, number>();
  const rows = Object.entries(l.stats)
    .map(([id, s]) => ({ p: l.players[id], s }))
    .filter((x) => x.p && x.s.gp >= 20);
  for (const kinds of ["C", "W", "D", "G"]) {
    const list = rows
      .filter((x) => kinds.includes(group(x.p.position)))
      .map(({ p, s }) => ({
        id: p.id,
        x: quality(p),
        y: kinds === "G" ? (savePct(s) ?? 0.9) : points(s) / s.gp,
      }));
    if (list.length < 12) continue;
    const mean = (f: (q: (typeof list)[number]) => number) =>
      list.reduce((n, q) => n + f(q), 0) / list.length;
    const mx = mean((q) => q.x),
      my = mean((q) => q.y);
    const slope =
      mean((q) => (q.x - mx) * (q.y - my)) /
      Math.max(
        1e-6,
        mean((q) => (q.x - mx) ** 2),
      );
    const off = list.map((q) => ({ id: q.id, v: q.y - my - slope * (q.x - mx) }));
    const sd = Math.sqrt(off.reduce((n, q) => n + q.v ** 2, 0) / off.length) || 1;
    for (const q of off) out.set(q.id, Math.max(-2, Math.min(2, q.v / sd)));
  }
  return out;
}

/** Awards from the last seasons, newest first */
export const awardsOf = (l: League, id: string, seasons = 2) =>
  l.history
    .filter((h) => h.year > l.season - seasons)
    .flatMap((h) =>
      h.awards.filter((a) => a.playerId === id).map((a) => ({ year: h.year, name: a.name })),
    );
/** Championships won with the club the player was with that season */
export const titles = (l: League, p: Player) =>
  l.history.filter((h) =>
    p.career.some((s) => s.season === h.year && !s.playoffs && s.clubId === h.champion),
  ).length;
/** Full seasons in a row with the present club */
export function service(p: Player) {
  let n = 0;
  for (const s of [...p.career].reverse()) {
    if (s.playoffs) continue;
    if (s.clubId !== p.clubId) break;
    n++;
  }
  return n;
}
