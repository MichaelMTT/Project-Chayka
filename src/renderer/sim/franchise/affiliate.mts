import type { MatchReport, MatchSetup, Position } from "../engine/contract.mts";
import { affiliateIdentity } from "./affiliateClubs.mts";
import { learnTogether, serveSuspensions } from "./condition.mts";
import { available, clubOf, group, logMove, tell } from "./core.mts";
import { makePlayer, makeSchedule } from "./create.mts";
import { gameRecovery } from "./injuries.mts";
import { setupFor } from "./lines.mts";
import { backText } from "./medical.mts";
import { markRole } from "./morale.mts";
import { fileGame, standings } from "./records.mts";
import type { Bench, Club, Game, League, Player } from "./types.mts";

/*
 * The AHL. Each club's affiliate plays the other affiliates under its club's id, on the same engine
 * and by the same rules as the NHL.
 *
 * Nothing here copies a rule of the NHL. `viewOf` shows the affiliates as a career of their own, with
 * the players of the minors as the rosters, so lines, ice time, goalies, schedules, playoffs and pages
 * work on it as they are. A view is never saved: `throughAffiliate` and `fileAffiliate` put what
 * changed back into the career.
 */
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** 72 games beside 82 or 84, scaled down for shorter seasons. */
export const affiliateGames = (l: League) =>
  Math.min(72, Math.max(4, Math.round((l.config.games * (72 / 82)) / 2) * 2));
export const noAffiliate = (): League["affiliate"] => ({
  benches: {},
  schedule: [],
  stats: {},
  playoffStats: {},
  series: [],
  past: [],
});
/** Draws from its own seed, so the rest of the career goes on as it would without it. */
export function scheduleAffiliates(l: League) {
  const box = { rng: hash(l.config.seed + "affiliate" + l.season) };
  const mine = l.affiliate.benches[l.user];
  l.affiliate = {
    ...noAffiliate(),
    benches: mine ? { [l.user]: mine } : {},
    past: l.affiliate.past,
    schedule: makeSchedule(
      box,
      l.clubs.map((c) => c.id),
      affiliateGames(l),
      l.season,
    ).map((g) => ({
      ...g,
      id: "a-" + g.id,
    })),
  };
}
/** Games and series of the AHL carry this mark, also in the list of recordings. */
export const isAffiliateGame = (id: string) => id.startsWith("a-");

const spots: Position[] = [
  ...(["C", "LW", "RW"] as const),
  ...(["C", "LW", "RW"] as const),
  ...(["C", "LW", "RW"] as const),
  ...(["C", "LW", "RW"] as const),
  ...(["LD", "RD"] as const),
  ...(["LD", "RD"] as const),
  ...(["LD", "RD"] as const),
  "G",
  "G",
];
const camps = new Map<string, Player[]>();
/**
 * Players on tryouts, who fill an affiliate that cannot dress a team. They belong to nobody, are the
 * same all season, and leave no statistics behind.
 */
export function tryouts(l: League, clubId: string): Player[] {
  const key = `${l.config.seed} ${clubId} ${l.season}`;
  let list = camps.get(key);
  if (!list) {
    const box = { rng: hash(l.config.seed + clubId + l.season), serial: 0 };
    list = spots.map((position, i) => ({
      ...makePlayer(box, position, 58 + (i % 3), 24, l.season + "-09-20"),
      id: `x-${clubId}-${i + 1}`,
      clubId,
      status: "club" as const,
    }));
    if (camps.size > 200) camps.clear();
    camps.set(key, list);
  }
  return list.map((p) => ({ ...p }));
}
export const isTryout = (id: string) => id.startsWith("x-");
const need = { G: 2, D: 6, F: 12 } as const;
const kind = (p: Pick<Player, "position">) => {
  const g = group(p.position);
  return g === "G" || g === "D" ? g : "F";
};

/** The settings of a bench. Lines, tactics and the rest of a club belong here as well. */
const settings = [
  "lines",
  "lineLocks",
  "tactics",
  "matching",
  "instructions",
  "iceTime",
  "recentIce",
  "workload",
  "start",
  "together",
] as const satisfies readonly (keyof Club & keyof Bench)[];
/** The tactics are those of the parent club until the user changes them. */
const usual = (club: Club): Partial<Club> => ({
  lines: null,
  tactics: club.tactics,
  matching: [],
  instructions: {},
  together: {},
});
function keepBench(l: League, id: string, from: Club) {
  const old = l.affiliate.benches[id],
    start = usual(clubOf(l, id)),
    bench: Bench = {};
  for (const k of settings) {
    const same = JSON.stringify(from[k]) === JSON.stringify(start[k]);
    if (from[k] !== undefined && (!same || (k === "tactics" && old?.tactics)))
      Object.assign(bench, { [k]: from[k] });
  }
  l.affiliate.benches[id] = bench;
}
const mains = new WeakMap<League, League>();
/** The career behind a view, or the career itself */
export const mainOf = (l: League) => mains.get(l) ?? l;

/**
 * The AHL as a career: the same players, clubs, dates and staff, with the minors as the rosters. The
 * schedule, series and statistics are those of the career itself, so filing a game in the view files
 * it. The players and clubs are copies.
 */
export function viewOf(l: League): League {
  const farm = l.affiliate,
    players: League["players"] = {},
    ready = new Map(
      l.clubs.map((c) => [
        c.id,
        { G: 0, D: 0, F: 0, remaining: { C: 4, LW: 4, RW: 4, LD: 3, RD: 3, G: 2 } },
      ]),
    );
  const count = (clubId: string, p: Player) => {
    const club = ready.get(clubId)!;
    club[kind(p)]++;
    club.remaining[p.position]--;
  };
  for (const [id, p] of Object.entries(l.players)) {
    if (p.ahlDeal) {
      const { clubId } = p.ahlDeal;
      players[id] = { ...p, status: "club", clubId, career: p.minors ?? [] };
      if (available(l, p)) count(clubId, p);
      continue;
    }
    if (p.status !== "club" && p.status !== "minors") {
      players[id] = p;
      continue;
    }
    // What was promised to a player is about the NHL.
    const { promise: _, ...rest } = p;
    players[id] = {
      ...rest,
      status: p.status === "minors" ? "club" : "minors",
      career: p.minors ?? [],
    };
    if (p.status === "minors" && available(l, p)) count(p.clubId!, p);
  }
  for (const c of l.clubs) {
    const short = ready.get(c.id)!;
    if (short.G >= need.G && short.D >= need.D && short.F >= need.F) continue;
    const camp = tryouts(l, c.id);
    // Each successive candidate at a position fills one less remaining slot.
    // Stable sorting breaks ties in the original camp order.
    const ranked = camp
      .map((p) => ({ p, vacancy: short.remaining[p.position]-- }))
      .sort((a, b) => b.vacancy - a.vacancy);
    const selected = new Set<string>();
    for (const { p } of ranked) {
      const k = kind(p);
      if (short[k] >= need[k]) continue;
      short[k]++;
      selected.add(p.id);
    }
    for (const p of camp) if (selected.has(p.id)) players[p.id] = p;
  }
  // Somebody on a tryout can be in an earlier result without being needed today.
  for (const g of farm.schedule)
    for (const id of g.result
      ? [...g.result.stars, ...g.result.goals.flatMap((x) => [x.player, ...x.assists])]
      : [])
      if (isTryout(id) && !players[id]) {
        const p = tryouts(l, id.slice(2, id.lastIndexOf("-"))).find((x) => x.id === id);
        if (p) players[id] = { ...p, status: "free", clubId: null };
      }
  const over = farm.past[0]?.year === l.season;
  const v: League = {
    ...l,
    level: "AHL",
    config: {
      ...l.config,
      name: "AHL",
      // A migrated career finishes the shorter schedule it already has.
      games:
        farm.schedule.filter((g) => !g.series && (g.home === l.user || g.away === l.user)).length ||
        affiliateGames(l),
      bestOf: Math.min(5, l.config.bestOf) as 3 | 5,
    },
    phase:
      farm.series.length && !over
        ? "Playoffs"
        : l.phase === "Playoffs" && !over
          ? "Regular season"
          : l.phase,
    players,
    clubs: l.clubs.map((c) => ({
      id: c.id,
      division: c.division,
      conference: c.conference,
      plan: c.plan,
      ...affiliateIdentity(l, c),
      ...(usual(c) as Pick<Club, "lines" | "tactics" | "matching" | "instructions" | "together">),
      ...farm.benches[c.id],
    })),
    schedule: farm.schedule,
    stats: farm.stats,
    playoffStats: farm.playoffStats,
    series: farm.series,
    history: farm.past,
  };
  mains.set(v, l);
  return v;
}
const views = new WeakMap<League, League>();
/** For pages, which never change the career they show. Rules use `viewOf`. */
export function affiliateView(l: League): League {
  if (l.level) return l;
  let v = views.get(l);
  if (!v) views.set(l, (v = viewOf(l)));
  return v;
}
/** Runs a rule about lines, tactics or ice time for the user's affiliate. */
export function throughAffiliate(l: League, edit: (l: League) => League): League {
  const after = edit(viewOf(l));
  const n = { ...l, affiliate: { ...l.affiliate, benches: { ...l.affiliate.benches } } };
  keepBench(n, n.user, structuredClone(clubOf(after, n.user)));
  return n;
}
/** The affiliate goes back to the tactics of its parent club, also when those change. */
export function followTactics(l: League): League {
  const { tactics: _, ...bench } = l.affiliate.benches[l.user] ?? {};
  return {
    ...l,
    affiliate: { ...l.affiliate, benches: { ...l.affiliate.benches, [l.user]: bench } },
  };
}
export const affiliateSetup = (l: League, g: Game, v = viewOf(l)): MatchSetup => setupFor(v, g);

/** Files a finished game: the result, statistics, injuries, suspensions and what the benches learned. */
export function fileAffiliate(
  l: League,
  g: Game,
  r: MatchReport,
  setup?: MatchSetup,
  v = viewOf(l),
) {
  // A previously built affiliate view can predate a new medical report.
  // Start from the career's current recovery, even when the setup is older.
  if (l.config.injuries)
    for (const { player } of r.injuries)
      if (l.players[player] && v.players[player])
        v.players[player].injury = l.players[player].injury;
  fileGame(v, g, r, (days, clubId) => gameRecovery(l, clubId, days), setup, undefined, l);
  for (const book of [l.affiliate.stats, l.affiliate.playoffStats])
    for (const id of Object.keys(book)) if (isTryout(id)) delete book[id];
  if (setup) learnTogether(v, setup);
  const added = new Set(serveSuspensions(v, g, r));
  for (const x of r.injuries) {
    const p = l.players[x.player];
    if (!l.config.injuries || !p || !v.players[p.id]?.injury) continue;
    p.injury = v.players[p.id].injury;
    if ((p.ahlDeal?.clubId ?? p.clubId) === l.user)
      tell(
        l,
        "Injury",
        `${p.name} is hurt`,
        `${x.description}, in the AHL. Expected back ${backText(l, p)}.`,
        p.id,
      );
  }
  for (const p of Object.values(v.players)) {
    const own = l.players[p.id];
    if (p.status !== "club" || !own || own.suspension === p.suspension) continue;
    own.suspension = p.suspension;
    if (!p.suspension) markRole(l, own, true);
    if (!added.has(p.id) || !p.suspension) continue;
    const { games, reason } = p.suspension,
      many = `${games} AHL game${games > 1 ? "s" : ""}`;
    logMove(l, "Suspension", `${p.name}, ${many} for ${reason.toLowerCase()}`, p.clubId!);
    if (p.clubId === l.user)
      tell(l, "Club", `${p.name} is suspended`, `${reason}. Out for ${many}.`, p.id);
  }
  for (const id of [g.home, g.away]) keepBench(l, id, clubOf(v, id));
}
export const affiliateTable = (l: League) => standings(affiliateView(l));
/** The user's next AHL game, or today's */
export const nextAffiliateGame = (l: League) =>
  l.affiliate.schedule.find((g) => !g.result && [g.home, g.away].includes(l.user));
/** An AHL game of the user's affiliate that is still to be played today */
export const affiliateToday = (l: League) =>
  l.affiliate.schedule.find(
    (g) => g.date === l.date && !g.result && [g.home, g.away].includes(l.user),
  );
