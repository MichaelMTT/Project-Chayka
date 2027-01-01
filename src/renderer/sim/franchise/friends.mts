import { addDays, ageOf, clubOf, quality, roster, tell } from "./core.mts";
import { service, titles } from "./form.mts";
import { FADES, leadersOf } from "./leaders.mts";
import { activeMentor } from "./mentors.mts";
import { outOfIt } from "./morale.mts";
import { rated } from "./scale.mts";
import type { Club, Deal, Feeling, League, Player } from "./types.mts";

/**
 * Close teammates, and how a room takes a trade. Friendship follows from facts the user can see and
 * is not saved. A club remembers who minded a trade, because the friend is gone afterwards. Everyone
 * minds a trade once, for the strongest reason. All sizes are our own design.
 */
export type Friend = { id: string; score: number; why: string[] };
/** How many teammates someone counts as close, and from which score on */
const CLOSEST = 3,
  CLOSE = 30;
/** Games together, lately, that make linemates */
const LINEMATES = 10;

/** Recent games two players spent on the same line or pair, by both ids */
function shared(club: Club) {
  const games = new Map<string, number>();
  for (const [unit, n] of Object.entries(club.together)) {
    const ids = unit.split("+");
    for (const a of ids)
      for (const b of ids)
        if (a !== b) games.set(a + "+" + b, Math.max(n, games.get(a + "+" + b) ?? 0));
  }
  return games;
}
/** Everyone's closest teammates on the roster of a club, the closest first */
export function friendsOf(l: League, clubId: string): Map<string, Friend[]> {
  const club = clubOf(l, clubId),
    team = roster(l, clubId),
    games = shared(club),
    from = new Map<string, number>();
  for (const p of team) from.set(p.nation, (from.get(p.nation) ?? 0) + 1);
  const facts = new Map(team.map((p) => [p.id, { years: service(p), age: ageOf(l, p) }]));
  const between = (a: Player, b: Player): Friend => {
    const x = facts.get(a.id)!,
      y = facts.get(b.id)!,
      years = Math.min(x.years, y.years),
      n = games.get(a.id + "+" + b.id) ?? 0,
      home = a.nation === b.nation,
      // Compatriots far from home stick together more when there are few of them.
      few = home && from.get(a.nation)! <= 4,
      peers = Math.abs(x.age - y.age) <= 2;
    return {
      id: b.id,
      score: Math.min(years, 4) * 8 + Math.min(n, 25) + (few ? 14 : home ? 4 : 0) + (peers ? 6 : 0),
      why: [
        ...(years ? [`${years} season${years > 1 ? "s" : ""} together`] : []),
        ...(n >= LINEMATES ? ["linemates"] : []),
        ...(few ? ["same home country"] : []),
        ...(peers ? ["about the same age"] : []),
      ],
    };
  };
  return new Map(
    team.map((p) => {
      const mentor = activeMentor(l, p);
      const close = team
        .filter((q) => q !== p)
        .map((q) => between(p, q))
        .filter((f) => f.id !== mentor?.id && f.score >= CLOSE)
        .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
      if (mentor) {
        const friend = between(p, mentor);
        friend.score = Math.max(CLOSE, friend.score);
        friend.why.push("mentor");
        close.unshift(friend);
      }
      return [p.id, close.slice(0, CLOSEST)];
    }),
  );
}

/** What each way to take a trade costs. A captain leaving costs the others 6, see leaders.mts. */
export const minds = { friend: 8, selling: 6, buying: -6, leaders: 6 } as const;
/** Regulars of this age without a championship want to win now. Younger players have time. */
const VETERAN = 30;
const wantsToWin = (l: League, p: Player) =>
  ageOf(l, p) >= VETERAN && quality(p) >= rated.regular && !titles(l, p);
/** How much better the best player leaving has to be than the best arriving to call it selling, or buying */
const WORSE = 3;

/** Who at a club would mind a trade and why, and the same in words. Looked at before anyone moves. */
export function roomAfter(
  l: League,
  clubId: string,
  sent: string[],
  got: string[],
  preview?: (p: Player) => number | null,
) {
  const by: Record<string, Feeling> = {};
  const leaving = sent
    .map((id) => l.players[id])
    .filter((p) => p?.clubId === clubId && p.status === "club")
    .sort((a, b) => quality(b) - quality(a));
  const lines: string[] = [];
  const grade = (p: Player) => (preview && p.clubId !== clubId ? preview(p) : quality(p));
  const arriving = got
    .map((id) => l.players[id])
    .filter((p) => p?.status === "club")
    .sort((a, b) => (grade(b) ?? 0) - (grade(a) ?? 0));
  const covered = arriving.every((p) => grade(p) !== null);
  if (!leaving.length && !arriving.length) return { by, lines };
  const [best] = leaving,
    [star] = arriving,
    than = (a: Player | undefined, b: Player | undefined) =>
      covered && !!a && grade(a)! >= rated.good && (b ? grade(b)! : 0) < grade(a)! - WORSE,
    selling = than(best, star),
    // Veterans of a club that has been out of it for years complain about that already.
    news = selling && !outOfIt(l, clubId),
    buying = than(star, best);
  const { captain, alternates } = leadersOf(l, clubOf(l, clubId)),
    letters = [...(captain ? [captain] : []), ...alternates],
    lead = leaving.find((p) => letters.includes(p.id)) ?? (selling ? best : undefined);
  const friends = friendsOf(l, clubId);
  for (const p of roster(l, clubId)) {
    if (sent.includes(p.id)) continue;
    const close = friends.get(p.id)!.find((f) => leaving.some((q) => q.id === f.id));
    if (close) by[p.id] = { why: "friend", id: close.id };
    else if (news && wantsToWin(l, p)) by[p.id] = { why: "selling", id: best.id };
    else if (lead && letters.includes(p.id)) by[p.id] = { why: "leaders", id: lead.id };
    else if (buying && wantsToWin(l, p)) by[p.id] = { why: "buying", id: star.id };
  }
  const names = (why: Feeling["why"], id?: string) => {
    const all = Object.keys(by)
      .filter((k) => by[k].why === why && (!id || by[k].id === id))
      .map((k) => l.players[k].name);
    return all.length > 3
      ? `${all.slice(0, 2).join(", ")} and ${all.length - 2} others`
      : all.join(", ").replace(/, ([^,]*)$/, " and $1");
  };
  if (captain && sent.includes(captain) && l.phase === "Regular season")
    lines.push(`${l.players[captain].name} is your captain. Everyone will mind.`);
  for (const p of leaving) {
    const who = names("friend", p.id);
    if (who) lines.push(`Close to ${p.name}: ${who}.`);
  }
  if (names("selling")) lines.push(`Veterans who will think you are selling: ${names("selling")}.`);
  if (names("leaders")) lines.push(`Leaders who will question it: ${names("leaders")}.`);
  if (lines.length) lines.push("Their morale suffers for about two months.");
  if (names("buying")) lines.push(`Veterans who want to win will like it: ${names("buying")}.`);
  return { by, lines };
}

/** Called by a trade before anyone moves. Both clubs remember who minds. */
export function feelTrade(l: League, d: Deal) {
  const rooms = d.clubs.map((id, i) => roomAfter(l, id, d.players[i], d.players[1 - i]));
  d.clubs.forEach((id, i) => {
    const club = clubOf(l, id),
      { by, lines } = rooms[i];
    // Whoever leaves takes no old grudges along, and brings none back.
    for (const t of club.trades ?? []) for (const gone of d.players[i]) delete t.by[gone];
    if (d.players[i].length || Object.keys(by).length)
      (club.trades ??= []).push({ date: l.date, sent: [...d.players[i]], by });
    if (id === l.user && lines.length)
      tell(l, "Club", "How the team takes the trade", lines.join(" "));
  });
}

/** Keep recent acquisitions out of automated deals, even when nobody minded the trade. */
export function recentlyTraded(l: League) {
  const ids = new Set<string>();
  for (const c of l.clubs)
    for (const t of c.trades ?? [])
      if (addDays(t.date, FADES) > l.date) for (const id of t.sent) ids.add(id);
  return ids;
}

/** Every Monday: what is long ago is forgotten. */
export function settleTrades(l: League) {
  for (const c of l.clubs) {
    if (!c.trades) continue;
    c.trades = c.trades.filter((t) => addDays(t.date, FADES) > l.date);
    if (!c.trades.length) delete c.trades;
  }
}

/** For checkLeague: whether what a club remembers about its trades is sound */
export function validTrades(v: unknown, today: string): boolean {
  const record = (x: unknown): x is Record<string, unknown> =>
    !!x && typeof x === "object" && !Array.isArray(x);
  return (
    Array.isArray(v) &&
    v.every(
      (t) =>
        record(t) &&
        typeof t.date === "string" &&
        /^\d{4}-\d\d-\d\d$/.test(t.date) &&
        t.date <= today &&
        Array.isArray(t.sent) &&
        t.sent.every((x) => typeof x === "string") &&
        record(t.by) &&
        Object.values(t.by).every(
          (f) => record(f) && typeof f.id === "string" && Object.hasOwn(minds, String(f.why)),
        ),
    )
  );
}
