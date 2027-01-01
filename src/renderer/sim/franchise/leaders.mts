import { addDays, ageOf, clamp, clubOf, daysBetween, overall, roster, tell } from "./core.mts";
import { service, trait } from "./form.mts";
import { natureOf, type Nature } from "./morale.mts";
import type { Club, League, Player } from "./types.mts";

/**
 * Captains and the leadership group: who can lead, who wears a letter, and what that does to the
 * room. Only morale feels it. Clubs keep the letters and how long each current leader has served.
 * A user who names nobody gets the choice of the staff. All sizes are our own
 * design.
 */
export const ALTERNATES = 2;
/** A team may explicitly leave the C vacant and dress a third A. */
export const alternateLimit = (captain: unknown) => (captain === null ? 3 : ALTERNATES);
/** Days until nobody holds a lost captaincy against the club any more */
export const FADES = 60;
/** Days the user has to name a new captain during a season, before the staff do */
const WAIT = 14;
/** What it costs to lose the C, and what a captain leaving costs everyone else */
export const costs = { lost: 15, left: 6 } as const;

type Fact = { label: string; by: number };
export type Leadership = {
  /** 0 to 100 */
  score: number;
  word: "Strong" | "Good" | "Modest";
  why: Fact[];
};
const byNature: Record<Nature, Fact> = {
  Competitive: { label: "Hates to lose", by: 15 },
  Loyal: { label: "Loyal to the club", by: 12 },
  Balanced: { label: "Level-headed", by: 10 },
  Ambitious: { label: "Thinks of own game first", by: 4 },
  "Easy-going": { label: "Takes things as they come", by: 4 },
  "Hot-headed": { label: "Loses temper", by: -6 },
};
/** How well a player leads, from what everyone can see. `team` is the player's club, best first. */
export function leadership(l: League, p: Player, team = ranked(l, p.clubId)): Leadership {
  const age = ageOf(l, p),
    years = service(p),
    at = team.indexOf(p);
  const why: Fact[] = [
    { label: `Aged ${age}`, by: clamp((age - 20) * 3, 0, 30) },
    { label: `${years} full season${years === 1 ? "" : "s"} here`, by: Math.min(years, 6) * 3 },
    byNature[natureOf(p)],
    ...(at < 0 || at >= 14
      ? []
      : [
          at < 4
            ? { label: "One of the best here", by: 20 }
            : { label: "Plays a big part", by: at < 9 ? 12 : 6 },
        ]),
    ...(trait(p.id, 96) > 0.7 ? [{ label: "Speaks up", by: 12 }] : []),
  ].filter((x) => x.by);
  const score = clamp(
    why.reduce((n, x) => n + x.by, 0),
    0,
    100,
  );
  return { score, word: score >= 65 ? "Strong" : score >= 45 ? "Good" : "Modest", why };
}
const ranked = (l: League, clubId: string | null) =>
  clubId ? roster(l, clubId).sort((a, b) => overall(b) - overall(a)) : [];

/** Goalies may not be captain under the rules of the league. */
export const canLead = (p: Player | undefined, clubId: string) =>
  !!p && p.clubId === clubId && p.status === "club" && p.position !== "G";

/** Keep the vacancy for the regular weekly replacement process, even if
 * the player returns before Monday. Placing him on waivers is not an exit. */
export function interruptLetter(l: League, p: Player) {
  if (!p.clubId) return;
  const leaders = clubOf(l, p.clubId).leaders;
  if (leaders && (leaders.captain === p.id || leaders.alternates.includes(p.id)))
    (leaders.tenure ??= {})[p.id] = null;
}
export type Letters = { captain: string | null; alternates: string[] };
/** Who wears a letter today. Someone who left or was sent down does not. */
export function leadersOf(l: League, club: Club): Letters {
  const on = (id: string) => club.leaders?.tenure?.[id] !== null && canLead(l.players[id], club.id);
  const { captain, alternates = [] } = club.leaders ?? {};
  return {
    captain: captain && on(captain) ? captain : null,
    alternates: [...new Set(alternates)].filter((id) => id !== captain && on(id)),
  };
}
export function letterOf(l: League, p: Player): "C" | "A" | null {
  if (!p.clubId || p.status !== "club") return null;
  const { leaders } = clubOf(l, p.clubId);
  if (leaders?.tenure?.[p.id] === null) return null;
  return leaders?.captain === p.id ? "C" : leaders?.alternates.includes(p.id) ? "A" : null;
}
/** Whom the staff would name, keeping the letters that are worn */
export function suggested(l: League, clubId: string, keep?: Letters, vacant = false): Letters {
  const team = ranked(l, clubId);
  const list = team
    .filter((p) => canLead(p, clubId))
    .map((p) => ({ id: p.id, score: leadership(l, p, team).score }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .map((x) => x.id);
  const captain = vacant
    ? null
    : (keep?.captain ??
      (keep?.alternates.length === 3 ? list.find((id) => keep.alternates.includes(id)) : list[0]) ??
      null);
  const alternates = (keep?.alternates ?? []).filter((id) => id !== captain);
  for (const id of list)
    if (alternates.length < alternateLimit(captain) && id !== captain && !alternates.includes(id))
      alternates.push(id);
  return { captain, alternates };
}

function validTenureDate(date: unknown): date is string {
  if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date)) return false;
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date;
}

function tenureSince(club: Club, id: string) {
  const leaders = club.leaders;
  const date = leaders?.tenure?.[id] ?? (leaders?.captain === id ? leaders?.since : undefined);
  return validTenureDate(date) ? date : undefined;
}

/** Only continuing members keep their service date when a letter changes. */
function currentTenure(l: League, club: Club, before = leadersOf(l, club)) {
  const ids = before.captain ? [before.captain, ...before.alternates] : before.alternates;
  return Object.fromEntries(ids.map((id) => [id, tenureSince(club, id) ?? l.date]));
}

function keepTenure(l: League, club: Club, before: Record<string, string>) {
  const { captain, alternates } = leadersOf(l, club);
  const ids = captain ? [captain, ...alternates] : alternates;
  if (ids.length)
    club.leaders!.tenure = Object.fromEntries(ids.map((id) => [id, before[id] ?? l.date]));
  else delete club.leaders!.tenure;
}

/** Familiarity in this room is neutral after one year and caps after two. */
function tenureAdjustment(l: League, club: Club, id: string) {
  const date = tenureSince(club, id);
  return date ? 2 * clamp(daysBetween(date, l.date) / 365 - 1, -1, 1) : 0;
}

/** What the leaders do for a room, from 0 to 1. The captain counts for as much as both alternates. */
export function roomOf(l: League, club: Club): number {
  const { captain, alternates } = leadersOf(l, club);
  if (!captain && !alternates.length) return 0;
  const team = ranked(l, club.id);
  // Below a modest leader nobody notices.
  const of = (id: string) =>
    clamp(
      (leadership(l, l.players[id], team).score + tenureAdjustment(l, club, id) - 35) / 50,
      0,
      1,
    ) /
    (2 * ALTERNATES);
  return (captain ? of(captain) * ALTERNATES : 0) + alternates.reduce((n, id) => n + of(id), 0);
}
/** What the leaders of a usual club do for it. Measured over three seasons, see LEAGUE_BEHAVIOUR.md. */
const USUAL = 0.55;
/**
 * How much better or worse than usual a club is led, so that leaders do not lift the whole league.
 * Nothing before the first letters, and an empty place is not held against a club that just lost its
 * captain: that already hurts.
 */
export function leadOf(l: League, club: Club): number {
  if (!club.leaders) return 0;
  const by = roomOf(l, club) - USUAL;
  return club.leaders.captain === undefined ? Math.max(0, by) : by;
}
/** How much of something that happened on a day still counts, from 1 to 0 */
export const still = (l: League, date: string | undefined) =>
  date ? clamp(1 - daysBetween(date, l.date) / FADES, 0, 1) : 0;

const own = (l: League) => {
  const n = structuredClone(l);
  const club = clubOf(n, n.user);
  return { n, club, leaders: (club.leaders ??= { alternates: [] }) };
};
/** Gives the user's club another captain, or none. Whoever had the C minds, unless it was given today. */
export function nameCaptain(l: League, id: string | null): League {
  const { n, club, leaders } = own(l);
  if (id && !canLead(n.players[id], n.user))
    throw Error("A captain has to be a skater on your roster.");
  const { captain: before } = leadersOf(n, club);
  if (before === id && leaders.captain === id) return l;
  if (id && leadersOf(n, club).alternates.filter((x) => x !== id).length > ALTERNATES)
    throw Error("Take an A away first or promote an alternate.");
  const tenure = currentTenure(n, club);
  if (before && leaders.since !== n.date) (leaders.lost ??= {})[before] = n.date;
  if (id) {
    delete leaders.lost?.[id];
    delete leaders.tenure?.[id];
  }
  leaders.captain = id;
  leaders.since = n.date;
  leaders.alternates = leadersOf(n, club).alternates.filter((x) => x !== id);
  keepTenure(n, club, tenure);
  return n;
}
export function toggleAlternate(l: League, id: string): League {
  const { n, club, leaders } = own(l);
  if (!canLead(n.players[id], n.user))
    throw Error("An alternate has to be a skater on your roster.");
  const { captain, alternates } = leadersOf(n, club);
  if (captain === id) throw Error("The captain cannot be an alternate as well.");
  if (!alternates.includes(id) && alternates.length >= alternateLimit(leaders.captain))
    throw Error(
      alternates.length === 3
        ? "You have three alternates. Take one A away first."
        : "You have two alternates. Take one A away first.",
    );
  const tenure = currentTenure(n, club);
  const inactive =
    leaders.captain && leaders.tenure?.[leaders.captain] === null ? leaders.captain : null;
  if (inactive === id) {
    delete leaders.captain;
    delete leaders.since;
  }
  delete leaders.tenure?.[id];
  leaders.alternates = alternates.includes(id)
    ? alternates.filter((x) => x !== id)
    : [...alternates, id];
  keepTenure(n, club, tenure);
  if (inactive && inactive !== id) (leaders.tenure ??= {})[inactive] = null;
  return n;
}
/** Gives out the letters nobody wears, as the staff would. */
export function nameSuggested(l: League): League {
  const { n, club, leaders } = own(l);
  const before = leadersOf(n, club).captain;
  const tenure = currentTenure(n, club);
  Object.assign(leaders, suggested(n, n.user, leadersOf(n, club)));
  delete leaders.tenure;
  if (leaders.captain !== before) {
    leaders.since = n.date;
    if (leaders.captain) delete leaders.lost?.[leaders.captain];
  }
  keepTenure(n, club, tenure);
  return n;
}

/** Every Monday from camp on: letters of players who left go to others. */
export function settleLeaders(l: League) {
  if (!["Training camp", "Regular season", "Playoffs"].includes(l.phase)) return;
  const season = l.phase === "Regular season";
  for (const club of l.clubs) {
    const mine = club.id === l.user,
      fresh = !club.leaders,
      leaders = (club.leaders ??= { alternates: [] });
    for (const [id, date] of Object.entries(leaders.lost ?? {}))
      if (addDays(date, FADES) <= l.date || l.players[id]?.clubId !== club.id)
        delete leaders.lost![id];
    if (leaders.lost && !Object.keys(leaders.lost).length) delete leaders.lost;
    if (leaders.left && addDays(leaders.left.date, FADES) <= l.date) delete leaders.left;

    const gone = leaders.captain,
      now = leadersOf(l, club);
    const tenure = currentTenure(l, club, now);
    if (gone && !now.captain) {
      const p = l.players[gone];
      delete leaders.captain;
      delete leaders.since;
      // Sent down is a demotion. Someone who left over the summer is no news by camp.
      if (p?.clubId === club.id) (leaders.lost ??= {})[gone] = l.date;
      else if (season) leaders.left = { id: gone, date: l.date };
      if (mine)
        tell(
          l,
          "Club",
          "You have no captain",
          `${p?.name ?? "Your captain"} is no longer on the roster. Name another in Lines & Systems under Captains. ${season ? "In two weeks" : "When the season starts"} your staff do it for you.`,
        );
    }
    const lostA = leaders.alternates.length - now.alternates.length;
    leaders.alternates = now.alternates;
    // The user may choose to have no captain, and may take their time.
    const waits =
      leaders.captain !== undefined ||
      (mine &&
        !fresh &&
        (!season || (!!leaders.left && addDays(leaders.left.date, WAIT) > l.date)));
    if (!waits || lostA) {
      // In a declared vacancy replace a departed A without promoting another A to captain.
      const pick = suggested(l, club.id, now, leaders.captain === null);
      // Only as many as were lost, for a user who wants fewer.
      leaders.alternates = waits
        ? pick.alternates.slice(0, now.alternates.length + lostA)
        : pick.alternates;
      if (!waits) {
        leaders.captain = pick.captain;
        leaders.since = l.date;
        if (pick.captain) delete leaders.lost?.[pick.captain];
        if (mine && pick.captain)
          tell(
            l,
            "Club",
            "Your staff named a captain",
            `${l.players[pick.captain].name} wears the C. You can choose someone else in Lines & Systems under Captains.`,
          );
      }
    }
    delete leaders.tenure;
    keepTenure(l, club, tenure);
  }
}

/** For checkLeague: whether the letters of a club are sound */
export function validLeaders(v: unknown, today: string): boolean {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const { captain, alternates, since, lost, left, tenure } = v as Record<string, unknown>;
  const day = (x: unknown) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && x <= today;
  const record = (x: unknown): x is Record<string, unknown> =>
    !!x && typeof x === "object" && !Array.isArray(x);
  return (
    (captain === undefined || captain === null || typeof captain === "string") &&
    Array.isArray(alternates) &&
    alternates.length <= alternateLimit(captain) &&
    alternates.every((x) => typeof x === "string" && x !== captain) &&
    new Set(alternates).size === alternates.length &&
    (since === undefined || day(since)) &&
    (tenure === undefined ||
      (record(tenure) &&
        Object.entries(tenure).every(
          ([id, date]) =>
            (id === captain || alternates.includes(id)) &&
            (date === null || (validTenureDate(date) && date <= today)),
        ))) &&
    (lost === undefined || (record(lost) && Object.values(lost).every(day))) &&
    (left === undefined || (record(left) && typeof left.id === "string" && day(left.date)))
  );
}
