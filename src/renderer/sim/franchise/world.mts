import { appearance } from "./appearances.mts";
import { alpine } from "./abroad.mts";
import type { Ratings } from "../engine/contract.mts";
import { hash } from "./affiliate.mts";
import { atCup } from "./cup.mts";
import { ageOf, bell, group, quality, roll } from "./core.mts";
import { makeSchedule } from "./create.mts";
import type { Game, League, Player, WorldLine, WorldRow } from "./types.mts";
import { worldLeagues, type WorldLeague } from "./worldClubs.mts";

/**
 * Prospects play in leagues of their own until they sign. Those games are worked out from strengths,
 * goal by goal, not on the match engine. They draw from their own seed, so the main league goes on
 * exactly as it would without them.
 */
export const OLDEST = 21;
/** Draft prospects, unsigned picks and undrafted players who are still young */
export const inWorld = (l: League, p: Player) =>
  p.abroad
    ? !p.contract && (p.status === "rights" || p.status === "free")
    : l.world?.season === l.season && alpine.clubs.includes(l.world.stats[p.id]?.team)
      ? false
      : p.status === "pool" ||
        ((p.status === "rights" || p.status === "free") &&
          !p.contract &&
          !p.career.length &&
          !p.minors?.length &&
          ageOf(l, p) <= OLDEST);
export const leagueOf = (p: Player): WorldLeague =>
  p.abroad ? alpine : (worldLeagues.find((w) => w.nations.includes(p.nation)) ?? worldLeagues[0]);
/** A player stays with one club for as long as he is out there. */
export const teamOf = (p: Player) => {
  if (p.abroad) return p.abroad.team;
  const { clubs } = leagueOf(p);
  return clubs[hash("team" + p.id) % clubs.length];
};
// The placement module imports career creation. Read the extra competition only after initialization.
const expanded = () => [...worldLeagues, alpine];
export const competitions = (l: League) =>
  l.realCompetitions
    ? []
    : Object.values(l.players).some((p) => p.abroad) ||
        (l.world?.season === l.season && alpine.clubs.some((t) => l.world?.table[t]))
      ? expanded()
      : worldLeagues;
export const leagueOfTeam = (team: string) => expanded().find((w) => w.clubs.includes(team));

const plans = new Map<string, Map<string, Game[]>>();
/** The games of one league by date. Worked out again when needed, never saved. */
function plan(l: League, w: WorldLeague) {
  const key = [l.config.seed, l.season, w.id].join("/");
  let out = plans.get(key);
  if (!out) {
    out = new Map();
    for (const g of makeSchedule({ rng: hash("world" + key) }, w.clubs, w.games, l.season))
      out.set(g.date, [...(out.get(g.date) ?? []), g]);
    if (plans.size > 20) plans.clear();
    plans.set(key, out);
  }
  return out;
}
export const worldGames = (l: League, w: WorldLeague) => [...plan(l, w).values()].flat();

type Box = { rng: number };
function poisson(box: Box, mean: number) {
  const stop = Math.exp(-mean);
  let n = 0;
  for (let p = roll(box); p > stop; p *= roll(box)) n++;
  return n;
}
const mix = (r: Ratings, of: Partial<Record<keyof Ratings, number>>) =>
  Object.entries(of).reduce((n, [k, share]) => n + r[k as keyof Ratings] * share, 0);
type Weights = { id: string; g: number; a: number };
/** How much more a player ten rating points better scores */
const STEP = Math.log(2.4) / 10;
/** Rating points a teammate without a name is below the average prospect */
const BELOW = 4;
/** Spread of what ice time and linemates do to scoring over a season */
const ROLE = 0.32;
/** Nobody gets more than this many times the chances of an average prospect. */
const MOST = 3.2;
type Team = { skaters: Weights[]; goalie?: Player; rest: [g: number, a: number]; edge: number };
function dress(l: League, box: Box, team: string, own: Player[], level: Level): Team {
  // Now and then someone is hurt or sits out.
  const here = own.filter(() => roll(box) > 0.05);
  const skaters = here.filter((p) => p.position !== "G");
  const weight = (p: Player): Weights => {
    const d = group(p.position) === "D";
    const shot = mix(p.ratings, { shooting: 0.6, puck: 0.2, skating: 0.2 }),
      set = mix(p.ratings, { passing: 0.6, puck: 0.3, skating: 0.1 });
    // Ice time, linemates and luck last a season. They keep points from giving away how good he is.
    const role = Math.exp(bell({ rng: hash("role" + p.id + l.season) }) * ROLE);
    return {
      id: p.id,
      g: (d ? 0.4 : 1) * Math.min(MOST, role * Math.exp((shot - level.shot) * STEP)),
      a: (d ? 0.85 : 1) * Math.min(MOST, role * Math.exp((set - level.set) * STEP)),
    };
  };
  const forwards = skaters.filter((p) => group(p.position) !== "D").length,
    defenders = skaters.length - forwards;
  const f = Math.max(2, 12 - forwards),
    d = Math.max(1, 6 - defenders),
    low = Math.exp(-BELOW * STEP);
  const goalies = here
    .filter((p) => p.position === "G")
    .sort((a, b) => quality(b) - quality(a) || (a.id < b.id ? -1 : 1));
  // The best one starts most nights.
  const goalie = goalies.find(() => roll(box) < 0.72);
  const better = skaters.reduce((n, p) => n + quality(p) - level.quality, 0);
  return {
    skaters: skaters.map(weight),
    goalie,
    rest: [(f + d * 0.4) * low, (f + d * 0.85) * low],
    edge: (hash(l.config.seed + team + l.season) % 100) / 100 - 0.5 + better * 0.012,
  };
}
function choose(box: Box, list: Weights[], kind: "g" | "a", rest: number, not: string[]) {
  const some = list.filter((x) => !not.includes(x.id));
  let n = roll(box) * (some.reduce((sum, x) => sum + x[kind], 0) + rest);
  return some.find((x) => (n -= x[kind]) < 0)?.id;
}
type Level = { shot: number; set: number; quality: number };
const fresh = (season: number, team: string): WorldLine => ({ season, team, gp: 0, g: 0, a: 0 });

function playDay(
  l: League,
  date: string,
  byTeam: Map<string, Player[]>,
  levels: Map<string, Level>,
  active: WorldLeague[],
  recordFrom: string,
) {
  const world = l.world!,
    away = atCup(l, date);
  const team = (t: string) => (byTeam.get(t) ?? []).filter((p) => !away.has(p.id));
  for (const w of active)
    for (const g of plan(l, w).get(date) ?? []) {
      const box = { rng: hash([l.config.seed, w.id, g.id].join("/")) };
      const level = levels.get(w.id)!;
      const sides = [g.home, g.away].map((t) => dress(l, box, t, team(t), level));
      const stop = sides.map((s) => (s.goalie ? (quality(s.goalie) - level.quality) * 0.015 : 0));
      const goals = sides.map((s, i) =>
        poisson(
          box,
          3.1 * Math.exp((s.edge - sides[1 - i].edge) * 0.4 - stop[1 - i]) + (i ? 0 : 0.15),
        ),
      );
      const late = goals[0] === goals[1];
      if (late) goals[roll(box) < 0.52 ? 0 : 1]++;
      [g.home, g.away].forEach((team, i) => {
        const s = sides[i],
          won = goals[i] > goals[1 - i];
        const line = (id: string) => (world.stats[id] ??= fresh(l.season, team));
        const scores = new Map<string, [number, number]>();
        for (const x of s.skaters) {
          line(x.id).gp++;
          // Legacy world catch-up lacks a contemporaneous roster for prior dates.
          if (date >= recordFrom) scores.set(x.id, [0, 0]);
        }
        for (let k = 0; k < goals[i]; k++) {
          const by = choose(box, s.skaters, "g", s.rest[0], []);
          if (by) {
            line(by).g++;
            if (scores.has(by)) scores.get(by)![0]++;
          }
          const helped = roll(box);
          const first = helped < 0.93 ? choose(box, s.skaters, "a", s.rest[1], by ? [by] : []) : "";
          if (first) {
            line(first).a++;
            if (scores.has(first)) scores.get(first)![1]++;
          }
          const not = [by, first].filter((x) => !!x) as string[];
          const second = helped < 0.72 ? choose(box, s.skaters, "a", s.rest[1], not) : "";
          if (second) {
            line(second).a++;
            if (scores.has(second)) scores.get(second)![1]++;
          }
        }
        for (const [id, boxScore] of scores)
          appearance(l.players[id], l.season, date, w.id, team, boxScore);
        if (s.goalie) {
          const t = line(s.goalie.id);
          const shots = goals[1 - i] + poisson(box, 26);
          if (date >= recordFrom)
            appearance(l.players[s.goalie.id], l.season, date, w.id, team, [
              0,
              0,
              shots,
              goals[1 - i],
              Number(won),
            ]);
          t.gp++;
          t.ga = (t.ga ?? 0) + goals[1 - i];
          t.sa = (t.sa ?? 0) + shots;
          t.w = (t.w ?? 0) + Number(won);
        }
        const r = (world.table[team] ??= [0, 0, 0, 0, 0]);
        r[won ? 0 : late ? 2 : 1]++;
        r[3] += goals[i];
        r[4] += goals[1 - i];
      });
    }
}
/** Files last season with the players. Those who have stopped keep nothing, so careers stay small. */
function turnPage(l: League) {
  const old = l.world;
  for (const p of Object.values(l.players)) {
    if (p.status === "retired") delete p.world;
    else if (old?.stats[p.id]?.gp) (p.world ??= []).push(old.stats[p.id]);
  }
  l.world = { season: l.season, date: `${l.season}-09-30`, stats: {}, table: {} };
}
/** Plays every day that is due. A career from before 0.5.0 catches up on its season at once. */
export function playWorld(l: League, recordFrom = l.date) {
  if (l.world?.season !== l.season) turnPage(l);
  const world = l.world!;
  if (world.date >= l.date) return;
  const active = competitions(l);
  const days = [
    ...new Set(
      active.flatMap((w) => [...plan(l, w).keys()].filter((d) => d > world.date && d <= l.date)),
    ),
  ].sort();
  world.date = l.date;
  if (!days.length) return;
  const byTeam = new Map<string, Player[]>(),
    levels = new Map<string, Level>();
  const all = Object.values(l.players).filter((p) => inWorld(l, p));
  for (const p of all) byTeam.set(teamOf(p), [...(byTeam.get(teamOf(p)) ?? []), p]);
  for (const w of active) {
    const own = all.filter((p) => leagueOf(p) === w && p.position !== "G");
    const mean = (f: (p: Player) => number) =>
      own.length ? own.reduce((n, p) => n + f(p), 0) / own.length : 60;
    levels.set(w.id, {
      shot: mean((p) => mix(p.ratings, { shooting: 0.6, puck: 0.2, skating: 0.2 })),
      set: mean((p) => mix(p.ratings, { passing: 0.6, puck: 0.3, skating: 0.1 })),
      quality: mean(quality),
    });
  }
  for (const d of days) playDay(l, d, byTeam, levels, active, recordFrom);
}
export type WorldStanding = {
  team: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  pts: number;
  gf: number;
  ga: number;
};
export const worldTable = (l: League, w: WorldLeague): WorldStanding[] =>
  w.clubs
    .map((team) => {
      const [won, lost, otl, gf, ga]: WorldRow = l.world?.table[team] ?? [0, 0, 0, 0, 0];
      return { team, gp: won + lost + otl, w: won, l: lost, otl, pts: won * 2 + otl, gf, ga };
    })
    .sort(
      (a, b) =>
        b.pts - a.pts || b.w - a.w || b.gf - b.ga - (a.gf - a.ga) || (a.team < b.team ? -1 : 1),
    );
/** This season first, then the ones before */
export const worldLines = (l: League, p: Player): WorldLine[] =>
  [l.world?.stats[p.id], ...[...(p.world ?? [])].reverse()].filter((x): x is WorldLine => !!x);
