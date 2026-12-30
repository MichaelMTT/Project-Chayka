import { overallAs } from "./core.mts";
import { fit } from "./lines.mts";
import { learningChoices, learningGames, planGames, planOf } from "./plans.mts";
import type { League, Player } from "./types.mts";

export const milestones = {
  learning: planGames,
  practised: 3 * planGames,
  alternate: learningGames,
} as const;

// Descriptive labels for observed use, not boosts. A player is listed only
// when watchPlans awards the alternate. Keep legacy alternates as supplied.
export function familiarity(l: League, p: Player) {
  const positions: { slot: Player["position"]; tier: "Natural" | "Alternate" }[] = [
    { slot: p.position, tier: "Natural" },
  ];
  if (p.alternate && p.alternate !== p.position && p.position !== "G" && p.alternate !== "G")
    positions.push({ slot: p.alternate, tier: "Alternate" });
  const training = planOf(l, p)?.learning;
  if (!training || !learningChoices(p).some((slot) => slot === training.slot))
    return { positions, training: null };
  const { slot, games } = training;
  const tier =
    games < milestones.learning
      ? "Unfamiliar"
      : games < milestones.practised
        ? "Learning"
        : "Practised";
  return {
    positions,
    training: {
      slot,
      games,
      tier,
      remaining: learningGames - games,
      // Use the actual current lineup formula, holding today's ratings fixed.
      now: fit(p, slot),
      qualified: overallAs(p.ratings, slot),
    },
  };
}

export function positionSummary(l: League, p: Player) {
  const { positions, training } = familiarity(l, p);
  const listed = positions.map(({ slot, tier }) => slot + " " + tier.toLowerCase()).join(" · ");
  const progress =
    training &&
    `${training.slot} ${training.tier.toLowerCase()} · ${training.games}/${learningGames} games`;
  return {
    listed,
    progress,
    grade:
      training &&
      `${training.slot} lineup grade ${training.now} now · ${training.qualified} when qualified at today’s ratings`,
  };
}
