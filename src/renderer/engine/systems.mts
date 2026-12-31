import type { PlayerSheet, Position, Ratings, Tactics } from "../sim/engine/contract.mts";

/**
 * What a system adds next to where it puts the skaters. Every entry gives something and takes
 * something, so no choice is best in every game. Shares are added to the chance of the play.
 */
const forecheck: Record<Tactics["forecheck"], [stick: number, hit: number, legs: number]> = {
  // Stick checks in their end, body checks there, and how fast the forwards tire
  "1-2-2": [0, 1, 1],
  "2-1-2": [0.05, 1.35, 1.05],
  "2-3": [0.015, 1.15, 1.03],
  "1-1-3": [-0.02, 0.75, 0.97],
  "1-3-1": [-0.01, 0.85, 0.98],
};
const twoDeep = (t: Tactics) => t.forecheck === "2-1-2" || t.forecheck === "2-3";
export const legs = (t: Tactics) => forecheck[t.forecheck][2];
/** How the club without the puck checks a carrier who is still in the carrier's own end. */
export function deepCheck(t: Tactics, against: Tactics): [stick: number, hit: number] {
  const [stick, hit] = forecheck[t.forecheck];
  // The boards are safe. A reverse leaves two hunters on the wrong side, and is slow against one.
  const calm =
    against.breakout === "Up the boards"
      ? 0.025
      : against.breakout === "Reverse"
        ? twoDeep(t)
          ? 0.06
          : -0.015
        : 0;
  return [stick - calm, hit];
}
/** The same for penalty killers. x is the puck in the frame of the power play. */
export function readPowerPlay(t: Tactics, x: number): number {
  if (x < 25) return 0;
  const high = x < 58;
  if (t.penaltyKill === "Diamond") return high ? 0.09 : -0.09;
  if (t.penaltyKill === "Wedge") return high ? -0.12 : 0.13;
  if (t.penaltyKill === "Aggressive") return high ? 0.13 : -0.09;
  return 0.055;
}

const middle: Record<Tactics["neutralZone"], number> = {
  "1-2-2 trap": 0,
  "1-3-1": 0.1,
  "Left wing lock": 0.08,
  "Aggressive gap": 0.02,
};
const own: Record<Tactics["coverage"], number> = {
  Zone: 0,
  "Man-to-man": 0.07,
  Hybrid: 0.05,
  Collapse: -0.03,
};
/**
 * How much better a club reads passes. x is the puck in the frame of the club that passes, and
 * left is true on the side of the defending left wing.
 */
export function readPass(t: Tactics, x: number, left: boolean): number {
  // Three skaters back also break up the first passes over the line.
  if (x > 25) return own[t.coverage] + (t.forecheck === "1-1-3" && x < 60 ? 0.12 : 0);
  if (x < -25) return 0;
  return (
    middle[t.neutralZone] +
    (t.neutralZone === "Left wing lock" && left ? 0.14 : 0) +
    (t.forecheck === "1-1-3" ? 0.22 : t.forecheck === "1-3-1" ? 0.06 : 0)
  );
}
/** A crowd in front or on one side is good for chances and easy to read. */
const crowd: Record<Tactics["offence"], number> = {
  Cycle: 0,
  Overload: 0.08,
  "Behind the net": 0.06,
  "Net-front": 0.09,
  "Point shots": 0.05,
};
export const crowded = (t: Tactics) => crowd[t.offence];
/** Defenders step in front of shooters who are known to shoot from anywhere. */
export const expected = (style: Tactics["shooting"], own?: string) =>
  (style === "Shoot on sight" ? 0.12 : style === "Shoot more" ? 0.06 : 0) +
  (own === "Shoot more" ? 0.08 : own === "Shoot less" ? -0.05 : 0);
export const roles: Position[] = ["LW", "C", "RW", "LD", "RD"];
// Positioning costs apply to play in the assigned role. Keep raw speed, strength and goaltending.
const duties: (keyof Ratings)[][] = [
  ["puck", "passing", "shooting"],
  ["faceoffs", "passing", "puck", "defence"],
  ["puck", "passing", "shooting"],
  ["defence", "passing", "puck"],
  ["defence", "passing", "puck"],
];
export function fit(
  position: string,
  slot: number,
  alternate?: string,
  learning?: PlayerSheet["familiarity"],
) {
  const role = roles[slot];
  if (!role || position === "G" || position === role || alternate === role) return 1;
  if (position.endsWith("D") !== role.endsWith("D")) return 0.92;
  const tier =
    !alternate && learning?.slot === role && (learning.tier === 1 || learning.tier === 2)
      ? learning.tier
      : 0;
  return 1 - ((role === "C" || position === "C" ? 0.02 : 0.01) * (3 - tier)) / 3;
}
export function roleRatings(
  p: Pick<PlayerSheet, "position" | "alternate" | "ratings" | "familiarity">,
  slot: number,
) {
  const factor = fit(p.position, slot, p.alternate, p.familiarity);
  if (factor === 1) return p.ratings;
  const ratings = { ...p.ratings };
  for (const key of duties[slot]) ratings[key] *= factor;
  return ratings;
}

/**
 * What a bench changes by itself, from what it can see: the score, the clock and its own zone. Only
 * tactics that every coach can choose. Null keeps the club's own system.
 */
export function answer(own: Tactics, foe: Tactics, seen: Seen): Partial<Tactics> | null {
  const { diff, left, robbed } = seen;
  const change: { -readonly [K in keyof Tactics]?: Tactics[K] } = {};
  if ((diff < 0 && left <= 1200) || (diff < -1 && left <= 2400)) {
    if (own.forecheck !== "2-3") change.forecheck = "2-1-2";
    if (left <= 600 && own.shooting === "Balanced") change.shooting = "Shoot more";
  } else if (diff > 0 && diff < 3 && left <= 600) change.forecheck = "1-1-3";
  if (twoDeep(foe) && robbed >= 3) change.breakout = "Reverse";
  return Object.keys(change).some((k) => change[k as keyof Tactics] !== own[k as keyof Tactics])
    ? change
    : null;
}
export type Seen = {
  /** Goals ahead */
  diff: number;
  /** Seconds left of regulation */
  left: number;
  /** Pucks taken away from the club in its own zone this period */
  robbed: number;
};
