import { group, clubName, clubOf, logMove, overall, tell } from "./core.mts";
import { qualityOf } from "../../engine/curve.mts";
import { points } from "./records.mts";
import { rated } from "./scale.mts";
import type { League, Player, RecordMark, Served } from "./types.mts";

/**
 * What a league remembers: franchise records, retired numbers, playoff meetings and old drafts.
 * Goals, assists and wins are counted from the results of the games, so a traded player's season is
 * split between the clubs. Little is saved: three names for each record.
 */
export const recordKeys = ["points", "g", "a", "w"] as const;
export type RecordKey = (typeof recordKeys)[number];
export const recordNames: Record<RecordKey, string> = {
  points: "Points",
  g: "Goals",
  a: "Assists",
  w: "Wins, goalies",
};
const KEPT = 3;
type Sums = { g: number; a: number; w: number };
const valueOf = (s: Sums, k: RecordKey) => (k === "points" ? s.g + s.a : s[k]);

/** Goals, assists and wins of every player for each club this regular season */
export function byClub(l: League): Map<string, Map<string, Sums>> {
  const out = new Map(l.clubs.map((c) => [c.id, new Map<string, Sums>()]));
  const at = (club: string, id: string) => {
    const book = out.get(club)!;
    if (!book.has(id)) book.set(id, { g: 0, a: 0, w: 0 });
    return book.get(id)!;
  };
  for (const game of l.schedule) {
    const r = game.result;
    if (!r || game.series) continue;
    for (const goal of r.goals) {
      at(goal.clubId, goal.player).g++;
      for (const id of goal.assists) at(goal.clubId, id).a++;
    }
    const home = r.score[0] > r.score[1];
    const winner = r.goalies?.[home ? 0 : 1];
    if (winner && r.score[0] !== r.score[1]) at(home ? game.home : game.away, winner).w++;
  }
  return out;
}
/** What a player did for each club. Careers from before this was kept start from the season lines. */
function servedOf(p: Player): Record<string, Served> {
  if (p.served) return p.served;
  const out: Record<string, Served> = {};
  for (const s of p.career) {
    if (s.playoffs) continue;
    const t = (out[s.clubId] ??= { n: 0, from: s.season, g: 0, a: 0, w: 0, no: p.number });
    t.n++;
    t.g += s.g;
    t.a += s.a;
    t.w += s.w;
  }
  return out;
}
/** Puts a mark on a list of the best, once for each player when `once` is set */
function place(list: RecordMark[], mark: RecordMark, once: boolean) {
  const next = [...(once ? list.filter((m) => m.id !== mark.id) : list), mark];
  return next.sort((a, b) => b.value - a.value || a.to - b.to).slice(0, KEPT);
}
/** Snapshot regular-season scoring from the league that played those games. */
export function seasonLeaders(l: League) {
  return Object.entries(l.stats)
    .filter(([id]) => l.players[id])
    .sort(([, a], [, b]) => points(b) - points(a) || b.g - a.g)
    .slice(0, 10)
    .map(([id, s]) => ({ id, name: l.players[id].name, clubId: s.clubId, g: s.g, a: s.a }));
}
/** When a season is over: its series and scorers go into the history, and the records are looked at again. */
export function fileSeason(l: League) {
  const season = l.history[0];
  season.series = l.series.map(({ round, clubs, wins }) => ({ round, clubs, wins }));
  season.leaders = seasonLeaders(l);
  const books = (l.legacy ??= { records: {}, numbers: [] }).records,
    done = byClub(l);
  for (const p of Object.values(l.players))
    if (p.status !== "retired" && (p.career.length || l.stats[p.id])) p.served = servedOf(p);
  // Everyone who played gets a season with the club, also without a point.
  for (const [id, s] of Object.entries(l.stats)) {
    const book = done.get(s.clubId);
    if (book && !book.has(id)) book.set(id, { g: 0, a: 0, w: 0 });
  }
  for (const [clubId, players] of done) {
    const book = (books[clubId] ??= { season: {}, career: {} });
    for (const [id, sums] of players) {
      const p = l.players[id];
      if (!p) continue;
      const t = ((p.served ??= {})[clubId] ??= {
        n: 0,
        from: l.season,
        g: 0,
        a: 0,
        w: 0,
        no: p.number,
      });
      t.n++;
      t.g += sums.g;
      t.a += sums.a;
      t.w += sums.w;
      if (p.clubId === clubId) t.no = p.number;
      for (const k of recordKeys) {
        const mark = { id, name: p.name, from: l.season, to: l.season };
        const one = valueOf(sums, k),
          all = valueOf(t, k);
        if (one) book.season[k] = place(book.season[k] ?? [], { ...mark, value: one }, false);
        if (all)
          book.career[k] = place(book.career[k] ?? [], { ...mark, from: t.from, value: all }, true);
      }
    }
  }
}

/** Seasons with one club, and the best overall, that make a number worth retiring. Our own rule. */
export const worthy = { seasons: 6, best: rated.star } as const;
const peak = (p: Player) => Math.max(overall(p), ...p.growth.map((g) => g.overall));
/** After the summer's retirements. Other clubs decide at once, and the user on the History page. */
export function honour(l: League) {
  const legacy = (l.legacy ??= { records: {}, numbers: [] });
  for (const p of Object.values(l.players)) {
    if (p.status !== "retired" || !p.served) continue;
    const [best] = Object.entries(p.served).sort(([, a], [, b]) => b.n - a.n);
    delete p.served;
    if (!best || best[1].n < worthy.seasons || qualityOf(peak(p)) < worthy.best) continue;
    const [clubId, t] = best,
      club = clubOf(l, clubId);
    if (!club || legacy.numbers.some((n) => n.clubId === clubId && n.number === t.no)) continue;
    const mine = clubId === l.user;
    legacy.numbers.push({
      clubId,
      number: t.no,
      id: p.id,
      name: p.name,
      from: t.from,
      to: l.season,
      ...(mine && { open: true }),
    });
    const years = `${t.n} seasons for ${clubName(club)}, ${group(p.position) === "G" ? `${t.w} wins` : `${t.g + t.a} points`}`;
    if (mine)
      tell(
        l,
        "Club",
        `Retire number ${t.no}?`,
        `${p.name} ends a career: ${years}. You decide on the History page.`,
      );
    else tell(l, "League", `${clubName(club)} retire number ${t.no}`, `${p.name}: ${years}.`);
    if (!mine) logMove(l, "Club", `Number ${t.no} retired for ${p.name}`, clubId);
  }
}
/** The user's answer about a number */
export function decideNumber(l: League, playerId: string, yes: boolean): League {
  const n = structuredClone(l),
    at = n.legacy?.numbers.find((x) => x.id === playerId && x.open && x.clubId === n.user);
  if (!at) throw Error("There is nothing to decide about that number.");
  if (yes) {
    delete at.open;
    logMove(n, "Club", `Number ${at.number} retired for ${at.name}`, n.user);
  } else n.legacy!.numbers = n.legacy!.numbers.filter((x) => x !== at);
  keepNumbers(n);
  return n;
}
/** Nobody wears a retired number. Whoever arrives with one gets the next free one. */
export function keepNumbers(l: League) {
  if (!l.legacy?.numbers.length) return;
  const gone = new Map<string, Set<number>>();
  for (const n of l.legacy.numbers)
    if (!n.open) gone.set(n.clubId, (gone.get(n.clubId) ?? new Set()).add(n.number));
  for (const p of Object.values(l.players)) {
    const closed = p.clubId && gone.get(p.clubId);
    if (!closed || !closed.has(p.number)) continue;
    const used = new Set(closed);
    for (const q of Object.values(l.players))
      if (q.clubId === p.clubId && q !== p) used.add(q.number);
    for (let i = 0; i < 98 && used.has(p.number); i++) p.number = 2 + (p.number % 97);
  }
}

export type Rivalry = {
  clubs: [string, string];
  met: number;
  /** Series won by each of the two */
  won: [number, number];
  last: number;
};
/** Clubs that met in the playoffs more than once, the most meetings first */
export function rivalries(l: League): Rivalry[] {
  const out = new Map<string, Rivalry>();
  const add = (year: number, [a, b]: [string, string], wins: [number, number]) => {
    const flip = a > b,
      clubs: [string, string] = flip ? [b, a] : [a, b],
      key = clubs.join(),
      r = out.get(key) ?? { clubs, met: 0, won: [0, 0], last: year };
    r.met++;
    r.won[(wins[0] > wins[1] ? 0 : 1) ^ Number(flip)]++;
    r.last = Math.max(r.last, year);
    out.set(key, r);
  };
  for (const h of l.history) for (const s of h.series ?? []) add(h.year, s.clubs, s.wins);
  return [...out.values()]
    .filter((r) => r.met > 1)
    .sort((a, b) => b.met - a.met || b.last - a.last);
}

/** Seasons after which a draft can be judged */
export const JUDGE_AFTER = 5;
export type Redrafted = {
  p: Player;
  best: number | null;
  current: number | null;
  label: string;
  gp: number;
  points: number;
  w: number;
};
/** Drafts old enough to be looked at again, the newest first */
export const oldDrafts = (l: League) =>
  [...new Set(Object.values(l.players).flatMap((p) => (p.drafted ? [p.drafted.year] : [])))]
    .filter((y) => y <= l.season - JUDGE_AFTER)
    .sort((a, b) => b - a);
/** Everyone from a draft who played in the league, in the order they would be picked today */
export function redraft(
  l: League,
  year: number,
  project?: (league: League, player: Player) => { label: string; midpoint?: number | null } | null,
): Redrafted[] {
  return Object.values(l.players)
    .filter((p) => p.drafted?.year === year)
    .map((p) => {
      const lines = [
          ...p.career.filter((s) => !s.playoffs),
          ...(l.stats[p.id] ? [l.stats[p.id]] : []),
        ],
        kept = p.totals?.regular,
        all = kept ? [...lines, kept] : lines,
        sum = (k: "gp" | "g" | "a" | "w") => all.reduce((n, s) => n + s[k], 0);
      const retired = p.status === "retired";
      const own = p.status === "club" && p.clubId === l.user && !!p.contract;
      const report = retired || own ? null : project?.(l, p);
      const current = own ? overall(p) : (report?.midpoint ?? null);
      return {
        p,
        best: retired || own ? peak(p) : null,
        current,
        label: retired ? "Retired" : (report?.label ?? String(current ?? "?")),
        gp: sum("gp"),
        points: sum("g") + sum("a"),
        w: sum("w"),
      };
    })
    .filter((r) => r.gp)
    .sort(
      (a, b) =>
        (b.best ?? b.current ?? -1) - (a.best ?? a.current ?? -1) ||
        b.gp - a.gp ||
        a.p.drafted!.overall - b.p.drafted!.overall,
    );
}
