import type { Instruction, Lines, TeamSheet } from "../sim/engine/contract.mts";

/**
 * Ice time a club asks for. The bench plays towards these targets, and pages show the same ones, so
 * both read them here. Shares are of the time in one situation, for one player.
 */
export type Situation = "even" | "powerPlay" | "penaltyKill";
export type Shares = { even: number; powerPlay: number; penaltyKill: number };
/** How the bench shares time when a club asks for nothing, measured over 300 games */
export const usualShares = {
  forwards: [0.295, 0.27, 0.24, 0.195],
  defence: [0.37, 0.335, 0.295],
  powerPlay: [0.56, 0.44],
  penaltyKill: [0.52, 0.48],
} as const;
/** Minutes a club plays in each situation in an average game of 60 minutes */
export const situationMinutes = { even: 51, powerPlay: 4.4, penaltyKill: 4.2 } as const;
/** What a club can ask for, in percent. The bench cannot do more without playing a unit twice in a row. */
export const iceLimits = { forwards: [12, 38], defence: [20, 40], powerPlay: [50, 75] } as const;
/** What More or Less changes: about two minutes at even strength, and just under one on special teams */
const STEP = { even: 0.04, powerPlay: 0.2, penaltyKill: 0.2 } as const;
const orderOf = {
  even: "evenStrength",
  powerPlay: "powerPlay",
  penaltyKill: "penaltyKill",
} as const;
export const asked = (o: Instruction | undefined, s: Situation) => {
  const v = o?.[orderOf[s]];
  return v === "More" ? 1 : v === "Less" ? -1 : 0;
};
const whole = (list: readonly number[]) => {
  const total = list.reduce((a, b) => a + b, 0) || 1;
  return list.map((v) => v / total);
};
export const lineShares = (t: TeamSheet["iceTime"]) => whole(t?.forwards ?? usualShares.forwards);
export const pairShares = (t: TeamSheet["iceTime"]) => whole(t?.defence ?? usualShares.defence);
export const unitShares = (t: TeamSheet["iceTime"]): readonly number[] =>
  t?.powerPlay ? [t.powerPlay / 100, 1 - t.powerPlay / 100] : usualShares.powerPlay;

/** The share of each situation every dressed skater should play */
export function iceShares(
  lines: Lines,
  time: TeamSheet["iceTime"],
  orders: Record<string, Instruction | undefined>,
): Map<string, Shares> {
  const out = new Map<string, Shares>();
  const groups = [lines.forwards.flat(), lines.defence.flat()];
  for (const id of groups.flat()) out.set(id, { even: 0, powerPlay: 0, penaltyKill: 0 });
  const give = (units: readonly string[][], s: Situation, shares: readonly number[]) =>
    units.forEach((u, k) => {
      for (const id of u) {
        const p = out.get(id);
        if (p) p[s] += shares[k] ?? 0;
      }
    });
  give(lines.forwards, "even", lineShares(time));
  give(lines.defence, "even", pairShares(time));
  give(lines.powerPlay, "powerPlay", unitShares(time));
  give(lines.penaltyKill, "penaltyKill", usualShares.penaltyKill);
  // Time one player gets or gives up comes from the others of the same group.
  for (const s of ["even", "powerPlay", "penaltyKill"] as const)
    for (const group of groups) {
      const before = group.reduce((n, id) => n + out.get(id)![s], 0);
      const moved = group.filter((id) => asked(orders[id], s));
      if (!moved.length || !before) continue;
      for (const id of moved) {
        const p = out.get(id)!;
        p[s] = Math.min(0.9, Math.max(0, p[s] + STEP[s] * asked(orders[id], s)));
      }
      const rest = group.filter((id) => !moved.includes(id));
      const left = before - moved.reduce((n, id) => n + out.get(id)![s], 0);
      const now = rest.reduce((n, id) => n + out.get(id)![s], 0);
      if (now > 0) for (const id of rest) out.get(id)![s] *= Math.max(0, left) / now;
    }
  return out;
}
/** Minutes in an average game without overtime */
export const minutesOf = (s: Shares) =>
  s.even * situationMinutes.even +
  s.powerPlay * situationMinutes.powerPlay +
  s.penaltyKill * situationMinutes.penaltyKill;
