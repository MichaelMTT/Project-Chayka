import { clubOf, group, quality } from "./core.mts";
import { outcome } from "./eras.mts";
import { conferenceOf, tabulate, type Row } from "./records.mts";
import type { Game, League, Player, SeasonLine } from "./types.mts";

/** What a player did in the games of a stretch, and how it compares with equals (0 is as expected) */
export type Stretch = {
  id: string;
  gp: number;
  g: number;
  a: number;
  sa: number;
  ga: number;
  against: number;
};
export type Recap = {
  from: string;
  to: string;
  /** The user's games, oldest first */
  games: Game[];
  /** Regular season games as a line of the standings, and playoff games as wins and losses */
  regular?: Row;
  playoffs?: [w: number, l: number];
  goals: [us: number, them: number];
  /** Place in the conference before and after. Only when regular season games were played. */
  place?: [before: number, after: number];
  best: Stretch[];
  worst: Stretch[];
  /** Still out, and hurt since the start */
  hurt: { id: string; description: string; until: string }[];
  healthy: string[];
  /** Hurt and back again in between */
  recovered: string[];
  moves: League["moves"];
  /** The club that won the championship in between */
  champion?: string;
};

type Line = Omit<Stretch, "against"> & { p: Player };
const fields = ["gp", "g", "a", "sa", "ga"] as const;
/** What every player added to the season and the playoffs since the first career */
function added(before: League, after: League): Line[] {
  const same = before.season === after.season,
    out = new Map<string, Line>();
  for (const book of ["stats", "playoffStats"] as const)
    for (const [id, s] of Object.entries(after[book])) {
      const p = after.players[id],
        // The playoffs of last year stay in the book until camp clears it.
        was: SeasonLine | undefined = same ? before[book][id] : undefined;
      if (!p) continue;
      const line = out.get(id) ?? { id, p, gp: 0, g: 0, a: 0, sa: 0, ga: 0 };
      for (const k of fields) line[k] += s[k] - (was?.[k] ?? 0);
      out.set(id, line);
    }
  return [...out.values()].filter((x) => x.gp > 0);
}
const enough = 12;
/**
 * How far each player was above or below what players of the same position and rating did in the
 * same days: points for skaters, save percentage for goalies, in standard deviations.
 */
function compare(lines: Line[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const kind of ["C", "W", "D", "G"]) {
    const list = lines
      .filter((x) => group(x.p.position) === kind && (kind !== "G" || x.sa > 0))
      .map((x) => ({
        id: x.id,
        gp: x.gp,
        x: quality(x.p),
        y: kind === "G" ? (x.sa - x.ga) / x.sa : (x.g + x.a) / x.gp,
      }));
    if (list.length < enough) continue;
    // Whoever played more says more about what is usual.
    const all = list.reduce((n, q) => n + q.gp, 0);
    const mean = (f: (q: (typeof list)[number]) => number) =>
      list.reduce((n, q) => n + f(q) * q.gp, 0) / all;
    const mx = mean((q) => q.x),
      my = mean((q) => q.y);
    const slope =
      mean((q) => (q.x - mx) * (q.y - my)) /
      Math.max(
        1e-6,
        mean((q) => (q.x - mx) ** 2),
      );
    const off = (q: (typeof list)[number]) => q.y - my - slope * (q.x - mx);
    const sd = Math.sqrt(mean((q) => off(q) ** 2)) || 1;
    for (const q of list) out.set(q.id, off(q) / sd);
  }
  return out;
}
/** The newest entries of a list that grows at the front and is cut at the end */
function fresh<T>(before: T[], after: T[]): T[] {
  const text = (x: T | undefined) => JSON.stringify(x),
    old = before.slice(0, 4).map(text);
  if (!old.length) return after;
  const at = after.findIndex((_, i) => old.every((x, k) => x === text(after[i + k])));
  return at < 0 ? after : after.slice(0, at);
}
const placeOf = (l: League) =>
  conferenceOf(l, clubOf(l, l.user).conference).findIndex((r) => r.clubId === l.user) + 1;

/** What happened to the user's club between two moments of a career. Nothing of it is stored. */
export function recapOf(before: League, after: League): Recap {
  const { user } = after;
  const had = new Set(before.schedule.filter((g) => g.result).map((g) => g.id));
  const games = after.schedule
    .filter((g) => g.result && !had.has(g.id) && [g.home, g.away].includes(user))
    .sort((a, b) => a.date.localeCompare(b.date));
  const score = (g: Game): [number, number] =>
    g.home === user ? g.result!.score : [g.result!.score[1], g.result!.score[0]];
  const regular = games.filter((g) => !g.series),
    playoffs = games.filter((g) => g.series);
  const won = playoffs.filter((g) => score(g)[0] > score(g)[1]).length;

  let best: Stretch[] = [],
    worst: Stretch[] = [];
  if (games.length > 1) {
    const lines = added(before, after),
      marks = compare(lines);
    // Someone who came by trade has games for the old club in the same line, and is left out.
    const ranked = lines
      .filter(
        (x) =>
          x.p.clubId === user &&
          before.players[x.id]?.clubId === user &&
          x.gp >= games.length / 2 &&
          marks.has(x.id),
      )
      .map(({ p: _, ...x }) => ({ ...x, against: marks.get(x.id)! }))
      .sort((a, b) => b.against - a.against || a.id.localeCompare(b.id));
    best = ranked.filter((x) => x.against > 0).slice(0, 3);
    worst = ranked
      .filter((x) => x.against < 0)
      .slice(-3)
      .reverse();
  }
  // Whoever is with the other team is in the recap of that league.
  const own = Object.values(after.players).filter(
    (p) => p.clubId === user && p.status !== "minors",
  );
  const out = (l: League, id: string) => l.players[id]?.injury;
  const told = new Set(
    after.news
      .filter((n) => n.id > before.serial && n.kind === "Injury" && / is hurt$/.test(n.title))
      .map((n) => n.playerId),
  );
  return {
    from: before.date,
    to: after.date,
    games,
    ...(regular.length && {
      regular: tabulate(
        after,
        regular.map((g) => ({ home: g.home, away: g.away, ...g.result! })),
      ).find((r) => r.clubId === user)!,
      ...(before.season === after.season && {
        place: [placeOf(before), placeOf(after)] as [number, number],
      }),
    }),
    ...(playoffs.length && { playoffs: [won, playoffs.length - won] as [number, number] }),
    goals: games.reduce<[number, number]>(
      ([us, them], g) => {
        // A shootout win is a goal in the score, but nobody scored it.
        const [a, b] = score(g),
          so = Number(g.result!.finish === "SO");
        return [us + a - so * Number(a > b), them + b - so * Number(b > a)];
      },
      [0, 0],
    ),
    best,
    worst,
    hurt: own
      .filter((p) => p.injury && JSON.stringify(p.injury) !== JSON.stringify(out(before, p.id)))
      .map((p) => ({ id: p.id, ...p.injury! })),
    healthy: own.filter((p) => !p.injury && out(before, p.id)).map((p) => p.id),
    recovered: own
      .filter((p) => !p.injury && !out(before, p.id) && told.has(p.id))
      .map((p) => p.id),
    moves: fresh(before.moves, after.moves).filter((m) => m.clubs.includes(user)),
    ...(after.history[0] &&
      after.history[0].year !== before.history[0]?.year && {
        champion: after.history[0].champion,
      }),
  };
}
/** Goals by period for one game, home first. The shootout is what the score has beyond the goals. */
export function periodsOf(g: Game): { names: string[]; goals: [number[], number[]] } | null {
  return finalPeriods(g.result!, !!g.series);
}
export function finalPeriods(
  r: Pick<NonNullable<Game["result"]>, "byPeriod" | "finish" | "score">,
  playoff: boolean,
) {
  if (!r.byPeriod?.[0]?.length) return null;
  const so = r.finish === "SO",
    n = so ? 4 : Math.max(3, r.byPeriod[0].length, r.byPeriod[1].length);
  const names = Array.from({ length: n }, (_, i) =>
    i < 3 ? String(i + 1) : playoff && i > 3 ? `${i - 2}OT` : "OT",
  );
  const goals = [0, 1].map((i) => Array.from({ length: n }, (_, k) => r.byPeriod[i][k] ?? 0)) as [
    number[],
    number[],
  ];
  if (so) {
    names.push("SO");
    [0, 1].forEach((i) => goals[i].push(r.score[i] - goals[i].reduce((total, x) => total + x, 0)));
  }
  return { names, goals };
}
