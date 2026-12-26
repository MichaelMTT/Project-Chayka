import { settleConditions } from "./conditions.mts";
import {
  clamp,
  clubName,
  clubOf,
  logMove,
  overall,
  pick,
  roll,
  roster,
  tell,
  group,
  promise,
  quality,
} from "./core.mts";
import { learning } from "./growth.mts";
import { pickLabel } from "./market.mts";
import { standings } from "./records.mts";
import type { League, Player } from "./types.mts";

function noise(id: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}
export type Report = {
  known: number;
  now: [number, number];
  ceiling: [number, number];
  /** How quickly the prospect learns, once the scouts have seen enough to say */
  learns: "Quickly" | "Usual" | "Slowly" | null;
  rank: number;
};
/** How wide the ranges are before anyone has watched the prospect */
export const unseen = { now: 14, ceiling: 32 };
/** Share of the scouting at which scouts can tell how quickly a prospect learns */
export const TELLS = 80;
/** From here on there is next to nothing left to see. */
export const DONE = 95;
/** What the user's scouts think. The interface never shows a prospect's true ratings. */
export function report(l: League, p: Player): Report {
  const known = l.scouting.knowledge[p.id] ?? 0;
  const range = (value: number, wide: number, salt: number): [number, number] => {
    const width = Math.round(wide * (1 - known / 115) + 1);
    // Below 99, so that a range never closes on the true rating.
    const low = Math.min(98, Math.round(value - width * noise(p.id, salt)));
    return [clamp(low, 30, 99), clamp(low + width, 30, 99)];
  };
  const now = range(overall(p), unseen.now, 1),
    ceiling = range(p.potential, unseen.ceiling, 2);
  const by = learning(p),
    learns = known < TELLS ? null : by > 0.4 ? "Quickly" : by < -0.4 ? "Slowly" : "Usual";
  return {
    known: Math.round(known),
    now,
    ceiling,
    learns,
    // Learning moves a ceiling by several points until 24, up or down.
    rank:
      (now[0] + now[1]) * 0.35 +
      (ceiling[0] + ceiling[1]) * 0.65 +
      (learns === "Quickly" ? 4 : learns === "Slowly" ? -4 : 0),
  };
}
export const prospects = (l: League) => Object.values(l.players).filter((p) => p.status === "pool");
/** The prospects an assignment covers: everyone, the shortlist or one nation */
export const covered = (l: League, where: string, pool = prospects(l)) =>
  where === "Shortlist"
    ? pool.filter((p) => l.scouting.list.includes(p.id))
    : where === "Everywhere"
      ? pool
      : pool.filter((p) => p.nation === where);
export function scoutDay(l: League) {
  const pool = prospects(l);
  for (const s of l.staff.filter((x) => x.role === "Scout" && x.clubId === l.user)) {
    const where = l.scouting.assigned[s.id] ?? "Everywhere";
    const open = (p: Player) => (l.scouting.knowledge[p.id] ?? 0) < DONE;
    // With everyone there known, or nobody to watch, a scout helps out everywhere.
    let list = covered(l, where, pool).filter(open);
    if (!list.length) list = pool.filter(open);
    if (!list.length) continue;
    for (let i = 0; i < 4; i++) {
      const p = pick(l, list);
      const k = l.scouting.knowledge[p.id] ?? 0;
      l.scouting.knowledge[p.id] = clamp(k + (s.rating / 70) * 7 * (1 - k / 130), 0, 100);
    }
  }
}
export function assignScout(l: League, staffId: string, where: string): League {
  return {
    ...l,
    scouting: { ...l.scouting, assigned: { ...l.scouting.assigned, [staffId]: where } },
  };
}
export function shortlist(l: League, playerId: string): League {
  const list = l.scouting.list.includes(playerId)
    ? l.scouting.list.filter((x) => x !== playerId)
    : [...l.scouting.list, playerId];
  return { ...l, scouting: { ...l.scouting, list } };
}
/** The shortlist in the user's own order, without prospects who are already drafted */
export const listed = (l: League) =>
  l.scouting.list.filter((id) => l.players[id]?.status === "pool");
/** Puts a prospect at a place on the user's list. 0 is the first. */
export function rankListed(l: League, playerId: string, place: number): League {
  const list = listed(l);
  if (!list.includes(playerId)) throw Error("That prospect is not on your shortlist.");
  const rest = list.filter((id) => id !== playerId);
  rest.splice(clamp(place, 0, rest.length), 0, playerId);
  return { ...l, scouting: { ...l.scouting, list: rest } };
}
/** Puts the user's list in the order of the scouts. */
export function sortListed(l: League): League {
  const rank = new Map(listed(l).map((id) => [id, report(l, l.players[id]).rank]));
  const list = [...rank.keys()].sort((a, b) => rank.get(b)! - rank.get(a)!);
  return { ...l, scouting: { ...l.scouting, list } };
}
export const compareLimit = 4;
/** Which range lies wholly above all the others, or -1. Overlapping ranges say nothing yet. */
export const clearlyBest = (ranges: [number, number][]) =>
  ranges.findIndex(([low], i) => ranges.every(([, high], k) => k === i || low > high));

// Draft day
export function openDraft(l: League) {
  const inPlayoffs = new Set(l.series.flatMap((s) => s.clubs));
  const table = standings(l)
    .map((r) => r.clubId)
    .reverse();
  const out = table.filter((id) => !inPlayoffs.has(id)),
    rest = table.filter((id) => inPlayoffs.has(id));
  // Lottery for the first two places, weighted toward the worst records.
  const order: string[] = [];
  const hat = [...out];
  for (let i = 0; i < Math.min(2, out.length); i++) {
    const weights = hat.map((_, k) => 0.8 ** k);
    let n = roll(l) * weights.reduce((a, b) => a + b, 0);
    const at = weights.findIndex((w) => (n -= w) < 0);
    order.push(...hat.splice(Math.max(0, at), 1));
  }
  l.draft = { order: [...order, ...hat, ...rest], made: [] };
  settleConditions(l, "draft");
  const mine = turns(l)
    .filter((t) => t.clubId === l.user)
    .slice(0, 3);
  tell(
    l,
    "Scouting",
    "Draft day",
    mine.length
      ? `Your first picks: ${mine.map((t) => t.overall).join(", ")}.`
      : "You have no picks this year.",
  );
}
export type Turn = {
  overall: number;
  pickId: string;
  clubId: string;
  round: number;
  original: string;
};
export function turns(l: League): Turn[] {
  if (!l.draft) return [];
  const year = l.season + 1;
  let n = 0;
  return Array.from({ length: l.config.draftRounds }, (_, r) =>
    l.draft!.order.map((original) => {
      const k = l.picks.find(
        (x) => x.year === year && x.round === r + 1 && x.original === original,
      )!;
      return { overall: ++n, pickId: k.id, clubId: k.owner, round: r + 1, original };
    }),
  ).flat();
}
export const onClock = (l: League) => (l.draft ? turns(l)[l.draft.made.length] : undefined);
function take(l: League, turn: Turn, p: Player) {
  p.clubId = turn.clubId;
  p.status = "rights";
  p.drafted = { year: l.season + 1, round: turn.round, overall: turn.overall, clubId: turn.clubId };
  l.draft!.made.push({
    overall: turn.overall,
    pickId: turn.pickId,
    clubId: turn.clubId,
    playerId: p.id,
  });
  if (turn.round === 1 || turn.clubId === l.user)
    logMove(
      l,
      "Draft",
      `${turn.overall}. ${clubName(clubOf(l, turn.clubId))} select ${p.name}`,
      turn.clubId,
    );
}
function clubsChoice(l: League, turn: Turn) {
  const pool = prospects(l);
  const own = roster(l, turn.clubId);
  const thin = (p: Player) =>
    own.filter((q) => group(q.position) === group(p.position)).length <
    (group(p.position) === "G" ? 2 : 5)
      ? 1.5
      : 0;
  let best = pool[0],
    top = -1;
  for (const p of pool) {
    // Every club has its own board.
    const v =
      promise(p) * 0.62 +
      quality(p) * 0.38 +
      thin(p) +
      (noise(p.id + turn.clubId, 7) - 0.5) * 8 -
      (p.position === "G" ? 3 : 0);
    if (v > top) [best, top] = [p, v];
  }
  return best;
}
/** Whom the assistant takes for the user: the first one left on the shortlist, or else the scouts' choice */
function assistantsChoice(l: League) {
  const [first] = listed(l);
  return first
    ? l.players[first]
    : prospects(l).sort((a, b) => report(l, b).rank - report(l, a).rank)[0];
}
/** Other clubs pick until the user is on the clock or the draft is over. all also picks for the user. */
export function runDraft(l: League, all = false): League {
  const n = structuredClone(l);
  if (!n.draft) throw Error("The draft is not open.");
  for (let t = onClock(n); t && (all || t.clubId !== n.user); t = onClock(n))
    take(n, t, t.clubId === n.user ? assistantsChoice(n) : clubsChoice(n, t));
  return n;
}
export function draftPlayer(l: League, playerId: string): League {
  const t = onClock(l);
  if (!t || t.clubId !== l.user) throw Error("You are not on the clock.");
  if (l.players[playerId]?.status !== "pool") throw Error("That player is already taken.");
  const n = structuredClone(l);
  take(n, t, n.players[playerId]);
  tell(
    n,
    "Scouting",
    `${n.players[playerId].name} drafted`,
    `${pickLabel(
      n,
      n.picks.find((k) => k.id === t.pickId)!,
    )}, ${t.overall} overall. Sign them from the Transactions page.`,
    playerId,
  );
  return n;
}
