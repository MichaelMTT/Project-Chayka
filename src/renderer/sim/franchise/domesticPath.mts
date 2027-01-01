import { validAppearances } from "./appearances.mts";
import { ageOn, daysBetween } from "./core.mts";
import { swedenU20 } from "./swedenU20.mts";
import { unsignedRights } from "./unsignedRights.mts";
import type { Player } from "./types.mts";

type Team = Readonly<{ league: string; team: string }>;
export type DomesticPath = Readonly<{ association: string; junior: Team; senior: Team }>;

// SIF 2026–27 association framework and standard U20 cohorts. Careers repeat
// this verified season's framework for simulated registration.
// https://swehockey.se/media/i4rjtabl/taevlingsbestaemmelser-2026-2027-1.pdf#page=20 §§4:1–4:5
// https://swehockey.se/media/bxbpbvqe/sb-2026-2027-260922.pdf#page=21
const paths: readonly DomesticPath[] = [
  // https://stats.swehockey.se/District/Angermanland/MoDoHockey/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Angermanland/MoDoHockey/ScheduleAndResults/Overview/20962
  {
    association: "MoDo Hockey",
    junior: { league: swedenU20, team: "MoDo Hockey U20" },
    senior: { league: "HockeyAllsvenskan", team: "MoDo" },
  },
  // https://stats.swehockey.se/District/Medelpad/TimraIK/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Medelpad/TimraIK/ScheduleAndResults/Overview/20961
  {
    association: "Timrå IK",
    junior: { league: swedenU20, team: "Timrå IK U20" },
    senior: { league: "SHL", team: "Timrå IK" },
  },
];
const supportedSeason = (season: number) =>
  Number.isSafeInteger(season) && season >= 2026 && season < 9999;

export function pathFor(league: string, team: string, season: number): DomesticPath | undefined {
  if (supportedSeason(season) && league === swedenU20)
    return paths.find((path) => path.junior.team === team);
}

export function canRegister(p: Player, season: number) {
  if (
    !supportedSeason(season) ||
    !/^cohort-\d{4}-[a-z0-9]+$/.test(p.id) ||
    p.nation !== "SWE" ||
    p.position === "G" ||
    p.real ||
    p.estimatedBirth ||
    p.worldOrigin ||
    p.abroad ||
    p.ahlDeal ||
    p.contract ||
    p.firstDeal ||
    p.career.length ||
    p.minors?.length ||
    p.totals?.regular?.gp ||
    p.totals?.playoffs?.gp ||
    p.totals?.affiliate?.gp
  )
    return false;
  if (!(
    (p.status === "pool" && !p.clubId && !p.drafted) ||
    (unsignedRights(p) && p.drafted && p.clubId)
  ))
    return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.birth)) return false;
  const birth = Date.parse(p.birth);
  if (!Number.isFinite(birth) || new Date(birth).toISOString().slice(0, 10) !== p.birth)
    return false;
  const cohort = season - Number(p.birth.slice(0, 4));
  return cohort >= 17 && cohort <= 19;
}

export function readyForCover(p: Player, path: DomesticPath, season: number) {
  const canonical = pathFor(path.junior.league, path.junior.team, season);
  const cutoff = season + "-11-01";
  if (
    !canonical ||
    canonical.association !== path.association ||
    canonical.senior.league !== path.senior.league ||
    canonical.senior.team !== path.senior.team ||
    !canRegister(p, season) ||
    ageOn(p.birth, cutoff) < 17 ||
    !validAppearances(p.appearances, season, season + 1 + "-06-30")
  )
    return false;

  const cutoffDay = daysBetween(season + "-07-01", cutoff);
  let games = 0,
    points = 0;
  for (const [year, league, team, days, totals] of p.appearances ?? []) {
    // Stint totals are aggregated. A stint that crosses November 1 can't
    // establish how much of its production was recorded at the checkpoint.
    if (
      year !== season ||
      league !== path.junior.league ||
      team !== path.junior.team ||
      totals?.length !== 2 ||
      days.at(-1)! > cutoffDay
    )
      continue;
    games += days.length;
    points += totals[0] + totals[1];
  }
  const rate = p.position.endsWith("D") ? 0.5 : 0.58;
  return games >= 8 && points >= games * rate;
}

/** Modeled minutes budget per appearance for the simulated development role. */
export function roleMinutes(p: Player, senior: boolean) {
  if (p.position === "G") return 0;
  if (p.position.endsWith("D")) return senior ? 11 : 18;
  return senior ? 9 : 15;
}
