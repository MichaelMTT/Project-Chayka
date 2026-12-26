import { overall } from "../franchise/core.mts";
import type { League } from "../franchise/types.mts";

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Whether a name contains what was typed, whatever the accents and capitals */
export const matches = (s: string, q: string) => plain(s).includes(plain(q));

/** Players whose name fits, the best first. Prospects follow by name, so the order tells nothing. */
export function findPlayers(l: League, q: string, most = 7) {
  const found = Object.values(l.players).filter((p) => matches(p.name, q));
  return [
    ...found.filter((p) => p.status !== "pool").sort((a, b) => overall(b) - overall(a)),
    ...found
      .filter((p) => p.status === "pool")
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1)),
  ].slice(0, most);
}
