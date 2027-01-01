import { daysBetween } from "./core.mts";
import { seasonDates } from "./create.mts";
import { draftYear, eligibilityFor, prospectDraftYear } from "./draftEligibility.mts";
import { validDate } from "./publicProspects.mts";
import { unsignedRights } from "./unsignedRights.mts";
import { savedOpinion } from "./viewerKnowledge.mts";
import type { League, SeasonLine } from "./types.mts";

type Deployment = {
  date: string;
  games: number;
  averageMinutes: number;
  shotsFaced: number | null;
  goals: number;
  assists: number;
  allowed: number;
};

/** A review window is a staff checkpoint, never a projected debut or a roster decision. */
export type CampReadiness = {
  window: "NHL role observed" | "This camp" | "Next camp" | "Uncertain";
  confidence: "Low" | "Moderate" | null;
  observedOn: string | null;
  reviewOn: string | null;
  nextStep: string | null;
  evidence: {
    camp: Deployment | null;
    nhl: Deployment | null;
    affiliate: Deployment | null;
    scouting: { date: string; looks: number } | null;
  };
};

function recentDeployment(l: League, lines: readonly (SeasonLine | undefined)[], goalie: boolean) {
  for (const line of lines) {
    if (!line || line.playoffs || line.season < l.season - 1 || line.season > l.season) continue;
    const stints = (line.stints ?? []).filter(
      ([club, first, last, games, seconds, goals, assists, faced, allowed]) =>
        [goals, assists, allowed].every((v) => Number.isSafeInteger(v) && v >= 0) &&
        club === l.user &&
        validDate(first) &&
        validDate(last) &&
        first <= last &&
        last <= l.date &&
        daysBetween(last, l.date) <= 365 &&
        Number.isSafeInteger(games) &&
        games > 0 &&
        Number.isFinite(seconds) &&
        seconds > 0 &&
        Number.isSafeInteger(faced) &&
        faced >= 0 &&
        (!goalie || allowed <= faced),
    );
    const last = stints.at(-1);
    if (!last) continue;
    const games = stints.reduce((n, s) => n + s[3], 0);
    return {
      date: last[2],
      games,
      averageMinutes: stints.reduce((n, s) => n + s[4], 0) / (60 * games),
      goals: stints.reduce((n, s) => n + s[5], 0),
      assists: stints.reduce((n, s) => n + s[6], 0),
      allowed: stints.reduce((n, s) => n + s[8], 0),
      shotsFaced: goalie ? stints.reduce((n, s) => n + s[7], 0) : null,
    };
  }
  return null;
}

/** Enough recorded usage to review the role. These are sample rules, not ability thresholds. */
function regularRole(data: Deployment | null, affiliate: boolean): data is Deployment {
  if (!data) return false;
  if (data.shotsFaced !== null)
    return data.games >= (affiliate ? 12 : 8) && data.shotsFaced >= (affiliate ? 240 : 160);
  return data.games >= (affiliate ? 15 : 10) && data.averageMinutes >= (affiliate ? 13 : 10);
}

/** Use attributable recorded deployment or filed scouting. Unscouted players have no readiness prior. */
export function campReadiness(l: League, playerId: string): CampReadiness | null {
  const p = l.players[playerId];
  if (!p || l.level || p.status === "retired") return null;

  const goalie = p.position === "G";
  const mine = p.clubId === l.user && !!p.contract;
  const ownAffiliateDeal = p.status === "affiliate" && p.ahlDeal?.clubId === l.user;
  const trackPro = (mine && (p.status === "club" || p.status === "minors")) || ownAffiliateDeal;
  const nhl = trackPro
    ? recentDeployment(l, [l.stats[p.id], ...[...p.career].reverse()], goalie)
    : null;
  const affiliate = trackPro
    ? recentDeployment(l, [l.affiliate.stats[p.id], ...[...(p.minors ?? [])].reverse()], goalie)
    : null;
  const campLine = trackPro ? l.preseason?.stats[p.id] : undefined;
  const camp = campLine?.season === l.season ? recentDeployment(l, [campLine], goalie) : null;
  const eligiblePool = p.status === "pool" && eligibilityFor(l, p, draftYear(l)) === "eligible";
  const ourRights = p.clubId === l.user && unsignedRights(p);
  const saved =
    eligiblePool || ourRights
      ? savedOpinion(l, p.id, (v) => daysBetween(v[0], l.date) <= 180)
      : undefined;
  const scouting =
    saved && saved.looks >= 2 && saved.coverage >= 50
      ? { date: saved.date, looks: saved.looks }
      : null;
  // Round only for display. Even one second below a workload threshold matters.
  const display = (data: Deployment | null) =>
    data && { ...data, averageMinutes: Math.round(data.averageMinutes * 10) / 10 };
  const evidence = {
    camp: display(camp),
    nhl: display(nhl),
    affiliate: display(affiliate),
    scouting,
  };
  const result: CampReadiness = {
    window: "Uncertain",
    confidence: null,
    observedOn: null,
    reviewOn: null,
    nextStep: null,
    evidence,
  };

  if (p.status === "pool" && l.scouting.list.includes(p.id)) {
    const year = prospectDraftYear(l, p);
    if (year && year > draftYear(l)) {
      const reviewOn = seasonDates(year - 2).camp;
      return {
        ...result,
        reviewOn: reviewOn > l.date ? reviewOn : null,
        nextStep:
          "On your Prospect Watchlist for the " +
          year +
          " draft. Revisit his role and ice time in his draft season.",
      };
    }
  }

  if (mine && p.status === "club" && regularRole(nhl, false))
    return {
      ...result,
      window: "NHL role observed",
      confidence: "Moderate",
      observedOn: nhl.date,
      nextStep: "Review the player's recorded NHL deployment when setting a role.",
    };
  if (mine && (p.status === "club" || p.status === "minors") && regularRole(affiliate, true)) {
    const inCamp = l.phase === "Training camp";
    return {
      ...result,
      window: inCamp ? "This camp" : "Next camp",
      confidence: "Low",
      observedOn: affiliate.date,
      reviewOn: inCamp ? l.date : seasonDates(l.season).camp,
      nextStep: "Review a possible NHL role at camp. Confirm availability and roster room first.",
    };
  }
  if (ownAffiliateDeal && regularRole(affiliate, true))
    return {
      ...result,
      observedOn: affiliate.date,
      nextStep: "Review the AHL deployment. This contract does not permit an NHL recall.",
    };
  if (ourRights && p.worldOrigin && validDate(p.worldOrigin.date) && p.worldOrigin.date <= l.date) {
    const source = p.worldOrigin.league;
    return {
      ...result,
      observedOn: scouting?.date ?? null,
      nextStep:
        source === "NCAA"
          ? "Review college eligibility and rights before offering a contract. A signing ends NCAA participation."
          : ["OHL", "WHL", "QMJHL", "CHL"].includes(source)
            ? "Review junior eligibility and the development assignment before considering a pro contract."
            : "Check the current club agreement and NHL rights before considering a move.",
    };
  }
  if (scouting)
    return {
      ...result,
      observedOn: scouting.date,
      nextStep: ourRights
        ? "Review the filed scouting and confirm rights and eligibility before changing the assignment."
        : "Get another viewing before projecting an NHL role.",
    };
  if (camp)
    return {
      ...result,
      nextStep:
        "Use the exhibition deployment as a short sample and review it with regular-season evidence.",
    };
  return result;
}
