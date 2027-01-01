import { available, clubOf, roster } from "./core.mts";
import {
  assignmentSavings,
  kindOf,
  needsWaivers,
  payroll,
  recallCost,
  shortOf,
} from "./market.mts";
import { cannotMoveDown } from "./clauses.mts";
import { campReadiness } from "./campReadiness.mts";
import { promisesNow } from "./promises.mts";
import type { League, Player } from "./types.mts";

export function campCompetition(l: League, excluded: string[] = []) {
  if (l.phase !== "Training camp" || l.level) return [];
  const keep = new Set([
    ...promisesNow(l).map((p) => p.id),
    ...(l.assistant?.keep ?? []),
    ...excluded,
  ]);
  const lines = clubOf(l, l.user).lines;
  const dressed = new Set(
    lines ? [...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies] : [],
  );
  const active = roster(l, l.user).filter((p) => p.contract && available(l, p));
  const cap = payroll(l, l.user);
  const farm = roster(l, l.user, "minors").filter(
    (p) => p.contract && !p.ahlDeal && available(l, p) && !excluded.includes(p.id),
  );
  const row = (p: Player) => ({ p, read: campReadiness(l, p.id)!, inLines: dressed.has(p.id) });
  const rows = active.map(row);
  const challengers = farm.map(row).filter((r) => r.read.window === "This camp");
  const moreGames = !!l.preseason?.games.some(
    (g) => !g.result && [g.home, g.away].includes(l.user),
  );
  return (["F", "D", "G"] as const).flatMap((kind) => {
    const options = rows.filter((r) => kindOf(r.p) === kind && !excluded.includes(r.p.id));
    if (!options.length) return [];
    // Compare deployment, not secret potential or a handful of exhibition points.
    const incumbent = options
      .filter((r) => r.inLines)
      .sort(
        (a, b) =>
          (a.read.evidence.camp?.averageMinutes ?? 0) -
            (b.read.evidence.camp?.averageMinutes ?? 0) || a.p.id.localeCompare(b.p.id),
      )[0];
    const candidate =
      options
        .filter((r) => !r.inLines)
        .sort(
          (a, b) =>
            (a.read.evidence.camp?.games ?? 0) - (b.read.evidence.camp?.games ?? 0) ||
            a.p.id.localeCompare(b.p.id),
        )[0] ??
      challengers
        .filter((r) => kindOf(r.p) === kind)
        .sort(
          (a, b) =>
            b.read.evidence.affiliate!.games - a.read.evidence.affiliate!.games ||
            a.p.id.localeCompare(b.p.id),
        )[0];
    if (!candidate) return [];
    const { p, read } = candidate;
    let advice: string;
    if (p.status === "minors") {
      advice =
        cap.count >= l.config.roster || recallCost(l, p) > cap.space
          ? "Review the AHL role. A recall needs roster or cap room."
          : "Review for a recall based on AHL usage. Confirm the fit on Lines.";
    } else if (keep.has(p.id) || cannotMoveDown(l, p)) {
      advice = "Keep on the roster. Check protections and promised roles.";
    } else if (!lines) {
      advice = "Set the lines before comparing roles.";
    } else if (moreGames) {
      advice =
        kind === "G" ? "Consider a preseason start." : "Try a shift on another unit before cuts.";
    } else if (read.window === "NHL role observed") {
      advice = "Review the previous NHL workload before reducing this role.";
    } else if (shortOf(active.filter((q) => q.id !== p.id))) {
      advice = "Keep available to dress a full lineup.";
    } else if (needsWaivers(l, p)) {
      advice = "Review as NHL depth. An assignment requires waivers.";
    } else {
      advice =
        l.config.nhlRules && cap.used + cap.relief - assignmentSavings(l, p) < l.config.floor
          ? "Keep on the roster until payroll covers a possible assignment."
          : "Compare a reserve role with regular AHL minutes. Check payroll before a move.";
    }
    return [{ kind, incumbent, candidate, advice }];
  });
}

// Display only. Never spend, put a player on waivers or change a planned lineup.
export function floorReview(l: League) {
  if (
    l.level ||
    !l.config.nhlRules ||
    (l.phase !== "Training camp" && l.phase !== "Regular season")
  )
    return null;
  const cap = payroll(l, l.user);
  if (!cap.floorShortfall) return null;
  const places = Math.max(0, l.config.roster - cap.count);
  const options = roster(l, l.user, "minors")
    .filter((p) => p.contract && !p.ahlDeal && available(l, p))
    .map((p) => ({ player: p, charge: recallCost(l, p) }))
    .filter((r) => r.charge > 0 && r.charge <= cap.space)
    .sort((a, b) => b.charge - a.charge || a.player.id.localeCompare(b.player.id))
    .slice(0, places);
  const upper = Math.min(
    cap.space,
    options.reduce((sum, r) => sum + r.charge, 0),
  );
  return {
    shortfall: cap.floorShortfall,
    places,
    options,
    insufficient: upper < cap.floorShortfall,
  };
}
