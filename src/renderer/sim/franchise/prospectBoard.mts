import type { League } from "./types.mts";
import { D1, D3 } from "./collegeData.mts";
import { draftYear, eligibilityFor } from "./draftEligibility.mts";
import { numbersOf } from "./prospectNumbers.mts";
import { rankProspects, type ProspectInput, type ProspectRank } from "./prospectRanks.mts";
import { publicProduction, validDate } from "./publicProspects.mts";
import { combineViews, newestView } from "./scoutViews.mts";
import { boardScore, TELLS } from "./scouting.mts";

// Never fall back to a synthetic unseen estimate or mix pro reports into
// draft observations. Retain the opinions of scouts who have since left.
function opinion(l: League, id: string) {
  const views = Object.fromEntries(
    Object.entries(l.scouting.views?.[id] ?? {}).filter(
      ([key, v]) =>
        !key.startsWith("pro:") &&
        Array.isArray(v) &&
        validDate(v[0]) &&
        v[0] <= l.date &&
        v[5] > 0 &&
        v[7] > 0,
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
  return {
    observedOn: date,
    observedKnowledge: coverage,
    observedConfidence: v.confidence,
    observedScore: boardScore(...v.estimate, v.learns),
  };
}

// Read-only #304 feed. No access to mock pick order or true grades.
export function prospectBoard(
  l: League,
  year = draftYear(l),
  includeDirectory = false,
): readonly ProspectRank[] {
  if (!Number.isSafeInteger(year) || year < draftYear(l) || year > l.season + 3) return [];
  const rows: ProspectInput[] = [];
  const linked = new Set<string>();
  for (const p of Object.values(l.players)) {
    if (p.worldOrigin) linked.add(p.worldOrigin.id);
    if (p.status !== "pool" && !p.drafted) continue;
    const eligibility = eligibilityFor(l, p, year);
    if (eligibility === "ineligible" && !includeDirectory) continue;
    const { league, team } = numbersOf(l, p);
    rows.push({
      id: p.id,
      name: p.name,
      position: p.position,
      team: team || null,
      league: league || null,
      year,
      eligibility,
      ...opinion(l, p.id),
    });
  }
  if (includeDirectory)
    for (const [league, data] of [
      ["NCAA", D1],
      ["NCAA D3", D3],
    ] as const)
      for (const x of data) {
        if (x.unsignedId && linked.has("person/" + x.unsignedId)) continue;
        rows.push({
          id: x.key,
          name: x.name,
          position: x.position,
          team: x.team,
          league,
          year,
          eligibility: x.rights ? "ineligible" : "unknown",
        });
      }
  const production = publicProduction(
    l,
    new Set(rows.filter((row) => row.eligibility === "eligible").map((row) => row.id)),
  );
  return rankProspects(
    rows.map((row) => ({
      ...row,
      publicScore: production?.scores.get(row.id),
      publicAsOf: production?.date,
      publicSource: l.realCompetitions
        ? ("ncaa-d1-snapshot" as const)
        : ("career-results" as const),
    })),
  );
}
