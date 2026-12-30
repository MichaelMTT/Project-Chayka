import { addDays, clubOf, daysBetween, healthy, quality, roster } from "./core.mts";
import { seasonDates } from "./create.mts";
import { trait } from "./form.mts";
import { clauseStops } from "./clauses.mts";
import { recentlyTraded } from "./friends.mts";
import { tradeBlock } from "./market.mts";
import { moraleOf, moraleReasons, outOfIt } from "./morale.mts";
import { rated } from "./scale.mts";
import type { League, Player, Rumor } from "./types.mts";

/*
 * What an insider hears before everybody else, a few times a season in the whole league. A rumor is
 * true on the day it is told: the player is unhappy, or the club takes calls about somebody it does
 * not list. It is no promise. Morale can recover, and another club can be faster.
 *
 * The draw comes from the seed and the date and not from the career's own random numbers, so a week
 * without a rumor leaves everything as it was.
 */
export const rumorRules = {
  /** Days between two rumors anywhere in the league */
  gap: 21,
  /** Chance on a Monday that something leaks */
  usual: 0.13,
  nearDeadline: 0.5,
  beforeDraft: 0.3,
  /** Days a club keeps taking calls, and a rumor stays open */
  open: 42,
  /** Below this a player has lost faith. A trade request comes much lower, see morale.mts. */
  unhappy: 30,
  /** What a club still wants for a player it shops, against its usual price */
  price: 0.92,
  kept: 12,
} as const;

/** A club that takes calls about a player it does not list, as an insider told */
export const isShopped = (l: League, p: Player) =>
  !!l.rumors?.some(
    (r) => r.kind === "shopped" && !r.end && r.playerId === p.id && r.clubId === p.clubId,
  );
export const rumorOf = (l: League, p: Player) =>
  l.rumors?.find((r) => !r.end && r.playerId === p.id && r.clubId === p.clubId);

/** Why, in the words an insider would use after the player's name */
const words: [RegExp, string][] = [
  [/losing|losses/, "is tired of losing"],
  [/chance to win/, "wants a chance to win"],
  [/coaching/, "does not see eye to eye with the coaches"],
  [/promise/, "feels the club did not keep its word"],
  [/Misses|Questions|selling/, "did not like a trade the club made"],
  [/captain|room|leaders/, "does not like where the room is going"],
  [/underpaid|talks/, "is unhappy about the contract"],
  [/plays|ice time|starts|lineup|affiliate/, "wants a bigger role"],
];
function complaintOf(l: League, p: Player) {
  const worst = moraleReasons(l, p).sort((a, b) => a.by - b.by)[0];
  return worst && worst.by <= -8
    ? words.find(([label]) => label.test(worst.label))?.[1]
    : undefined;
}
/** Why a club would listen now, or nothing when it has no reason to */
function shopReason(l: League, clubId: string) {
  const since = addDays(l.date, -45);
  const fired = l.moves.some(
    (m) =>
      m.date >= since && m.kind === "Staff" && / released$/.test(m.text) && m.clubs[0] === clubId,
  );
  if (fired) return "The club changed its head coach";
  if (clubOf(l, clubId).plan === "Rebuilding") return "The club is rebuilding";
  return outOfIt(l, clubId) ? "The club wants to shake things up" : undefined;
}

/** Runs every Monday, after morale has moved. */
export function whisper(l: League) {
  for (const r of l.rumors ?? []) {
    if (r.end) continue;
    const p = l.players[r.playerId];
    if (p?.clubId && p.clubId !== r.clubId && p.status !== "free")
      r.end = { date: l.date, how: "traded", to: p.clubId };
    else if (p?.request && p.clubId === r.clubId) r.end = { date: l.date, how: "asked" };
    else if (!p || p.clubId !== r.clubId || daysBetween(r.date, l.date) > rumorRules.open)
      r.end = { date: l.date, how: "over" };
  }
  const { deadline } = seasonDates(l.season);
  const season = l.phase === "Regular season";
  if (!(season && l.date < deadline) && l.phase !== "Draft") return;
  // The first weeks say little about a club or a player's place in it.
  if (season && l.schedule.filter((g) => g.result).length < l.schedule.length / 6) return;
  const last = l.rumors?.at(-1);
  if (last && daysBetween(last.date, l.date) < rumorRules.gap) return;
  const chance = !season
    ? rumorRules.beforeDraft
    : daysBetween(l.date, deadline) <= 21
      ? rumorRules.nearDeadline
      : rumorRules.usual;
  const draw = (salt: number, id = "") => trait(`${l.config.seed}:${l.date}:${id}`, salt);
  if (draw(971) >= chance) return;

  const told = new Set((l.rumors ?? []).map((r) => r.playerId)),
    moved = recentlyTraded(l),
    listed = new Set(tradeBlock(l).map((x) => x.p.id));
  const first = (list: Player[]) =>
    list.sort((a, b) => draw(973, a.id) - draw(973, b.id) || (a.id < b.id ? -1 : 1));
  const fresh = (p: Player) =>
    !p.request && !told.has(p.id) && !moved.has(p.id) && !!p.contract && healthy(l, p);
  const shopped = (): Rumor | undefined => {
    for (const club of [...l.clubs].sort((a, b) => draw(975, a.id) - draw(975, b.id))) {
      if (club.id === l.user) continue;
      const why = shopReason(l, club.id);
      const [p] = why
        ? first(
            roster(l, club.id).filter(
              (p) =>
                fresh(p) &&
                quality(p) >= rated.leading &&
                !listed.has(p.id) &&
                !p.contract!.next &&
                !clauseStops(l, p, l.user),
            ),
          )
        : [];
      if (p) return { playerId: p.id, clubId: club.id, date: l.date, kind: "shopped", why: why! };
    }
  };
  const unhappy = (): Rumor | undefined => {
    const list = Object.values(l.players).filter(
      (p) =>
        p.status === "club" &&
        fresh(p) &&
        quality(p) >= rated.good &&
        moraleOf(p) < rumorRules.unhappy &&
        !listed.has(p.id),
    );
    for (const p of first(list)) {
      const why = complaintOf(l, p);
      if (why) return { playerId: p.id, clubId: p.clubId!, date: l.date, kind: "unhappy", why };
    }
  };
  const next = draw(977) < 0.5 ? (shopped() ?? unhappy()) : (unhappy() ?? shopped());
  if (next) l.rumors = [...(l.rumors ?? []), next].slice(-rumorRules.kept);
}
