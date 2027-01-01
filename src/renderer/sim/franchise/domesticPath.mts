import { finnishU20 } from "./finnishU20.mts";
import { czechELJ } from "./czechELJ.mts";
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
// These are explicit SIF association links. The optional senior label is the
// exact game catalogue key. Never match a senior side by a name prefix.
function swedishClub(
  association: string,
  league: "SHL" | "HockeyAllsvenskan",
  team = association,
): DomesticPath {
  return {
    association,
    junior: { league: swedenU20, team: association + " U20" },
    senior: { league, team },
  };
}

const paths: readonly DomesticPath[] = [
  // https://stats.swehockey.se/District/Stockholm/AIK/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Stockholm/AIK/ScheduleAndResults/Overview/20962
  swedishClub("AIK", "HockeyAllsvenskan"),
  // https://stats.swehockey.se/District/Gastrikland/BrynasIF/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Gastrikland/BrynasIF/ScheduleAndResults/Overview/20961
  swedishClub("Brynäs IF", "SHL"),
  // https://stats.swehockey.se/District/Stockholm/DjurgardensIF/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Stockholm/DjurgardensIF/ScheduleAndResults/Overview/20961
  swedishClub("Djurgårdens IF", "SHL"),
  // https://stats.swehockey.se/District/Vasterbotten/IFBjorkloven/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Vasterbotten/IFBjorkloven/ScheduleAndResults/Overview/20961
  swedishClub("IF Björklöven", "SHL"),
  // https://stats.swehockey.se/District/Dalarna/LeksandsIF/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Dalarna/LeksandsIF/ScheduleAndResults/Overview/20962
  swedishClub("Leksands IF", "HockeyAllsvenskan", "Leksand"),
  // https://stats.swehockey.se/District/Norrbotten/LuleaHF/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Norrbotten/LuleaHF/ScheduleAndResults/Overview/20961
  swedishClub("Luleå HF", "SHL"),
  // https://stats.swehockey.se/District/Angermanland/MoDoHockey/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Angermanland/MoDoHockey/ScheduleAndResults/Overview/20962
  swedishClub("MoDo Hockey", "HockeyAllsvenskan", "MoDo"),
  // https://stats.swehockey.se/District/Dalarna/MoraIK/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Dalarna/MoraIK/ScheduleAndResults/Overview/20962
  swedishClub("Mora IK", "HockeyAllsvenskan", "Mora"),
  // https://stats.swehockey.se/District/Vasterbotten/SkellefteaAIK/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Vasterbotten/SkellefteaAIK/ScheduleAndResults/Overview/20961
  swedishClub("Skellefteå AIK", "SHL"),
  // https://stats.swehockey.se/District/Medelpad/TimraIK/ScheduleAndResults/Overview/20963
  // https://stats.swehockey.se/District/Medelpad/TimraIK/ScheduleAndResults/Overview/20961
  swedishClub("Timrå IK", "SHL"),
  // https://stats.swehockey.se/District/Varmland/BoforsIKKarlskoga/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Varmland/BoforsIKKarlskoga/ScheduleAndResults/Overview/20962
  swedishClub("BIK Karlskoga", "HockeyAllsvenskan"),
  // https://stats.swehockey.se/District/Varmland/FarjestadBK/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Varmland/FarjestadBK/ScheduleAndResults/Overview/20961
  swedishClub("Färjestad BK", "SHL"),
  // https://stats.swehockey.se/District/Goteborg/FrolundaHC/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Goteborg/FrolundaHC/ScheduleAndResults/Overview/20961
  swedishClub("Frölunda HC", "SHL"),
  // https://stats.swehockey.se/District/Smaland/HV71/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Smaland/HV71/ScheduleAndResults/Overview/20961
  swedishClub("HV 71", "SHL", "HV71"),
  // https://stats.swehockey.se/District/Skane/IFMalmoRedhawks/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Skane/IFMalmoRedhawks/ScheduleAndResults/Overview/20961
  swedishClub("IF Malmö Redhawks", "SHL"),
  // https://stats.swehockey.se/District/Ostergotland/LinkopingHC/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Ostergotland/LinkopingHC/ScheduleAndResults/Overview/20961
  swedishClub("Linköping HC", "SHL"),
  // https://stats.swehockey.se/District/Orebro/OrebroHK/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Orebro/OrebroHK/ScheduleAndResults/Overview/20961
  swedishClub("Örebro HK", "SHL"),
  // https://stats.swehockey.se/District/Skane/RogleBK/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Skane/RogleBK/ScheduleAndResults/Overview/20961
  swedishClub("Rögle BK", "SHL"),
  // https://stats.swehockey.se/District/Sodermanland/SodertaljeSK/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Sodermanland/SodertaljeSK/ScheduleAndResults/Overview/20962
  swedishClub("Södertälje SK", "HockeyAllsvenskan", "Södertälje"),
  // https://stats.swehockey.se/District/Vastmanland/Vasteras/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Vastmanland/Vasteras/ScheduleAndResults/Overview/20962
  swedishClub("Västerås IK", "HockeyAllsvenskan", "Västerås"),
  // https://stats.swehockey.se/District/Smaland/VaxjoLakersHC/ScheduleAndResults/Overview/20964
  // https://stats.swehockey.se/District/Smaland/VaxjoLakersHC/ScheduleAndResults/Overview/20961
  swedishClub("Växjö Lakers HC", "SHL"),
];
// Same club, separate junior and senior registrations. The career models
// approval only for generated adults. It does not assume consent for minors.
// https://ceskyhokej.cz/player/detail/512
// https://www.apklh.cz/files/documents/1789455903_2026-2027-herni-rad-a5.pdf#page=34
// https://www.apklh.cz/files/documents/1780666305_soutezni-a-disciplinarni-rad.pdf#page=9
function czechClub(team: string, senior = team): DomesticPath {
  return {
    association: team,
    junior: { league: czechELJ, team },
    senior: { league: "Extraliga ledniho hokeje", team: senior },
  };
}
const czechPaths = [
  czechClub("HC Sparta Praha"),
  // Federation game histories show junior, senior and junior again in 2026-27.
  // https://jihocesky.ceskyhokej.cz/player/detail/3516
  czechClub("HC Kometa Brno"),
  // https://ceskyhokej.cz/player/detail/567
  czechClub("BYD Energie Karlovy Vary", "HC Energie Karlovy Vary"),
  // https://ceskyhokej.cz/player/detail/3378
  czechClub("HC Litvínov"),
];
const supportedSeason = (season: number) =>
  Number.isSafeInteger(season) && season >= 2026 && season < 9999;

export function pathFor(league: string, team: string, season: number): DomesticPath | undefined {
  if (supportedSeason(season) && league === czechELJ)
    return czechPaths.find((p) => p.junior.team === team);
  if (supportedSeason(season) && league === swedenU20)
    return paths.find((path) => path.junior.team === team);
}

export function canRegister(p: Player, season: number, league: string = swedenU20) {
  if (
    !supportedSeason(season) ||
    !/^cohort-\d{4}-[a-z0-9]+$/.test(p.id) ||
    (league === finnishU20
      ? p.nation !== "FIN"
      : league === czechELJ
        ? p.nation !== "CZE"
        : league !== swedenU20 || p.nation !== "SWE") ||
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
  return cohort >= (league === swedenU20 ? 17 : 18) && cohort <= 19;
}

export function readyForCover(p: Player, path: DomesticPath, season: number) {
  const canonical = pathFor(path.junior.league, path.junior.team, season);
  const cutoff = season + "-11-01";
  if (
    !canonical ||
    canonical.association !== path.association ||
    canonical.senior.league !== path.senior.league ||
    canonical.senior.team !== path.senior.team ||
    !canRegister(p, season, path.junior.league) ||
    ageOn(p.birth, cutoff) < (path.junior.league === czechELJ ? 18 : 17) ||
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
