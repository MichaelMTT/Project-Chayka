import { unsignedRights } from "../franchise/viewerKnowledge.mts";
import { overall } from "../franchise/core.mts";
import { matches } from "../franchise/filters.mts";
import type { League } from "../franchise/types.mts";

/** Players whose name fits, the best first. Prospects follow by name, so the order tells nothing. */
export function findPlayers(l: League, q: string, most = 7) {
  const found = Object.values(l.players).filter((p) => matches(p.name, q));
  return [
    ...found
      .filter((p) => p.status !== "pool" && !unsignedRights(p))
      .sort((a, b) => overall(b) - overall(a)),
    ...found
      .filter((p) => p.status === "pool" || unsignedRights(p))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1)),
  ].slice(0, most);
}
