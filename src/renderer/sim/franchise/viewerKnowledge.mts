import { proKnowledge } from "./proKnowledge.mts";
import { overall } from "./core.mts";
import type { League, Player, ScoutView } from "./types.mts";
import { combineViews, newestView } from "./scoutViews.mts";
import { validDate } from "./publicProspects.mts";
import { TELLS } from "./scouting.mts";
import { daysBetween } from "./core.mts";

// Never fall back to a synthetic unseen estimate or mix pro reports into
// draft observations. Retain the opinions of scouts who have since left.
export function savedOpinion(l: League, id: string, include?: (v: ScoutView) => boolean) {
  const views = Object.fromEntries(
    Object.entries(l.scouting.views?.[id] ?? {}).filter(
      ([key, v]) =>
        !key.startsWith("pro:") &&
        Array.isArray(v) &&
        validDate(v[0]) &&
        v[0] <= l.date &&
        v.slice(2, 8).every(Number.isFinite) &&
        v.length >= 8 &&
        v[5] > 0 &&
        v[7] > 0 &&
        (!include || include(v)),
    ),
  );
  const date = newestView(views);
  if (!date) return;
  const coverage = Math.min(
    l.scouting.knowledge[id] ?? 0,
    Math.max(...Object.values(views).map((v) => v[7])),
  );
  if (!(coverage > 0 && coverage <= 100)) return;
  const v = combineViews(l, views, date, coverage, Math.round(coverage) >= TELLS);
  return { date, coverage, v, looks: Object.values(views).reduce((n, row) => n + row[5], 0) };
}
import { unsignedRights } from "./unsignedRights.mts";
export { unsignedRights };
// Independent from the simulation's internal valuation. Neither draft ownership
// nor a default staff projection is evidence of a scouting visit.
export function rightsKnowledge(l: League, p: Player) {
  if (!unsignedRights(p)) return null;
  const observation = savedOpinion(l, p.id);
  if (!observation) return { label: "?", peak: "?", confidence: "Unknown", date: null, band: null };
  const { v, looks, date, coverage } = observation;
  const grade = (n: number) =>
    n >= 85 ? "A" : n >= 75 ? "B" : n >= 65 ? "C" : n >= 55 ? "D" : "E";
  const recent = daysBetween(date, l.date) <= 180;
  const range = looks >= 2 && coverage >= 40 && v.confidence !== "Low";
  const best = range && recent && looks >= 3 && coverage >= 75 && v.confidence === "High";
  const show = (i: number, b: [number, number]) =>
    best
      ? "~" + Math.max(30, Math.min(99, Math.round(v.estimate[i])))
      : range
        ? b.join("-")
        : grade(v.estimate[i]);
  return {
    label: show(0, v.now),
    peak: show(1, v.ceiling),
    confidence: v.confidence,
    date,
    band: range ? v.ceiling : null,
  };
}

export function viewerKnowledge(l: League, p: Player) {
  return rightsKnowledge(l, p) ?? proKnowledge(l, p);
}
export function visibleOverall(l: League, p: Player) {
  if (unsignedRights(p) || p.status === "pool") return null;
  const pro = proKnowledge(l, p);
  return pro ? pro.midpoint : overall(p);
}
export const byVisibleOverall = (l: League, a: Player, b: Player) =>
  (visibleOverall(l, b) ?? -1) - (visibleOverall(l, a) ?? -1) ||
  a.name.localeCompare(b.name) ||
  a.id.localeCompare(b.id);
