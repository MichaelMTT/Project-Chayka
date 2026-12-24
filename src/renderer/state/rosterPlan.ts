import { useState } from "react";
import { signed } from "../models/format";
import type { League, Player } from "../types";

export type Assignment = "NHL" | "AHL";

export type Plan = Record<number, Assignment>;

export function usePlan(d: League) {
  const key = "roster-v1-" + d.version;
  const [plan, set] = useState<Plan>(() =>
    // Older versions could also plan scratches. Front office handles those now.
    Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(key) || "{}")).filter(([, v]) => v === "NHL" || v === "AHL")) as Plan,
  );
  function update(next: Plan) {
    localStorage.setItem(key, JSON.stringify(next));
    set(next);
  }
  return { plan, update };
}

export const assigned = (p: Player, d: League, plan: Plan) =>
  plan[p.playerId] === "AHL"
    ? d.overview.affiliate
    : plan[p.playerId]
      ? d.controlledTeam
      : p.team;

const own = (d: League) =>
  d.players.filter((p) => p.owner === d.controlledTeam && signed(p));

export function charge(p: Player, d: League, plan: Plan) {
  if (!(p.salary > 0)) return null;
  if (assigned(p, d, plan) === d.controlledTeam) return p.salary;
  if (p.typeCode === 1) return 0;
  if (p.typeCode !== 0 || !d.overview.minimum) return null;
  return Math.max(0, p.salary - d.overview.minimum - 375000);
}

export function payroll(d: League, plan: Plan = {}) {
  const charges = own(d).map((p) => charge(p, d, plan));
  return !charges.length || charges.includes(null)
    ? null
    : charges.reduce<number>((s, v) => s + (v ?? 0), 0);
}
