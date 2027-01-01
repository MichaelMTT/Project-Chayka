import { clamp, daysBetween } from "./core.mts";
import { hash } from "./affiliate.mts";
import { rolling, draftYear, eligibilityFor } from "./draftEligibility.mts";
import {
  observationWeight,
  estimate,
  lookDays,
  combineViews,
  boundEstimate,
  evenly,
} from "./scoutViews.mts";
import { skillOf, viewing } from "./specialities.mts";
import type { League, Player, ScoutView } from "./types.mts";
export const visitGain = (k: number, rating: number) =>
  clamp(k + (rating / 70) * 7 * (1 - k / 130), 0, 100);

// Rotate through the same eligible field, spending four visits per employed
// scout. Keep one compact assessment per player for each scouting department.
// Never advance game RNG or derive priority from generation order.
export function observeDraft(l: League, pool: Player[], interviews?: ReadonlyMap<string, string>) {
  if (l.phase === "Free agency" || !pool.length || !rolling(l) || l.draftVisits?.date === l.date)
    return;
  const year = draftYear(l);
  if (l.draftVisits?.year !== year) l.draftVisits = { year, date: l.date, clubs: {} };
  const books = l.draftVisits;
  books.date = l.date;
  const field = [...pool].sort((a, b) => evenly(a.id, b.id));
  for (const club of l.clubs) {
    if (club.id === l.user) continue;
    const scouts = l.staff.filter((s) => s.clubId === club.id && s.role === "Scout");
    const book = (books.clubs[club.id] ??= {
      cursor: hash([l.config.seed, club.id, year].join("/")) % field.length,
      players: {},
    });
    if (!scouts.length) continue;
    const unavailable = interviews?.get(club.id);
    const visits = unavailable
      ? [...scouts, ...scouts, ...scouts, ...scouts.filter((s) => s.id !== unavailable)]
      : null;
    let used = 0;
    for (let i = 0; i < field.length && used < (visits?.length ?? scouts.length * 4); i++) {
      const p = field[book.cursor++ % field.length];
      const previous = book.players[p.id];
      if (previous && previous[7] >= 95 && daysBetween(previous[0], l.date) < lookDays) continue;
      const scout = visits?.[used] ?? scouts[used % scouts.length];
      used++;
      const counted = !previous || daysBetween(previous[1], l.date) >= lookDays;
      const looks = (previous?.[5] ?? 0) + Number(counted);
      const coverage = visitGain(previous?.[7] ?? 0, scout.rating);
      const skill = skillOf(l, scout, [viewing(p)]);
      const view = estimate(l, p, "club:" + club.id, skill, coverage, looks);
      book.players[p.id] = [
        l.date,
        counted ? l.date : previous[1],
        view.now,
        view.peak,
        0,
        looks,
        skill,
        coverage,
      ];
    }
  }
}
export function draftOpinion(l: League, view?: ScoutView) {
  if (!view) return { now: 50, peak: 60, confidence: "Low" as const };
  const weight = observationWeight(view[0], l.date);
  const opinion = combineViews(l, { department: view }, view[0], view[7], false);
  return {
    now: boundEstimate(50 + (opinion.estimate[0] - 50) * weight),
    peak: boundEstimate(60 + (opinion.estimate[1] - 60) * weight),
    confidence: opinion.confidence,
  };
}

// July opens the next draft year before the season number changes. Retain
// assessments only for known re-entries, without granting a summer visit.
export function carryDraftVisits(l: League) {
  const books = l.draftVisits;
  if (!books) return;
  const year = draftYear(l);
  const keep = new Set(
    Object.values(l.players)
      .filter((p) => p.status === "pool" && eligibilityFor(l, p, year) === "eligible")
      .map((p) => p.id),
  );
  for (const [club, book] of Object.entries(books.clubs)) {
    for (const id of Object.keys(book.players)) if (!keep.has(id)) delete book.players[id];
    if (year !== books.year)
      book.cursor = hash([l.config.seed, club, year].join("/")) % Math.max(1, keep.size);
  }
  books.year = year;
}
