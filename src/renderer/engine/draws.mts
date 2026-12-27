import type { Tactics } from "../sim/engine/contract.mts";
import { clamp } from "./rules.mts";
import type { Spot } from "./shape.mts";

/** Set plays after a won draw at five against five. Everything is in the winner's own frame. */
export type Zone = "attack" | "neutral" | "own";
export type Play =
  | "Point shot"
  | "Shot from the slot"
  | "Across to the far point"
  | "Quick up the wing"
  | "Dump it in"
  | "Up the boards"
  | "Behind the net"
  | "Clear the zone";
export const drawZone = (x: number): Zone => (x > 25 ? "attack" : x < -25 ? "own" : "neutral");
const choice = { attack: "drawAttack", neutral: "drawNeutral", own: "drawOwn" } as const;

/** Who is on the ice for the winner, as far as the bench needs it to choose */
export type Unit = {
  /** Best shot among the defenders, and among the wingers */
  point: number;
  wing: number;
  /** Passing of the defenders */
  outlet: number;
  protect: boolean;
  /** Where the dot is, towards the net being attacked */
  x: number;
};
/** The play for this draw, or null to hold the puck as without a play. */
export function pickPlay(tactics: Tactics, zone: Zone, unit: Unit, rng: () => number): Play | null {
  const v = tactics[choice[zone]];
  if (!v || v === "Hold the puck") return null;
  // Beside the attacking blue line there is no ice left to pass up.
  const room = unit.x < 10;
  if (v !== "Assistant decides") return v === "Quick up the wing" && !room ? null : v;
  const lean = (n: number) => clamp(1 + n * 0.06, 0.3, 2.5);
  const list: [Play | null, number][] =
    zone === "attack"
      ? [
          ["Point shot", lean(unit.point - unit.wing + 6)],
          ["Shot from the slot", lean(unit.wing - unit.point - 6)],
          ["Across to the far point", lean(unit.outlet - 70) * 0.8],
          [null, 1],
        ]
      : zone === "neutral"
        ? [
            ["Quick up the wing", !room ? 0 : unit.protect ? 0.3 : lean(unit.outlet - 70)],
            ["Dump it in", unit.protect ? 2 : 0.8],
            [null, 1],
          ]
        : [
            ["Up the boards", 1],
            ["Behind the net", lean(unit.outlet - 70)],
            ["Clear the zone", unit.protect ? 2 : 0.2],
            [null, 1],
          ];
  let left = rng() * list.reduce((n, [, w]) => n + w, 0);
  for (const [play, w] of list) if ((left -= w) < 0) return play;
  return null;
}
/** A clean win gives the play its chance. A better centre wins more draws, and more of them cleanly. */
export const cleanChance = (edge: number) => clamp(0.6 + edge * 0.01, 0.25, 0.92);

/** Where the play wants a skater while it runs, or null for his usual place. s is the side of the dot. */
export function playSpot(play: Play, slot: number, s: number): Spot | null {
  const strong = (slot === 0 || slot === 3 ? -1 : 1) === s,
    back = slot === 3 || slot === 4;
  switch (play) {
    case "Point shot":
      return back ? null : slot === 1 ? [83, s * 3] : strong ? [74, s * 12] : [80, -s * 6];
    case "Shot from the slot":
      // The winger from the middle comes around the circle. The centre drives the net.
      return back ? null : slot === 1 ? [84, s * 2] : strong ? [76, s * 16] : [62, s * 12];
    case "Across to the far point":
      if (back) return strong ? [40, s * 18] : [40, -s * 11];
      return slot === 1 ? [83, s * 2] : strong ? [76, s * 14] : [80, -s * 7];
    case "Quick up the wing":
      return back || slot === 1 ? null : [14, strong ? s * 30 : -s * 27];
    case "Dump it in":
      return back ? null : [21, [-24, 0, 24][slot] ?? 0];
    case "Up the boards":
      return back ? null : slot === 1 ? [-46, s * 14] : strong ? [-46, s * 34] : [12, -s * 12];
    case "Behind the net":
      return back
        ? strong
          ? null
          : [-80, -s * 14]
        : slot === 1
          ? [-66, -s * 8]
          : [-42, strong ? s * 34 : -s * 34];
    case "Clear the zone":
      return null;
  }
}
