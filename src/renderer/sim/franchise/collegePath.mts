import { hash } from "./affiliate.mts";
import { D1, D3 } from "./collegeData.mts";
import { ageOn } from "./core.mts";
import { unsignedRights } from "./unsignedRights.mts";
import type { League, Player } from "./types.mts";

export const collegeSchools: ReadonlyMap<number, string> = new Map(
  D1.map((row) => [row.school, row.team]),
);
export const thirdSchools: ReadonlyMap<number, string> = new Map(
  D3.map((row) => [row.school, row.team]),
);
const thirdIds = [...thirdSchools.keys()].sort((a, b) => a - b);
const ids = [...collegeSchools.keys()].sort((a, b) => a - b);
function junior(p: Player, continuing = false) {
  return (
    !p.real &&
    !p.worldOrigin &&
    !p.estimatedBirth &&
    p.nation === "USA" &&
    !p.abroad &&
    !p.ahlDeal &&
    !p.contract &&
    !p.firstDeal &&
    !p.career.length &&
    !p.minors?.length &&
    !p.totals?.regular?.gp &&
    ((continuing && p.status === "free" && !p.clubId) ||
      (p.status === "pool" && !p.drafted && !p.clubId) ||
      (unsignedRights(p) && !!p.drafted && !!p.clubId))
  );
}
function entryAge(p: Player, year: number) {
  if (
    !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(p.birth) ||
    !Number.isFinite(Date.parse(p.birth)) ||
    new Date(p.birth).toISOString().slice(0, 10) !== p.birth
  )
    return false;
  const age = ageOn(p.birth, year + "-09-01");
  return age === 18 || age === 19;
}
// A simulated intake, not certification of real students. Only a subset of
// fictional USHL juniors enroll. Never use ability, nationality as a skill
// signal, or the shared game RNG to choose a school.
export function enrollJuniors(l: League) {
  if (
    !l.realCompetitions ||
    !l.config.nhlRules ||
    l.level ||
    l.season < 2027 ||
    l.phase !== "Training camp"
  )
    return;
  for (const player of Object.values(l.players)) {
    if (player.collegePath || !junior(player) || !entryAge(player, l.season)) continue;
    if (player.appearances?.some(([, league]) => league !== "USHL")) continue;
    const key = [l.config.seed, "college", player.id].join("/");
    // Preserve the existing even D1 sample.
    // Half the remaining sample goes to D3. The rest stay in junior.
    const draw = hash(key) % 4;
    if (draw === 3) continue;
    // Drop the low intake bits so the school draw can reach every campus.
    const choice = hash(key + "/school");
    const school =
      draw === 1 ? thirdIds[(choice >>> 2) % thirdIds.length] : ids[(choice >>> 1) % ids.length];
    player.collegePath = { school, entered: l.season };
  }
}
export function campus(l: League, p: Player) {
  const path = p.collegePath;
  if (
    !path ||
    path.left !== undefined ||
    !l.realCompetitions ||
    !l.config.nhlRules ||
    !Number.isInteger(path.entered) ||
    path.entered < 2027 ||
    path.entered > l.season ||
    l.season - path.entered >= 4 ||
    !junior(p, true) ||
    !entryAge(p, path.entered)
  )
    return;
  const d1 = collegeSchools.get(path.school);
  const team = d1 ?? thirdSchools.get(path.school);
  if (team)
    return {
      league: d1 ? ("NCAA" as const) : ("NCAA D3" as const),
      team,
      school: path.school,
      entered: path.entered,
    };
}
export function collegeProspects(l: League, division: "NCAA" | "NCAA D3" = "NCAA") {
  return Object.values(l.players).flatMap((player) => {
    const where = campus(l, player);
    return where?.league === division ? [{ player, ...where }] : [];
  });
}
