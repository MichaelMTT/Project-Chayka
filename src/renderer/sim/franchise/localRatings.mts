import type { LocalTeam } from "./art.mts";
import type { Position } from "../engine/contract.mts";
import type { Player, Ratings } from "./types.mts";
import { clamp, overallAs } from "./core.mts";

export type LocalRatings = Pick<Player, "ratings" | "shoots">;

/** Blue-Line overalls already use the displayed scale. The match engine converts to quality. */
export function localRatings(
  row: Record<string, string>,
  position: Position,
): LocalRatings | undefined {
  const mean = (...keys: string[]) => {
    const values = keys.map((k) => (row[k]?.trim() ? Number(row[k]) : NaN));
    if (values.some((v) => !Number.isInteger(v) || v < 0 || v > 99)) return NaN;
    return Math.round(values.reduce((sum, v) => sum + v, 0) / keys.length);
  };
  const target = mean("overall");
  const shoots = row.hand === "Right" ? "R" : row.hand === "Left" ? "L" : undefined;
  if (!shoots || !target) return;
  const goalie = position === "G";
  const ratings: Ratings = {
    skating: goalie ? mean("Speed", "Agility") : mean("Speed", "Acceleration", "Agility"),
    shooting: goalie
      ? 35
      : mean("Slap shot accuracy", "Wrist shot accuracy", "Slap shot power", "Wrist shot power"),
    passing: goalie ? mean("Passing") : mean("Passing", "Offensive awareness"),
    puck: goalie ? 35 : mean("Deking", "Puck control", "Hand eye"),
    defence: goalie ? 35 : mean("Defensive awareness", "Stick checking", "Shot blocking"),
    physical: goalie ? 35 : mean("Balance", "Body checking", "Strength"),
    faceoffs: goalie ? 35 : mean("Faceoffs"),
    goaltending: goalie ? target : 12,
  };
  if (!Object.values(ratings).every(Number.isFinite)) return;
  // Match the source overall as closely as positional weights allow. Keep actual draw skill.
  if (!goalie) {
    const adjust = ["skating", "shooting", "passing", "puck", "defence", "physical"] as const;
    const ceiling = overallAs(
      { ...ratings, ...Object.fromEntries(adjust.map((k) => [k, 99])) },
      position,
    );
    const achievable = Math.min(ceiling, target);
    for (let i = 0; i < 100; i++) {
      const gap = achievable - overallAs(ratings, position);
      if (!gap) break;
      const step = Math.sign(gap);
      if (adjust.every((k) => ratings[k] === (step > 0 ? 99 : 0))) break;
      const previous = { ...ratings };
      for (const k of adjust) ratings[k] = clamp(ratings[k] + step, 0, 99);
      // A floating-point half-point boundary can skip an integer on a whole-group shift.
      if ((overallAs(ratings, position) - achievable) * step > 0) {
        for (const k of adjust) {
          ratings[k] = previous[k];
          if (overallAs(ratings, position) === achievable) break;
        }
      }
    }
  }
  return { ratings, shoots };
}

export function ratingSummary(teams: LocalTeam[]) {
  const players = teams.flatMap((team) => team.players);
  const rated = players.filter((p) => p.ratings).length;
  return rated === players.length
    ? "NHL ratings with Chayka modifiers"
    : rated + " of " + players.length + " NHL ratings, remaining ratings simulated";
}
