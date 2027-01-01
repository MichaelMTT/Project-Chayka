import { finnishU20, finnishClubs } from "./finnishU20.mts";
import { czechELJ, czechClubs } from "./czechELJ.mts";
import { canRegister } from "./domesticPath.mts";
import { domesticPlace } from "./domesticSelection.mts";
import { swedenU20 } from "./swedenU20.mts";
import { eligibility } from "./worldEligibility.mts";
import { campus } from "./collegePath.mts";
import type { League, Player } from "./types.mts";
import type { ProspectEligibility } from "./prospectRanks.mts";
import { draftEvidence } from "./draftEvidence.mts";
import { hash } from "./affiliate.mts";
import { clubNames, missingLeagueId } from "./realLeagues.mts";

export const draftYear = (l: League) => l.season + (l.phase === "Free agency" ? 2 : 1);
// CBA Articles 8.4, 8.10. First eligible if 18 by September 15, inclusive.
export function firstDraft(birth: string) {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(birth) ||
    !Number.isFinite(Date.parse(birth)) ||
    new Date(birth).toISOString().slice(0, 10) !== birth
  )
    return null;
  return Number(birth.slice(0, 4)) + 18 + Number(birth.slice(5) > "09-15");
}
export const rolling = (l: League) => Object.keys(l.players).some((id) => id.startsWith("cohort-"));
const na = new Set(["CAN", "USA"]);
export function destination(
  l: League,
  p: Player,
  juniorId = missingLeagueId(p.nation === "FIN" ? finnishU20 : czechELJ),
) {
  if (p.abroad) return { league: "Abroad", team: p.abroad.team };
  if (p.worldOrigin?.id === "person/ohl-calce-2009" && l.date < "2026-11-24")
    return { league: "DEL", team: "Adler Mannheim" };
  if (p.worldOrigin) return p.worldOrigin;
  const school = campus(l, p);
  if (school) return school;
  if (p.collegePath) return;
  if (!l.realCompetitions || p.real || !(p.status === "pool" || (p.drafted && !p.contract))) return;
  if (p.domestic) return domesticPlace(l, p);
  if (
    (p.nation === "CZE" || p.nation === "FIN") &&
    p.id.startsWith("cohort-") &&
    p.position !== "G" &&
    !p.appearances?.some((a) =>
      p.nation === "FIN"
        ? a[1] === "Mestis" || a[1] === "Liiga"
        : a[1] === "Extraliga ledniho hokeje",
    )
  ) {
    const junior = p.nation === "FIN" ? finnishU20 : czechELJ,
      clubs = p.nation === "FIN" ? finnishClubs : czechClubs;
    if (canRegister(p, l.season, junior)) {
      if (l.database && l.database[juniorId] !== "full") return;
      return { league: junior, team: clubs[hash("home/" + p.id) % clubs.length] };
    }
    if (p.appearances?.some((a) => a[1] === junior)) return;
  }
  const league =
    p.nation === "USA"
      ? "USHL"
      : p.nation === "CAN"
        ? ["OHL", "WHL", "QMJHL"][hash(p.id) % 3]
        : p.nation === "SWE"
          ? "HockeyAllsvenskan"
          : p.nation === "FIN"
            ? "Mestis"
            : "Extraliga ledniho hokeje";
  // Inferred placements only. Do not infer exceptional senior registration
  // from a prospect's nationality. A sourced affiliation is handled above.
  if (p.estimatedBirth || !firstDraft(p.birth)) return;
  if (na.has(p.nation)) {
    if (eligibility(league, p.birth, l.season).hold) return;
  } else if (p.birth > l.season - 18 + "-09-01") {
    if (p.nation !== "SWE" || eligibility(swedenU20, p.birth, l.season).hold) return;
    // SIF TB §§4:1–4:5, https://swehockey.se/media/i4rjtabl/taevlingsbestaemmelser-2026-2027-1.pdf#page=20
    // Simulated junior placement only. Keep the existing seeded senior
    // destination when old enough, using the same association where possible.
    const juniors = clubNames(swedenU20);
    const seniors = clubNames(league);
    const hashHome = hash("home/" + p.id);
    const senior = seniors[hashHome % seniors.length];
    return {
      league: swedenU20,
      team: juniors.find((c) => c.startsWith(senior + " ")) ?? juniors[hashHome % juniors.length],
    };
  }
  const teams = clubNames(league);
  return { league, team: teams[hash("home/" + p.id) % teams.length] };
}
export function blockedFromPool(p: Player) {
  return Boolean(
    p.status !== "pool" ||
    p.drafted ||
    p.clubId ||
    p.contract ||
    p.ahlDeal ||
    p.firstDeal ||
    p.career.length ||
    p.minors?.length,
  );
}
export function eligibilityFor(l: League, p: Player, year: number): ProspectEligibility {
  if (blockedFromPool(p)) return "ineligible";
  const first = firstDraft(p.birth);
  if (!first || p.estimatedBirth) return "unknown";
  if (p.real) {
    const verified = draftEvidence.find(
      (x) => p.worldOrigin?.id === "person/" + x.key && x.birth === p.birth && x.name === p.name,
    );
    if (!verified || verified.year !== first) return "unknown";
  }
  if (year < draftYear(l)) return "ineligible";
  if (year < first || year > Math.max(first, draftYear(l))) return "watchlist-only";
  // Our generated CAN/USA cohorts play North American junior hockey. Do not infer
  // residency from citizenship for imported people.
  const north = p.real
    ? draftEvidence.some((x) => x.key === p.worldOrigin?.id.slice(7))
    : na.has(p.nation);
  return year - Number(p.birth.slice(0, 4)) >= (north ? 21 : 22) ? "ineligible" : "eligible";
}
// Search may include future watches as well as the active class. A pool
// status alone does not establish eligibility or a confirmed draft year.
export function prospectDraftYear(l: League, p: Player): number | null {
  const first = firstDraft(p.birth);
  if (first === null) return null;
  const year = Math.max(first, draftYear(l));
  return eligibilityFor(l, p, year) === "eligible" ? year : null;
}
export function availableAtDraft(l: League, p: Player) {
  return (
    p.status === "pool" &&
    l.phase !== "Free agency" &&
    eligibilityFor(l, p, l.season + 1) === "eligible"
  );
}

export function draftLabel(l: League, p: Player, suffix = "") {
  const year = prospectDraftYear(l, p);
  return year === null ? "Draft year unknown" : year + " draft" + suffix;
}
