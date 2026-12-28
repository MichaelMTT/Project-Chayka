import { entryDeal, rightsUntil } from "./market.mts";
import { isRestricted } from "./restricted.mts";
import type { League, Player } from "./types.mts";

export type UnsignedPick = {
  p: Player;
  /** Never under contract, so an entry-level deal is next */
  entry: boolean;
  draftClub: League["clubs"][number] | undefined;
  year: number | null;
  overall: number | null;
  deadline: string;
};

const known = (n: number | undefined) => (Number.isInteger(n) && n! > 0 ? n! : null);

/**
 * The unsigned players a club holds, by who drafted them. Restricted free agents have their own
 * page. Everyone else is always listed, so no rights can run out unseen.
 */
export function unsignedPicks(l: League) {
  const own: UnsignedPick[] = [],
    acquired: UnsignedPick[] = [],
    other: UnsignedPick[] = [];
  let hasRestricted = false;
  for (const p of Object.values(l.players)) {
    if (p.clubId !== l.user || p.status !== "rights") continue;
    if (isRestricted(l, p)) {
      hasRestricted = true;
      continue;
    }
    const entry = entryDeal(p);
    const draftClub = l.clubs.find((c) => c.id === p.drafted?.clubId);
    const into = !entry || !draftClub ? other : draftClub.id === l.user ? own : acquired;
    into.push({
      p,
      entry,
      draftClub,
      year: known(p.drafted?.year),
      overall: known(p.drafted?.overall),
      deadline: rightsUntil(l, p),
    });
  }
  return { own, acquired, other, hasRestricted };
}
