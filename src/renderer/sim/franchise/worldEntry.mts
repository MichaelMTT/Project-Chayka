import { ageOn } from "./core.mts";
import { campus } from "./collegePath.mts";
import type { League, Player } from "./types.mts";

// 2026 CBA, https://www.nhlpa.com/cba/ Articles 8.4, 8.9 and 10.1(d).
// Require ordinary age-out at the last draft. No inferred 18-20 North American
// season, tryout or prior-season overseas proof to invoke earlier exceptions.
export const pastDraft = (birth: string, lastDraft: number) =>
  ageOn(birth, lastDraft + "-12-31") >= 22;

function term(birth: string, date: string) {
  const age = ageOn(birth, date.slice(0, 4) + "-09-15");
  return age <= 21 ? 3 : age <= 23 ? 2 : age === 24 ? 1 : 0;
}
// Eligibility comes from the existing career transition. Enrollment alone
// never releases a pool player, transfers rights or authorizes a signing.
export function fixedEntryYears(l: League, p: Player) {
  if (p.collegePath && (p.status === "free" || p.status === "rights") && campus(l, p))
    return term(p.birth, l.date);
  return worldEntry(p, l.date);
}
// Art. 9.1-9.3. Only undrafted releases. A known draft record needs its
// own rights history. Recalculate if an unsigned player waits until January.
export function worldEntry(p: Player, date = p.worldOrigin?.date) {
  if (
    p.worldOrigin?.league === "NCAA" &&
    p.status === "rights" &&
    p.drafted &&
    !p.firstDeal &&
    !p.contract &&
    date
  ) {
    return term(p.birth, date);
  }
  if (
    !p.worldOrigin ||
    !date ||
    p.status !== "free" ||
    p.drafted ||
    p.contract ||
    p.firstDeal ||
    p.career.length ||
    p.minors?.length
  )
    return 0;
  return term(p.birth, date);
}
