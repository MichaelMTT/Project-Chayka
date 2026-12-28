import { outlooks } from "./growth.mts";
import { projections } from "./projections.mts";
import type { DraftView, League, PeakView, Player } from "./types.mts";

/**
 * What the user's staff expected of their players at each camp, and what they saw in the season
 * before it. An estimate is copied once and never changed, so a page shows what was known then. The
 * true potential is never kept here.
 */
const mine = (l: League) =>
  Object.values(l.players).filter(
    (p) => p.clubId === l.user && ["club", "minors", "rights"].includes(p.status),
  );
/** Most notes kept for one season, the strongest first */
const NOTES = 3;

/** What staff say about the season so far, by player. Read it before the season is filed away. */
export function seasonNotes(l: League): Map<string, string[]> {
  const project = projections(l),
    why = outlooks(l, (p) => {
      const { learns, middle } = project(p);
      return { learns, peak: middle };
    });
  return new Map(
    mine(l).map((p) => [
      p.id,
      why(p)
        .slice(0, NOTES)
        .map((r) => r.text),
    ]),
  );
}
/** Keeps this season's estimates. `l` is changed. */
export function keepPeaks(l: League, notes?: Map<string, string[]>) {
  const project = projections(l),
    kept = l.scouting.peaks ?? {};
  for (const id of Object.keys(kept))
    if (!l.players[id] || l.players[id].status === "retired") delete kept[id];
  for (const p of mine(l)) {
    const { range, confidence } = project(p);
    // Someone who is done growing has nothing left to estimate.
    if (!confidence || kept[p.id]?.at(-1)?.[0] === l.season) continue;
    (kept[p.id] ??= []).push([l.season, ...range, confidence, notes?.get(p.id) ?? []]);
  }
  if (Object.keys(kept).length) l.scouting.peaks = kept;
  else delete l.scouting.peaks;
}

export type PeakYear = {
  season: number;
  /** Overall at that camp */
  overall: number | null;
  range: [number, number];
  confidence: PeakView[3];
  /** What staff saw in the season before */
  notes: string[];
  /** How far the middle of the estimate moved since the one before */
  moved: number | null;
};
const middle = (v: { range: [number, number] }) => (v.range[0] + v.range[1]) / 2;
/** How far the middle of the estimate moved from the first year kept to the last */
export const movedInAll = (years: PeakYear[]) =>
  years.length > 1 ? Math.round(middle(years.at(-1)!) - middle(years[0])) : null;
/** The kept estimates of a player, oldest first */
export function peakYears(l: League, p: Player): PeakYear[] {
  const out: PeakYear[] = [];
  for (const [season, low, high, confidence, notes] of l.scouting.peaks?.[p.id] ?? []) {
    const year = { range: [low, high] as [number, number] },
      last = out.at(-1);
    out.push({
      ...year,
      season,
      confidence,
      notes,
      overall: p.growth.find((g) => g.season === season)?.overall ?? null,
      moved: last ? Math.round(middle(year) - middle(last)) : null,
    });
  }
  return out;
}
/** What scouts said on draft day, for a player the user drafted */
export const draftDay = (l: League, p: Player): DraftView | undefined =>
  p.drafted?.clubId === l.user ? l.scouting.drafted?.[p.id] : undefined;

const words = ["Low", "Moderate", "High"];
/** For checkLeague: whether the kept estimates of a player are sound */
export function validPeaks(v: unknown, season: number): boolean {
  if (!Array.isArray(v) || !v.length) return false;
  let before = -Infinity;
  return v.every((x) => {
    if (!Array.isArray(x) || x.length !== 5) return false;
    const [year, low, high, confidence, notes] = x;
    const ok =
      Number.isSafeInteger(year) &&
      year > before &&
      year <= season &&
      Number.isSafeInteger(low) &&
      Number.isSafeInteger(high) &&
      low >= 0 &&
      low <= high &&
      high <= 99 &&
      words.includes(confidence) &&
      Array.isArray(notes) &&
      notes.length <= NOTES &&
      notes.every((n) => typeof n === "string" && n.length < 80);
    before = year;
    return ok;
  });
}
