import type { Position } from "../engine/contract.mts";
import { average, group, qualityOf } from "../../engine/curve.mts";
import type { Club, League, News, Player, Ratings } from "./types.mts";

/** Every random choice in a career draws from one stored seed, so a save always continues the same way. */
export function roll(l: { rng: number }) {
  const n = (l.rng = (l.rng + 0x6d2b79f5) >>> 0);
  let t = Math.imul(n ^ (n >>> 15), n | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const pick = <T,>(l: { rng: number }, list: readonly T[]) =>
  list[Math.floor(roll(l) * list.length)];
export const between = (l: { rng: number }, a: number, b: number) =>
  a + Math.floor(roll(l) * (b - a + 1));
/** Roughly normal, mean 0 and deviation 1 */
export const bell = (l: { rng: number }) => (roll(l) + roll(l) + roll(l) + roll(l) - 2) * 1.73;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const addDays = (date: string, n: number) =>
  new Date(Date.parse(date + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
export const ageOn = (birth: string, date: string) =>
  +date.slice(0, 4) - +birth.slice(0, 4) - Number(date.slice(5) < birth.slice(5));
export const longDate = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
export const shortDate = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
export const seasonLabel = (year: number) => year + "/" + String(year + 1).slice(-2);

export { group };
export const overallAs = (r: Ratings, position: Position) => Math.round(average(r, position));
/** The number everyone sees */
export const overall = (p: Player) => overallAs(p.ratings, p.position);
/** What that number is worth. Rules that compare, pay or trade players use this one. */
export const quality = (p: Player) => qualityOf(overall(p));
/** What the player could become, on the same scale */
export const promise = (p: Player) => qualityOf(p.potential);
export const clubName = (c: Club) => (c.city + " " + c.nickname).trim();
export const clubOf = (l: League, id: string | null) => l.clubs.find((c) => c.id === id)!;
export const roster = (l: League, clubId: string, status: Player["status"] = "club") =>
  Object.values(l.players).filter((p) => p.clubId === clubId && p.status === status);
/** Group the active rosters in player order for work that visits every club. */
export function activeRosters(l: League) {
  const teams = new Map(l.clubs.map((c) => [c.id, [] as Player[]]));
  for (const p of Object.values(l.players))
    if (p.status === "club" && p.clubId !== null) teams.get(p.clubId)?.push(p);
  return teams;
}
export const expiringContracts = (l: League, clubId: string) =>
  roster(l, clubId).filter((p) => yearsLeft(p) === 1).length;
/** Everyone on the roster counts, also a player on injured reserve. */
export const averageOverall = (l: League, clubId: string) => {
  const all = roster(l, clubId);
  return all.reduce((n, p) => n + overall(p), 0) / Math.max(1, all.length);
};
/** Regular season and playoff games of a whole career, this season's regular games included */
export const careerGames = (l: League, p: Player) =>
  p.career.reduce((n, s) => n + s.gp, 0) + (l.stats[p.id]?.gp ?? 0);
export const healthy = (l: League, p: Player) => !p.injury || p.injury.until <= l.date;
export const onWaivers = (l: League, p: Player) => l.waivers.some((w) => w.playerId === p.id);
/** Healthy, not suspended and not on waivers */
export const available = (l: League, p: Player) =>
  healthy(l, p) && !p.suspension && !onWaivers(l, p);
/** Out for a week or more. The player keeps the salary on the cap and frees a roster spot. */
export const onReserve = (l: League, p: Player) =>
  !!p.injury && p.injury.until >= addDays(l.date, 7);
/** Contracts roll forward on July 1. The season counter follows at training camp. */
export const contractSeason = (l: League) => l.season + Number(l.phase === "Free agency");
/** An entry deal signed at this draft starts on July 1, even in a saved June career. */
export const draftEntryStarts = (p: Player, year: number) =>
  !!p.contract?.entry && p.drafted?.year === year;
export const pendingEntry = (l: League, p: Player) =>
  l.phase === "Draft" && draftEntryStarts(p, l.season + 1);
/** The year in which the player's contract ends, on June 30, with a signed extension counted. */
export const endsIn = (l: League, p: Player) =>
  contractSeason(l) + Number(pendingEntry(l, p)) + yearsLeft(p);
export const yearsLeft = (p: Player) =>
  p.contract ? p.contract.years + (p.contract.next?.years ?? 0) : 0;
/** What the player's own club pays, after anything former clubs kept */
export const hit = (p: Player) =>
  p.contract
    ? p.contract.salary - (p.contract.retained ?? []).reduce((n, r) => n + r.amount, 0)
    : 0;
export const ageOf = (l: League, p: Player) => ageOn(p.birth, l.date);
export const money = (n: number) =>
  !n
    ? "$0"
    : Math.abs(n) >= 1e6
      ? (n < 0 ? "-" : "") + "$" + (Math.abs(n) / 1e6).toFixed(Math.abs(n) >= 1e8 ? 1 : 2) + "M"
      : (n < 0 ? "-" : "") + "$" + Math.round(Math.abs(n) / 1000) + "K";

export const dollars = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
/** Reads what people type or paste: 2500000, $2,500,000, 2.5M, 850k. Null when it is not an amount. */
export function parseMoney(text: string): number | null {
  const m =
    /^\$?\s*(\d{1,3}(?:[,\s\u00a0]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)\s*(k|m|thousand|million)?$/i.exec(
      text.trim(),
    );
  if (!m) return null;
  const unit = m[2]?.[0].toLowerCase();
  const v =
    Number(m[1].replace(/[,\s\u00a0]/g, "")) *
    (unit === "m" ? 1e6 : unit === "k" || unit === "t" ? 1e3 : 1);
  return Number.isFinite(v) ? Math.round(v) : null;
}

export function tell(
  l: League,
  kind: News["kind"],
  title: string,
  body: string,
  playerId?: string,
) {
  l.news.unshift({ id: ++l.serial, date: l.date, kind, title, body, playerId });
  l.news.length = Math.min(l.news.length, 250);
}
/** Save identities in receipt order, independent of later trades, retirements or namesakes. */
export function logPlayers(
  l: League,
  players: Player | Player[],
  kind: string,
  text: string,
  ...clubs: string[]
) {
  logMove(l, kind, text, ...clubs);
  l.moves[0].participants = (Array.isArray(players) ? players : [players]).map(({ id, name }) => ({
    id,
    name,
  }));
}
export function logMove(l: League, kind: string, text: string, ...clubs: string[]) {
  l.moves.unshift({ date: l.date, kind, text, clubs });
  while (l.moves.length > 600) (l.earlierMoves ??= []).push(l.moves.pop()!);
}
