import type { League, Player } from "../types";

export const cash = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

export const signed = (p: Player) => p.statusCode === 0 && p.term > 0;

export const pos = (p: Player) =>
  [p.position, p.bio.secondary].filter(Boolean).join("/");

export const age = (p: Player, d: League) => {
  const now = d.overview.simulationDate,
    b = p.bio.birth;
  if (!now || !b || b > now) return null;
  return (
    +now.slice(0, 4) - Number(b.slice(0, 4)) - Number(now.slice(5) < b.slice(5))
  );
};

const lookup = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export const matches = (s: string, q: string) => lookup(s).includes(lookup(q));

export const breakdown = (p: Player) =>
  signed(p)
    ? (p.salary > 0 ? cash(p.salary) : "Salary unavailable") +
      " · " +
      p.term +
      " yr · " +
      (["One-way", "Two-way"][p.typeCode] ?? "Type unknown")
    : p.statusCode === 1
      ? "Unsigned"
      : "Contract unavailable";

export const seasonName = (year: number) => year + "/" + String(year + 1).slice(-2);

export const categories: Record<number, string> = {
  0: "Regular",
  9: "Preseason",
  4: "Playoffs",
};

export const leagues: Record<number, string> = { 0: "NHL", 1: "AHL" };

export const skater = {
  points_pg: "PTS/G",
  goals_pg: "G/G",
  gp: "GP",
  goals: "G",
  assists: "A",
  points: "PTS",
  plus_minus: "+/-",
  pim: "PIM",
  shots: "S",
  shot_pct: "S%",
  gwg: "GWG",
  ppg: "PPG",
  ppp: "PPP",
  hits: "HIT",
  blocks: "BLK",
  toi_avg: "TOI/G",
};

export const goalieNote = "W includes regulation, overtime and shootout wins. OTL includes shootout losses. Relief appearances can end without a decision. Unverified win totals are blank.";

export const goalie = {
  saves_pg: "SV/G",
  gp: "GP",
  wins: "W",
  losses: "L",
  otl: "OTL",
  shutouts: "SO",
  goals_against: "GA",
  shots_against: "SA",
  saves: "SV",
  save_pct: "SV%",
  gaa: "GAA",
  minutes: "MIN",
};

export function fmt(key: string, v: number | null) {
  if (v == null) return "—";
  if (key === "toi_avg")
    return (
      Math.floor(v / 60) + ":" + String(Math.floor(v % 60)).padStart(2, "0")
    );
  if (key.endsWith("_pg") || key === "save_pct") return v.toFixed(3);
  if (key === "gaa") return v.toFixed(2);
  if (key === "shot_pct" || key === "fo_pct") return (100 * v).toFixed(1) + "%";
  if (key.endsWith("_60")) return v.toFixed(2);
  return String(v);
}
