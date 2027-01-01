import { TELLS } from "./scouting.mts";
import { ageOf } from "./core.mts";
import { activeMentor } from "./mentors.mts";
import { planOf } from "./plans.mts";
import { validDate } from "./publicProspects.mts";
import { observationWeight } from "./scoutViews.mts";
import { savedOpinion } from "./viewerKnowledge.mts";
import type { League } from "./types.mts";

// Learning pace is an opinion about development. It is not willingness to
// follow instructions or evidence of composure. No extra development modifier.
export function learningEvidence(l: League, id: string) {
  const p = l.players[id];
  if (!p || p.status === "retired") return null;
  const plan = planOf(l, p);
  const opinion =
    !p.contract && (p.status === "pool" || p.status === "rights")
      ? savedOpinion(
          l,
          id,
          (v) => v[7] >= TELLS && v[7] <= 100 && observationWeight(v[0], l.date) >= 0.5,
        )
      : undefined;
  const mentor = plan && activeMentor(l, p);
  const knownAge = !p.estimatedBirth && validDate(p.birth) && p.birth < l.date;
  return {
    age: knownAge ? ageOf(l, p) : null,
    // Retain the observation date. Once the influence of the latest look has
    // halved, a fresh observation is needed to display a learning assessment.
    pace: opinion?.v.learns ? { label: opinion.v.learns, observedOn: opinion.date } : null,
    mentoring: plan?.mentor ? { active: !!mentor, mentorId: mentor?.id ?? null } : null,
    positionPractice: plan?.learning
      ? { slot: plan.learning.slot, games: plan.learning.games }
      : null,
  };
}
