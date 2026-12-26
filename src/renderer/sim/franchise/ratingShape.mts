import type { Ratings } from "./types.mts";

/** Position offsets on the displayed scale, before settling on the target overall. */
export const shape: Record<string, Partial<Ratings>> = {
  C: { passing: 2, faceoffs: 6, physical: -4 },
  W: { shooting: 3, skating: 1, faceoffs: -20, physical: -2 },
  D: { defence: 5, shooting: -9, puck: -4, faceoffs: -38, physical: 3 },
};
