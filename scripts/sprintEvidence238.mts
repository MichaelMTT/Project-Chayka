// Offline only. Supply completed games from one career. Match reports lack
// 5v5-specific player workloads, so these are descriptive all-strength splits.
import type { MatchReport, MatchSetup } from "../src/renderer/sim/engine/contract.mts";
import type { League, Player } from "../src/renderer/sim/franchise/types.mts";
import { learningEvidence } from "../src/renderer/sim/franchise/learningEvidence.mts";
import { canLead, letterOf } from "../src/renderer/sim/franchise/leaders.mts";
import { activeMentor } from "../src/renderer/sim/franchise/mentors.mts";
import { validDate } from "../src/renderer/sim/franchise/publicProspects.mts";
import { viewSkills, type ScoutRange } from "./viewSkills238.mts";

type Game = { date: string; setup: MatchSetup; report: MatchReport };
function benchmark(l: League, p: Player, games: readonly Game[]) {
  const seen = new Set<string>();
  const goalie = p.position === "G";
  let seconds = 0,
    primary = 0,
    shots = 0,
    allowed = 0;
  for (const { date, setup, report } of games) {
    if (!validDate(date) || date > l.date || !setup.matchId || setup.matchId !== report.matchId)
      continue;
    const side = setup.teams.findIndex((t) => t.clubId === l.user);
    if (
      side < 0 ||
      !setup.teams[side].players.some((q) => q.id === p.id && (q.position === "G") === goalie) ||
      setup.teams[1 - side].players.some((q) => q.id === p.id)
    )
      continue;
    const s = report.final.players[p.id];
    if (!s || !Number.isFinite(s.toi) || s.toi <= 0) continue;
    if (seen.has(report.matchId)) throw Error("Duplicate match report");
    seen.add(report.matchId);
    if (goalie) {
      if (!Number.isSafeInteger(s.sa) || !Number.isSafeInteger(s.ga) || s.ga < 0 || s.ga > s.sa)
        throw Error("Invalid goalie counts");
      shots += s.sa;
      allowed += s.ga;
    } else {
      const assists = report.events.filter(
        (e) =>
          e.type === "goal" &&
          e.side === (side === 0 ? "home" : "away") &&
          e.assists?.includes(p.id),
      );
      if (assists.length !== s.a) throw Error("Incomplete goal credits");
      primary += assists.filter((e) => e.assists?.[0] === p.id).length;
    }
    seconds += s.toi;
  }
  const sample = { games: seen.size, seconds, strength: "all strengths" as const };
  return goalie
    ? {
        ...sample,
        key: "goalie.stopping" as const,
        shots,
        allowed,
        saveFraction: shots ? (shots - allowed) / shots : null,
      }
    : {
        ...sample,
        key: "skater.primaryDistribution" as const,
        primary,
        per60: seconds ? (primary * 3600) / seconds : null,
      };
}

// One review prompt, never a growth or morale adjustment. A goalie can mentor
// another goalie but cannot wear a letter or earn skater drill repetitions.
export function sprintEvidence(
  l: League,
  id: string,
  reports: readonly ScoutRange[] = [],
  games: readonly Game[] = [],
) {
  const p = l.players[id];
  if (
    !p ||
    p.id !== id ||
    p.clubId !== l.user ||
    !p.contract ||
    !(p.status === "club" || p.status === "minors")
  )
    return null;
  const scope = p.position === "G" ? "goalie" : "skater";
  const learning = learningEvidence(l, id);
  const letter = canLead(p, l.user) ? letterOf(l, p) : null;
  const mentoring = Object.values(l.players).some(
    (q) => q.id !== id && q.clubId === l.user && activeMentor(l, q)?.id === id,
  );
  const review = learning?.mentoring?.active
    ? "Review the current development plan with the assigned mentor."
    : learning?.mentoring
      ? "Check mentor availability before the next practice."
      : learning?.positionPractice
        ? "Review recorded games at the new position."
        : mentoring
          ? "Check in on the assigned player's development plan."
          : letter
            ? "Review the leadership group's feedback."
            : null;
  return {
    learning: { key: scope + ".learning", evidence: learning },
    leadership: { key: scope + ".leadership", letter, mentoring },
    review,
    benchmark: benchmark(l, p, games),
    scouting: viewSkills(
      { viewer: l.user, player: id, position: p.position, asOf: l.date },
      reports,
    ),
  };
}
