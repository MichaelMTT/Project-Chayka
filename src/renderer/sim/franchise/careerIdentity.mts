import type { League } from "./types.mts";

// The original ID seeded scout observations. The slot suffix must never affect simulation.
const slot = /-slot-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const simulationId = (l: League) => l.id.replace(slot, "");
export const legacySlot = (id: string) => !slot.test(id);

/** Only at the final New Career action. Never on generation, import, restore or resume. */
export const newCareer = (l: League): League => ({
  ...l,
  id: simulationId(l) + "-slot-" + crypto.randomUUID(),
});
