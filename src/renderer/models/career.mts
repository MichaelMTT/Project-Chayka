import type { Player } from "../types";
export const journalKey = (career: string) =>
  "blue-gm-journal-v1/" + JSON.stringify(career);
export function bests(rows: { year: number; points: number }[]) {
  const map = new Map<number, number>();
  for (const r of rows)
    if (Number.isFinite(r.points))
      map.set(r.year, Math.max(map.get(r.year) ?? 0, r.points));
  return [...map].sort(([a], [b]) => a - b);
}
export function dueWithin(day: string | null, due: string | null, n: number) {
  if (!day || !due) return false;
  const days = (Date.parse(due) - Date.parse(day)) / 86400000;
  return days >= 0 && days <= n;
}
export function follow(id: string, players: Player[]) {
  const [number, birth, name] = JSON.parse(id);
  const choices = players.filter(
    (p) =>
      p.bio.birth === birth &&
      ((number > 0 && p.playerId === number) || p.name === name),
  );
  const match =
    choices.length === 1 &&
    birth &&
    choices[0].name === name &&
    choices[0].playerId === number
      ? choices[0]
      : undefined;
  return { match, choices };
}
export const defaults = { points: 50, cap: 95, term: 1, days: 14 };
export type Thresholds = typeof defaults;
export function thresholds(career: string) {
  try {
    const data = JSON.parse(
      localStorage.getItem(journalKey(career) + "/limits") || "{}",
    );
    return { ...defaults, ...data } as Thresholds;
  } catch {
    return defaults;
  }
}
