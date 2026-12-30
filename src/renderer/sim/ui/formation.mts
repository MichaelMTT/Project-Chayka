import { RINK, type Tactics } from "../engine/contract.mts";
import { attackSpot, defendSpot, type Read } from "../../engine/shape.mts";

// Match live.mts's unit-to-skater assignments. The first PK forward takes the
// centre slot, not the left wing. Keep the saved lineup in its original order.
const slots = { powerPlay: [3, 0, 1, 2, 4], penaltyKill: [1, 0, 3, 4] } as const;
export type Situation = keyof typeof slots;
export const width = 2 * RINK.halfWidth + 5;
export const height = RINK.halfLength - RINK.blueLine + 7;
export const origin = (unit: Situation) =>
  unit === "powerPlay" ? RINK.halfLength + 2 : 5 - RINK.blueLine;

/** A settled 5-on-4 with the puck at the point. Both teams face up the page in their own view. */
export function formation(unit: Situation, tactics: Tactics) {
  const pp = unit === "powerPlay";
  const read: Read = {
    px: pp ? 37 : -37,
    py: 0,
    side: 1,
    zone: pp ? 1 : -1,
    tactics,
    plan: "normal",
    edge: pp ? 1 : -1,
    count: slots[unit].length,
  };
  return slots[unit].map((slot) => {
    const [x, y] = pp ? attackSpot(slot, read, true) : defendSpot(slot, read);
    // Put the names outside close pairs without displacing any skater.
    const label = pp ? x >= 78 && Math.abs(y) < 15 : y !== 0 || x <= -65;
    return {
      left: ((width / 2 + y) * 100) / width,
      top: ((origin(unit) - x) * 100) / height,
      label: label ? (y < 0 ? "left" : "right") : "below",
    };
  });
}
export type Marker = ReturnType<typeof formation>[number];
