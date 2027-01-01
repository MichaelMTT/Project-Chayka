import type { Condition, Deal, League, PickTerms, Player } from "./types.mts";
import { clubName, clubOf, logMove, logPlayers } from "./core.mts";

type Move = League["moves"][number];
type TradePick = { id: string; terms?: PickTerms; fallbackId?: string; conditionId?: string };
type TradeSide = {
  players: { id: string; retainedShare?: number }[];
  picks: TradePick[];
};
export type SettlementStage = "playoffs" | "season" | "draft";
type Settlement = {
  stage: SettlementStage;
  /** Games, points, playoff qualification (0/1), or one-based lottery position. */
  observed: number | null;
  conditionMet: boolean;
  protection: "exercised" | "cleared" | "unknown" | null;
  originalOwnerId: string | null;
  award?: { pickId: string; clubId: string };
};
type ConditionalReceipt = Settlement & {
  kind: "Conditional pick";
  conditionId: string;
  pickId: string;
  fallbackId?: string;
  terms: PickTerms;
  season: number;
};
export type ReceiptAsset =
  | ConditionalReceipt
  | { kind: "Trade"; sides: [TradeSide, TradeSide] }
  | {
      kind: "Draft";
      pickId: string;
      playerId: string;
      year: number;
      round: number;
      overall: number;
    };

/** File the agreed public assets on the existing receipt, using actual side order. */
export function logTradeAssets(l: League, d: Deal, text: string) {
  const side = (i: 0 | 1): TradeSide => ({
    players: d.players[i].map((id) => ({
      id,
      ...(d.retain?.[id] ? { retainedShare: d.retain[id] } : {}),
    })),
    picks: d.picks[i].map((id) => {
      const terms = d.terms?.[id];
      if (!terms) return { id };
      const { kind, subject, target } = terms;
      const condition = l.conditions.find(
        (c) => c.pick === id && c.from === d.clubs[i] && c.to === d.clubs[1 - i],
      );
      return {
        id,
        terms: { kind, subject, target },
        ...(condition && { conditionId: condition.id }),
        ...(condition?.otherwise && { fallbackId: condition.otherwise }),
      };
    }),
  });
  logPlayers(
    l,
    d.players.flat().map((id) => l.players[id]),
    "Trade",
    text,
    ...d.clubs,
  );
  l.moves[0].asset = { kind: "Trade", sides: [side(0), side(1)] };
}

/** Record the ruling while its actual award and the outstanding condition are both known. */
export function logConditionalSettlement(
  l: League,
  c: Condition,
  result: Settlement,
  text: string,
) {
  const { kind, subject, target } = c;
  logMove(l, "Conditional pick", text, c.from, c.to);
  l.moves[0].asset = {
    kind: "Conditional pick",
    conditionId: c.id,
    pickId: c.pick,
    ...(c.otherwise && { fallbackId: c.otherwise }),
    terms: { kind, subject, target },
    season: c.season,
    ...result,
  };
}

/** Only structured exchanges and rulings establish a link. Old receipt text is left intact. */
export function trackedDraftPicks(l: League) {
  const ids = new Set<string>();
  for (const rows of [l.moves, l.earlierMoves ?? []])
    for (const row of rows) {
      if (row.asset?.kind === "Trade")
        for (const side of row.asset.sides)
          for (const pick of side.picks) {
            ids.add(pick.id);
            if (pick.fallbackId) ids.add(pick.fallbackId);
          }
      if (row.asset?.kind === "Conditional pick") {
        ids.add(row.asset.pickId);
        if (row.asset.award) ids.add(row.asset.award.pickId);
      }
    }
  return ids;
}

/** Final selection evidence is independent of the team that originally owned the pick. */
export function logTrackedSelection(
  l: League,
  pick: { pickId: string; clubId: string; round: number; overall: number },
  p: Player,
) {
  logPlayers(
    l,
    p,
    "Draft",
    `${pick.overall}. ${clubName(clubOf(l, pick.clubId))} select ${p.name}`,
    pick.clubId,
  );
  l.moves[0].asset = {
    kind: "Draft",
    pickId: pick.pickId,
    playerId: p.id,
    year: l.season + 1,
    round: pick.round,
    overall: pick.overall,
  };
}

const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const positive = (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0;
const termKinds = ["playoffs", "games", "points", "lottery"] as readonly unknown[];
const validTerms = (v: unknown): v is PickTerms =>
  record(v) && termKinds.includes(v.kind) && id(v.subject) && positive(v.target);

function validSettlement(v: Record<string, unknown>, move: Move) {
  if (
    move.clubs.length !== 2 ||
    move.clubs[0] === move.clubs[1] ||
    !id(v.conditionId) ||
    !id(v.pickId) ||
    (v.fallbackId !== undefined && (!id(v.fallbackId) || v.fallbackId === v.pickId)) ||
    !positive(v.season) ||
    (v.stage !== "playoffs" && v.stage !== "season" && v.stage !== "draft") ||
    !validTerms(v.terms) ||
    !(v.originalOwnerId === null || id(v.originalOwnerId))
  )
    return false;
  const observed = v.observed;
  const { kind, target } = v.terms;
  if (
    kind === "lottery"
      ? observed !== null && !positive(observed)
      : typeof observed !== "number" || !Number.isSafeInteger(observed) || observed < 0
  )
    return false;
  if (kind === "playoffs" && observed !== 0 && observed !== 1) return false;
  const met =
    typeof observed === "number" &&
    (kind === "lottery"
      ? observed > target
      : kind === "playoffs"
        ? observed === 1
        : observed >= target);
  const protection =
    kind !== "lottery" ? null : observed === null ? "unknown" : met ? "cleared" : "exercised";
  if (v.conditionMet !== met || v.protection !== protection) return false;
  if (v.award === undefined) return !met || v.originalOwnerId === null;
  return (
    record(v.award) &&
    id(v.award.pickId) &&
    v.award.clubId === move.clubs[1] &&
    (met
      ? v.award.pickId === v.pickId && v.originalOwnerId === v.award.clubId
      : v.award.pickId === v.fallbackId)
  );
}

function validAsset(v: unknown, move: Move): v is ReceiptAsset {
  if (!record(v) || v.kind !== move.kind) return false;
  if (v.kind === "Conditional pick") return validSettlement(v, move);
  if (v.kind === "Draft")
    return (
      move.clubs.length === 1 &&
      id(v.pickId) &&
      id(v.playerId) &&
      move.participants?.length === 1 &&
      move.participants[0].id === v.playerId &&
      positive(v.year) &&
      positive(v.round) &&
      positive(v.overall)
    );
  if (v.kind !== "Trade" || move.clubs.length !== 2 || move.clubs[0] === move.clubs[1])
    return false;
  if (!Array.isArray(v.sides) || v.sides.length !== 2) return false;
  const players: string[] = [];
  const picks = new Set<string>();
  for (const side of v.sides) {
    if (!record(side) || !Array.isArray(side.players) || !Array.isArray(side.picks)) return false;
    for (const p of side.players) {
      if (
        !record(p) ||
        !id(p.id) ||
        players.includes(p.id) ||
        (p.retainedShare !== undefined &&
          (typeof p.retainedShare !== "number" || !(p.retainedShare > 0 && p.retainedShare <= 0.5)))
      )
        return false;
      players.push(p.id);
    }
    for (const p of side.picks) {
      if (!record(p) || !id(p.id) || picks.has(p.id)) return false;
      if (p.terms !== undefined && !validTerms(p.terms)) return false;
      if (p.conditionId !== undefined && (!id(p.conditionId) || !validTerms(p.terms))) return false;
      if (
        p.fallbackId !== undefined &&
        (!id(p.fallbackId) || !record(p.terms) || p.terms.kind !== "lottery")
      )
        return false;
      picks.add(p.id);
    }
  }
  const participants = move.participants ?? [];
  return (
    (picks.size > 0 || players.length > 0) &&
    participants.length === players.length &&
    participants.every((p, i) => p.id === players[i])
  );
}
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
        (m.participants === undefined ||
          (Array.isArray(m.participants) &&
            m.participants.every(
              (p: { id?: unknown; name?: unknown }) =>
                p && typeof p.id === "string" && typeof p.name === "string" && p.name.length > 0,
            ))) &&
        Array.isArray(m.clubs) &&
        m.clubs.every((id: unknown) => typeof id === "string") &&
        (m.asset === undefined || validAsset(m.asset, m)),
    )
  );
}
/** Split at recorded names, including two players with identical names in one trade.
 * Never point an unavailable historical identity at a different current player. */
export function receiptParts(m: Move) {
  const parts: { text: string; id?: string }[] = [];
  let start = 0;
  for (const p of m.participants ?? []) {
    const at = m.text.indexOf(p.name, start);
    if (at < 0) continue;
    if (at > start) parts.push({ text: m.text.slice(start, at) });
    parts.push({ text: p.name, id: p.id });
    start = at + p.name.length;
  }
  if (start < m.text.length) parts.push({ text: m.text.slice(start) });
  return parts;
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
