import { finnishU20 } from "./finnishU20.mts";
import { czechELJ } from "./czechELJ.mts";
import { swedenU20 } from "./swedenU20.mts";
import {
  canRegister,
  pathFor,
  readyForCover,
  roleMinutes,
  type DomesticPath,
} from "./domesticPath.mts";
import type { League, Player } from "./types.mts";

// Each entry is a simulated same-association membership and one-season
// agreement for a generated player. Never a federation record or an NHL deal.
export type DomesticSeason = {
  season: number;
  team: string;
  /** Absent on existing Swedish registrations. */
  league?: typeof czechELJ;
  juniorId: string;
  seniorId: string;
  // For Czech adults, cover includes simulated player, doctor and club approval
  // and entry on the senior list (Art. 219). Never inferred for real players.
  cover?: true;
};

const route = (r: DomesticSeason) => pathFor(r.league ?? swedenU20, r.team, r.season);
const full = (l: League, id: string) => !l.database || l.database[id] === "full";
const age = (p: Player, season: number) => season - Number(p.birth.slice(0, 4));
const coverStart = (season: number) => season + "-11-02";
const coverEnd = (season: number) => season + "-11-22";

export function validDomestic(l: League, p: Player) {
  if (p.domestic === undefined) return true;
  if (
    !Array.isArray(p.domestic) ||
    !p.domestic.length ||
    p.real ||
    p.worldOrigin ||
    p.estimatedBirth ||
    p.position === "G" ||
    (p.nation !== "SWE" && p.nation !== "CZE") ||
    !p.id.startsWith("cohort-")
  )
    return false;
  return p.domestic.every(
    (r, i, rows) =>
      r &&
      Number.isSafeInteger(r.season) &&
      r.season <= l.season &&
      (p.nation === "CZE" ? r.league === czechELJ : r.league === undefined) &&
      age(p, r.season) >= (r.league === czechELJ ? 18 : 17) &&
      age(p, r.season) <= 19 &&
      (!i || rows[i - 1].season < r.season) &&
      typeof r.team === "string" &&
      !!route(r) &&
      r.team === rows[0].team &&
      [r.juniorId, r.seniorId].every(
        (id) => typeof id === "string" && id.length > 0 && id.length <= 120,
      ) &&
      r.juniorId !== r.seniorId &&
      (r.cover === undefined ||
        (r.cover === true &&
          l.date >= r.season + "-11-01" &&
          p.birth <= r.season - (r.league === czechELJ ? 18 : 17) + "-11-01")),
  );
}

export function registerJunior(
  l: League,
  p: Player,
  league: string,
  team: string,
  fields: ReadonlyMap<string, string>,
) {
  if (!canRegister(p, l.season, league) || p.domestic?.at(-1)?.season === l.season) return;
  const path = pathFor(league, team, l.season);
  if (
    !path ||
    path.junior.team !== team ||
    league !== path.junior.league ||
    (p.domestic && p.domestic[0].team !== team)
  )
    return;
  const juniorId = fields.get(league),
    seniorId = fields.get(path.senior.league);
  if (!juniorId || !seniorId) return;
  (p.domestic ??= []).push({
    season: l.season,
    team,
    juniorId,
    seniorId,
    ...(league === czechELJ ? { league: czechELJ as typeof czechELJ } : {}),
  });
}

// A short, reversible coaching decision. The dates are a simulation
// convention, unrelated to transfer deadlines. No backfill in old saves.
export function reviewCover(l: League, claims: ReadonlyMap<string, unknown>) {
  if (l.date !== l.season + "-11-01") return;
  for (const p of Object.values(l.players)) {
    const r = p.domestic?.at(-1);
    if (
      !r ||
      r.season !== l.season ||
      claims.has(p.id) ||
      r.cover ||
      !full(l, r.juniorId) ||
      !full(l, r.seniorId)
    )
      continue;
    const path = route(r);
    if (path && readyForCover(p, path, l.season)) r.cover = true;
  }
}

// After ordinary U20 eligibility expires, only a player who actually dressed
// for the senior team and sustained a junior role can continue in this model.
// Others leave the simulated ladder. No guessed transfer or automatic promotion.
function retained(p: Player, r: DomesticSeason, path: DomesticPath) {
  if (!r.cover || age(p, r.season) !== 19) return false;
  let senior = 0,
    junior = 0,
    points = 0;
  for (const [season, league, team, days, line] of p.appearances ?? []) {
    if (season !== r.season || line?.length !== 2) continue;
    if (league === path.senior.league && team === path.senior.team) senior += days.length;
    if (league === path.junior.league && team === path.junior.team) {
      junior += days.length;
      points += line[0] + line[1];
    }
  }
  return senior >= 2 && junior * roleMinutes(p, false) >= 360 && points >= junior * 0.5;
}

export function domesticPlace(l: League, p: Player) {
  const r = p.domestic?.at(-1);
  if (
    !r ||
    r.season > l.season ||
    p.real ||
    p.worldOrigin ||
    p.estimatedBirth ||
    p.contract ||
    p.ahlDeal ||
    p.firstDeal ||
    p.totals?.regular?.gp ||
    p.totals?.playoffs?.gp ||
    p.totals?.affiliate?.gp ||
    p.abroad ||
    p.collegePath ||
    p.career.length ||
    p.minors?.length ||
    !l.realCompetitions ||
    (p.status !== "pool" && p.status !== "rights")
  )
    return;
  const path = route(r);
  if (!path) return;
  if (age(p, l.season) > 19) {
    if (!full(l, r.seniorId) || !retained(p, r, path)) return;
    // Renew a simulated senior place only with regular use at this club.
    for (let year = r.season + 1; year < l.season; year++) {
      const played = (p.appearances ?? []).reduce(
        (n, [s, league, team, days, box]) =>
          s === year &&
          league === path.senior.league &&
          team === path.senior.team &&
          box?.length === 2
            ? n + days.length
            : n,
        0,
      );
      if (played < 10) return;
    }
    return path.senior;
  }
  if (!canRegister(p, l.season, path.junior.league)) return;
  if (
    r.season === l.season &&
    r.cover &&
    l.date >= coverStart(l.season) &&
    l.date <= coverEnd(l.season)
  )
    return full(l, r.seniorId) ? path.senior : undefined;
  return full(l, r.juniorId) ? path.junior : undefined;
}

export function selectionNote(l: League, p: Player) {
  const r = p.domestic?.at(-1);
  if (!r || r.season !== l.season || !r.cover || !domesticPlace(l, p)) return;
  const path = route(r);
  if (!path) return;
  if (l.date > coverEnd(l.season)) return "Back with " + path.junior.team + " after senior cover.";
  return (
    "Selected for " +
    path.senior.team +
    " in " +
    path.senior.league +
    " from November 2 to 22. Due back with " +
    path.junior.team +
    " on November 23."
  );
}

export function domesticMinutes(p: Player, season: number, league: string, team: string) {
  if (
    ((league === czechELJ && p.nation === "CZE") ||
      (league === finnishU20 && p.nation === "FIN")) &&
    !p.real &&
    p.id.startsWith("cohort-")
  )
    return roleMinutes(p, false);
  const r = p.domestic?.find((row) => row.season === season) ?? p.domestic?.at(-1);
  if (!r || r.season > season) return;
  const path = route(r);
  if (!path) return;
  if (r.season === season && league === path.junior.league && team === path.junior.team)
    return roleMinutes(p, false);
  if (league === path.senior.league && team === path.senior.team) return roleMinutes(p, true);
}
