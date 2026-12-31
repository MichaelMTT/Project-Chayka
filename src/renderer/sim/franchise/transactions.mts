import type { League, Player } from "./types.mts";
import { clubName } from "./core.mts";

type Move = League["moves"][number];
/** The log is newest first. Retain its insertion order for transactions on the same date. */
export function transactionRows(l: League) {
  const names = new Map(l.clubs.map((c) => [c.id, c.short + " " + clubName(c)]));
  return [...l.moves, ...(l.earlierMoves ?? []).slice().reverse()]
    .map((m, i) => ({
      ...m,
      i,
      search: [m.date, m.text, m.kind, ...m.clubs.map((c) => names.get(c))].join(" "),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
export function validHistory(rows: unknown): rows is Move[] {
  return (
    Array.isArray(rows) &&
    rows.every(
      (m) =>
        m &&
        typeof m.text === "string" &&
        typeof m.kind === "string" &&
        typeof m.date === "string" &&
        Array.isArray(m.clubs) &&
        m.clubs.every((id: unknown) => typeof id === "string"),
    )
  );
}
/** Old receipts store text. A shared name is not enough evidence to link to either namesake. */
export function nameIndex(l: League) {
  const index = new Map<string, Player | null>();
  for (const p of Object.values(l.players)) index.set(p.name, index.has(p.name) ? null : p);
  return index;
}
export function peopleIn(index: ReturnType<typeof nameIndex>, text: string, preferred?: Player) {
  const found: Player[] = [];
  if (preferred) found.push(preferred);
  for (const [name, p] of index) if (p && p !== preferred && text.includes(name)) found.push(p);
  return found;
}
