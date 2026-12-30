import { clubTradeReports } from "./clubHistory.mts";
import { termsText } from "./conditions.mts";
import { addDays, ageOf, overall } from "./core.mts";
import { pickLabel } from "./market.mts";
import { projections } from "./projections.mts";
import { standings } from "./records.mts";
import type { Deal, League, PastTrade, SeasonLine, TradedPlayer, TradeSums } from "./types.mts";

/**
 * The user's trades, to look back on. What was known on the day is copied once and never changed.
 * What came of it is counted from day to day, because a season line mixes the clubs of a player who
 * moves during a season.
 */

/** Days until a trade can be judged */
export const JUDGE_TRADE = 365;
/** Days in which the user can still write down why */
export const NOTE_DAYS = 30;
export const NOTE_LENGTH = 200;
/** The oldest go first when there are more. */
const KEPT = 200;

const none = (): TradeSums => ({ gp: 0, g: 0, a: 0, w: 0 });
const sums = (line: SeasonLine | undefined): TradeSums =>
  line ? { gp: line.gp, g: line.g, a: line.a, w: line.w } : none();
const books = ["stats", "playoffStats"] as const;
const seenNow = (l: League, id: string): TradedPlayer["seen"] => ({
  season: l.season,
  games: [sums(l.stats[id]), sums(l.playoffStats[id])],
});

/** Counts what traded players did since the last look. Runs after each day's games and before a trade. */
export function followTrades(l: League) {
  for (const t of l.pastTrades ?? [])
    t.players.forEach((side, i) => {
      for (const x of side) {
        if (!x.seen) continue;
        const club = t.clubs[1 - i];
        const now = seenNow(l, x.id)!;
        books.forEach((book, k) => {
          // A line belongs to the club of the last game in it.
          if (l[book][x.id]?.clubId !== club) return;
          const before = x.seen!.season === l.season ? x.seen!.games[k] : none();
          for (const key of ["gp", "g", "a", "w"] as const)
            x.since[k][key] += now.games[k][key] - before[key];
        });
        x.seen = now;
        if (l.players[x.id]?.clubId === club) continue;
        x.left = l.date;
        delete x.seen;
      }
    });
}

/** Keeps a trade by the user, with what was known then. Call it before anybody moves. */
export function recordTrade(l: League, d: Deal) {
  const mine = d.clubs.indexOf(l.user);
  if (mine < 0) return;
  followTrades(l);
  const project = projections(l),
    order = [mine, 1 - mine] as const;
  const table = standings(l),
    place = table.findIndex((r) => r.clubId === l.user);
  const trade: PastTrade = {
    id: "t" + ++l.serial,
    date: l.date,
    clubs: [d.clubs[mine], d.clubs[1 - mine]],
    ...(table[place]?.gp && { place: place + 1 }),
    players: order.map((i) =>
      d.players[i].map((id): TradedPlayer => {
        const p = l.players[id],
          { range, confidence } = project(p);
        return {
          id,
          name: p.name,
          position: p.position,
          age: ageOf(l, p),
          overall: overall(p),
          ...(p.contract && { salary: p.contract.salary, years: p.contract.years }),
          ...(d.retain?.[id] && { kept: d.retain[id] }),
          // Someone who is done growing has nothing left to estimate.
          ...(confidence && { range }),
          since: [none(), none()],
          seen: seenNow(l, id),
        };
      }),
    ) as PastTrade["players"],
    picks: order.map((i) =>
      d.picks[i].map((id) => {
        const k = l.picks.find((x) => x.id === id)!,
          terms = d.terms?.[id];
        const later =
          terms?.kind === "lottery" &&
          l.picks.find(
            (x) => x.year === k.year + 1 && x.round === k.round && x.original === k.original,
          );
        return {
          id,
          label: pickLabel(l, k),
          ...(terms && { terms: termsText(l, terms) }),
          ...(later && { instead: { id: later.id, label: pickLabel(l, later) } }),
        };
      }),
    ) as PastTrade["picks"],
  };
  l.pastTrades = [...(l.pastTrades ?? []), trade].slice(-KEPT);
}

/** After a draft and before its list is thrown away: who was taken with the traded picks */
export function settlePicks(l: League) {
  const made = new Map((l.draft?.made ?? []).map((m) => [m.pickId, m]));
  for (const t of l.pastTrades ?? [])
    t.picks.forEach((side, i) => {
      for (const k of side) {
        const m = !k.taken && made.get(k.id);
        if (!m) continue;
        // A protected pick that stayed with its club is replaced by the one a year later.
        if (k.instead && m.clubId === t.clubs[i]) {
          Object.assign(k, k.instead);
          delete k.instead;
          continue;
        }
        delete k.instead;
        k.taken = {
          id: m.playerId,
          name: l.players[m.playerId]?.name ?? "",
          overall: m.overall,
          clubId: m.clubId,
        };
      }
    });
}

export const canNote = (l: League, t: PastTrade) =>
  clubTradeReports(l).includes(t) && l.date <= addDays(t.date, NOTE_DAYS);
/** The user's reason for a trade. After a while it stays as it is. */
export function noteTrade(l: League, id: string, text: string): League {
  const t = clubTradeReports(l).find((x) => x.id === id);
  if (!t) throw Error("That trade is not on record.");
  if (!canNote(l, t)) throw Error(`A note can be written for ${NOTE_DAYS} days after a trade.`);
  const note = text.trim().slice(0, NOTE_LENGTH);
  const { note: _, ...rest } = t;
  const next = { ...rest, ...(note && { note }) };
  return { ...l, pastTrades: l.pastTrades!.map((x) => (x === t ? next : x)) };
}
/** The day from which a trade can be judged */
export const judgeDay = (t: PastTrade) => addDays(t.date, JUDGE_TRADE);

/** League games of a drafted player, whichever clubs they were for */
export function gamesOf(l: League, id: string): number | null {
  const p = l.players[id];
  if (!p) return null;
  return (
    (p.totals?.regular?.gp ?? 0) +
    p.career.reduce((n, s) => n + (s.playoffs ? 0 : s.gp), 0) +
    (l.stats[id]?.gp ?? 0)
  );
}
/** What one side of a trade did for its new club, all players together */
export const sideSums = (side: TradedPlayer[]) =>
  side.reduce(
    (n, x) => ({
      gp: n.gp + x.since[0].gp + x.since[1].gp,
      points: n.points + x.since[0].g + x.since[0].a + x.since[1].g + x.since[1].a,
    }),
    { gp: 0, points: 0 },
  );

const text = (v: unknown, most = 80) => typeof v === "string" && v.length > 0 && v.length <= most;
const count = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
const day = (v: unknown, today: string) =>
  typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && v <= today;
const total = (v: unknown) =>
  !!v && typeof v === "object" && ["gp", "g", "a", "w"].every((k) => count((v as never)[k]));
const pair = (v: unknown, ok: (x: unknown) => boolean) =>
  Array.isArray(v) && v.length === 2 && v.every((x) => ok(x));
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
/** For checkLeague: whether the trades on record are sound */
export const validPastTrades = (v: unknown, today: string): boolean =>
  Array.isArray(v) &&
  v.length <= KEPT &&
  v.every(
    (t) =>
      record(t) &&
      text(t.id) &&
      day(t.date, today) &&
      pair(t.clubs, (id) => text(id)) &&
      (t.place === undefined || (count(t.place) && Number(t.place) > 0)) &&
      (t.note === undefined || text(t.note, NOTE_LENGTH)) &&
      pair(
        t.players,
        (side) =>
          Array.isArray(side) &&
          side.every(
            (x) =>
              record(x) &&
              text(x.id) &&
              text(x.name) &&
              text(x.position) &&
              count(x.age) &&
              count(x.overall) &&
              (x.salary === undefined || (count(x.salary) && count(x.years))) &&
              (x.range === undefined || pair(x.range, count)) &&
              (x.left === undefined || day(x.left, today)) &&
              pair(x.since, total) &&
              (x.seen === undefined ||
                (record(x.seen) && count(x.seen.season) && pair(x.seen.games, total))),
          ),
      ) &&
      pair(
        t.picks,
        (side) =>
          Array.isArray(side) &&
          side.every(
            (k) =>
              record(k) &&
              text(k.id) &&
              text(k.label) &&
              (k.instead === undefined ||
                (record(k.instead) && text(k.instead.id) && text(k.instead.label))) &&
              (k.taken === undefined ||
                (record(k.taken) &&
                  text(k.taken.id) &&
                  typeof k.taken.name === "string" &&
                  text(k.taken.clubId) &&
                  count(k.taken.overall))),
          ),
      ),
  );
