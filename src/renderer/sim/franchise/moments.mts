import { overall } from "./core.mts";
import { awardRaces } from "./season.mts";
import { roleAt } from "./tradeRole.mts";
import type { League, Player } from "./types.mts";

/*
 * What is worth stopping for: a big signing, the user's draft picks and the awards. Everything is
 * read from the career. Nothing is drawn again and nothing is saved.
 */
export type Moment =
  | { kind: "signed"; id: string; how: "joins" | "stays" | "starts"; salary: number; years: number }
  | { kind: "pick"; id: string }
  | { kind: "awards"; year: number };

/** A signing gets the stage when the player would dress in the upper half, or was a first-round pick. */
export function bigSigning(l: League, p: Player) {
  const { unit, text } = roleAt(l, p, l.user);
  if (text === "Extra") return p.drafted?.round === 1;
  return unit <= (p.position === "G" ? 1 : 2) || p.drafted?.round === 1;
}
/** The newest signings of every club, with the player where the name says who it is */
export function signings(l: League, most = 12) {
  const found: { date: string; clubId: string; text: string; p?: Player; stays: boolean }[] = [];
  const byName = new Map<string, Player | null>();
  for (const p of Object.values(l.players)) byName.set(p.name, byName.has(p.name) ? null : p);
  for (const m of l.moves) {
    if (found.length === most) break;
    if (m.kind !== "Signing" && m.kind !== "Extension") continue;
    found.push({
      date: m.date,
      clubId: m.clubs[0],
      text: m.text,
      p: byName.get(m.text.split(", ")[0]) ?? undefined,
      stays: m.kind === "Extension",
    });
  }
  return found;
}
/** The best unsigned players of a kind, best first. Equal players keep a fixed order. */
export const bestFree = (l: League, fits: (p: Player) => boolean) =>
  Object.values(l.players)
    .filter((p) => p.status === "free" && fits(p))
    .sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1));

export type Honour = {
  name: string;
  winner: string;
  value: string;
  /** Three names in the order of the alphabet, so the order gives nothing away */
  nominees: string[];
};
const major = (name: string) => (/MVP/.test(name) ? 2 : /valuable/.test(name) ? 1 : 0);
/** The awards of a season in the order of the evening, the most valuable player and the playoffs last */
export function honours(l: League, year: number): Honour[] {
  const h = l.history.find((x) => x.year === year);
  if (!h) return [];
  // The statistics are kept until training camp. Later only the winners are known.
  const races = year === l.season && l.phase !== "Training camp" ? awardRaces(l, h.champion) : [];
  return h.awards
    .map((a) => {
      const list = races.find((r) => r.name === a.name)?.list ?? [];
      const first = list[0]?.playerId === a.playerId ? list.slice(0, 3) : [];
      return {
        name: a.name,
        winner: a.playerId,
        value: a.value,
        nominees: (first.length > 1 ? first : [])
          .filter((x) => l.players[x.playerId])
          .map((x) => x.playerId)
          .sort((x, y) => l.players[x].name.localeCompare(l.players[y].name, "en")),
      };
    })
    .filter((a) => l.players[a.winner])
    .sort((a, b) => major(a.name) - major(b.name));
}
