import { clubName } from "./core.mts";
import type { League, Player } from "./types.mts";

type Move = League["moves"][number];

const hasPlayer = (m: Move, id: string) => m.participants?.some((p) => p.id === id);
const tradeKey = (date: string, clubs: string[], participants: { id: string }[]) =>
  JSON.stringify([date, [...clubs].sort(), participants.map((p) => p.id).sort()]);

/** Match the two records of each trade by stable participant and club IDs. */
function olderTrades(l: League, id: string, receipts: Move[]): Move[] {
  const counts = new Map<string, number>();
  for (const receipt of receipts) {
    if (receipt.kind !== "Trade" || !receipt.participants) continue;
    const key = tradeKey(receipt.date, receipt.clubs, receipt.participants);
    counts.set(key, 1 + (counts.get(key) ?? 0));
  }
  const short = (id: string) => l.clubs.find((c) => c.id === id)?.short ?? id;
  const rows: Move[] = [];
  for (const trade of l.pastTrades ?? []) {
    const participants = trade.players.flat().map(({ id, name }) => ({ id, name }));
    if (!participants.some((p) => p.id === id)) continue;
    const key = tradeKey(trade.date, trade.clubs, participants);
    const matched = counts.get(key) ?? 0;
    if (matched) {
      counts.set(key, matched - 1);
      continue;
    }
    const assets = trade.players.map(
      (side, i) =>
        [
          ...side.map((p) => p.name),
          ...trade.picks[i].map(
            (p) => `recorded pick: ${p.label}${p.terms ? ` (${p.terms})` : ""}`,
          ),
        ].join(", ") || "no assets recorded",
    );
    const [a, b] = trade.clubs.map(short);
    rows.push({
      date: trade.date,
      kind: "Trade",
      text: `${a} send ${assets[0]} to ${b} for ${assets[1]}`,
      clubs: [...trade.clubs],
      participants,
    });
  }
  return rows.reverse();
}

function draftRecord(l: League, p: Player): Move | undefined {
  if (!p.drafted) return;
  const { year, round, overall, clubId } = p.drafted;
  const club = l.clubs.find((c) => c.id === clubId);
  const name = club ? clubName(club) : clubId;
  const exactDate = l.scouting.drafted?.[p.id]?.[0];
  // Imported rights identify the opening rights holder. The importer can fill missing pick details
  // with defaults, so the rights record does not prove a selection date, pick or drafting club.
  const opening = l.source.kind === "import" && p.real && !exactDate;
  return {
    date: exactDate ?? String(opening ? l.config.startYear : year),
    kind: opening ? "Opening rights" : "Draft",
    text: opening
      ? `Opening roster records ${p.name}'s signing rights with ${name}.`
      : `Draft record for ${p.name}, round ${round}, ${overall} overall by ${name}.`,
    clubs: [clubId],
    participants: [{ id: p.id, name: p.name }],
  };
}

/** Only saved player IDs establish attribution. Equal dates keep ledger insertion order. */
export function playerTransactions(l: League, p: Player): League["moves"] {
  const active = l.moves.filter((m) => hasPlayer(m, p.id));
  const archived = (l.earlierMoves ?? []).filter((m) => hasPlayer(m, p.id)).reverse();
  const receipts = [...active, ...archived];
  const draft = receipts.some((m) => m.kind === "Draft") ? undefined : draftRecord(l, p);
  return [...receipts, ...olderTrades(l, p.id, receipts), ...(draft ? [draft] : [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
}
