import type { Position } from "../engine/contract.mts";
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

const weights: Record<"C" | "W" | "D" | "G", Partial<Ratings>> = {
  C: {
    skating: 0.19,
    shooting: 0.19,
    passing: 0.22,
    puck: 0.17,
    defence: 0.11,
    physical: 0.04,
    faceoffs: 0.08,
  },
  W: { skating: 0.22, shooting: 0.27, passing: 0.17, puck: 0.19, defence: 0.09, physical: 0.06 },
  D: { skating: 0.2, shooting: 0.07, passing: 0.18, puck: 0.11, defence: 0.32, physical: 0.12 },
  G: { goaltending: 1 },
};
export const group = (p: Position) =>
  p === "G" ? "G" : p === "C" ? "C" : /D$/.test(p) ? "D" : "W";
export function overallAs(r: Ratings, position: Position) {
  let sum = 0;
  for (const [k, w] of Object.entries(weights[group(position)])) sum += r[k as keyof Ratings] * w;
  return Math.round(sum);
}
export const overall = (p: Player) => overallAs(p.ratings, p.position);
export const clubName = (c: Club) => (c.city + " " + c.nickname).trim();
export const clubOf = (l: League, id: string | null) => l.clubs.find((c) => c.id === id)!;
export const roster = (l: League, clubId: string, status: Player["status"] = "club") =>
  Object.values(l.players).filter((p) => p.clubId === clubId && p.status === status);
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
/** The year in which the player's contract ends, on June 30, with a signed extension counted. */
export const endsIn = (l: League, p: Player) =>
  l.season + Number(l.phase === "Free agency") + yearsLeft(p);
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
export function logMove(l: League, kind: string, text: string, ...clubs: string[]) {
  l.moves.unshift({ date: l.date, kind, text, clubs });
  l.moves.length = Math.min(l.moves.length, 600);
}
