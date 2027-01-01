import type { League } from "./types.mts";
import { D1, D3 } from "./collegeData.mts";
import { draftYear, eligibilityFor } from "./draftEligibility.mts";
import { numbersOf } from "./prospectNumbers.mts";
import { rankProspects, type ProspectInput, type ProspectRank } from "./prospectRanks.mts";
import { newestView } from "./scoutViews.mts";
import { report } from "./scouting.mts";

// Feed for #304. No Player references escape this boundary. Public draft
// projections by pick order are not scouting ranks. Leave that column empty
// until independent evidence exists. Only append directory rows on request.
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
    const knowledge = l.scouting.knowledge[p.id];
    const view = knowledge > 0 && newestView(l.scouting.views?.[p.id]) ? report(l, p) : null;
    rows.push({
      id: p.id,
      name: p.name,
      position: p.position,
      team: team || null,
      league: league || null,
      year,
      eligibility,
      observedScore: view?.rank,
      observedKnowledge: view ? knowledge : null,
      observedConfidence: view?.confidence,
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
  return rankProspects(rows);
}
