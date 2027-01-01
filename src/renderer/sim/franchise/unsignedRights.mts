import type { Player } from "./types.mts";
// Expired professional deals also use status "rights". Keep established
// players in the professional information policy when their deals expire.
export const unsignedRights = (p: Player) =>
  p.status === "rights" &&
  !p.contract &&
  !p.firstDeal &&
  !p.career.length &&
  !p.minors?.length &&
  !p.totals?.regular?.gp;
