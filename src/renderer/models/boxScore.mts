import type { Box, BoxSide, League, Player } from "../types";
import { clubResult, sameGame, type Game } from "./gameContext.mts";

export type { Box, BoxSide };
export const boxOf = (game: Game): Box | null => game.result?.box ?? null;
export const scoredIn = (side: BoxSide) => side.goals[0] + side.goals[1] + side.goals[2] + side.overtime;
/** Shots that did not go in. Shots at an empty net count for the shooting club only when they score. */
export const savesBy = (shooters: BoxSide) => shooters.shots - scoredIn(shooters);

export type RateKey = "gf" | "ga" | "shots" | "against" | "pp" | "pk" | "faceoffs" | "pim";
export const RATES: { key: RateKey; label: string; short: string; percent?: boolean; low?: boolean }[] = [
  { key: "gf", label: "Goals per game", short: "GF/G" },
  { key: "ga", label: "Allowed per game", short: "GA/G", low: true },
  { key: "pp", label: "Power play", short: "PP%", percent: true },
  { key: "pk", label: "Penalty kill", short: "PK%", percent: true },
  { key: "shots", label: "Shots per game", short: "S/G" },
  { key: "against", label: "Shots allowed", short: "SA/G", low: true },
  { key: "faceoffs", label: "Faceoffs won", short: "FO%", percent: true },
  { key: "pim", label: "Penalty minutes", short: "PIM/G", low: true },
];
export type Rates = Record<RateKey, number | null>;
export const showRate = (key: RateKey, value: number | null) =>
  value === null ? "—" : RATES.find((r) => r.key === key)!.percent ? (value * 100).toFixed(1) + "%" : value.toFixed(2);

/** A club's per-game numbers over the given games, summed from their box scores. */
export function clubRates(games: Game[], team: number): Rates & { gp: number } {
  let gp = 0, boxed = 0, gf = 0, ga = 0;
  const own = { shots: 0, ppGoals: 0, ppChances: 0, faceoffs: 0, pim: 0 }, other = { ...own };
  for (const game of games) {
    const result = clubResult(game, team);
    if (!result) continue;
    const award = Number(result.finish === "SO");
    gp++;
    gf += result.scored - (result.outcome === "W" ? award : 0);
    ga += result.allowed - (result.outcome === "W" ? 0 : award);
    const box = boxOf(game);
    if (!box) continue;
    boxed++;
    const [mine, theirs] = result.home ? [box.home, box.away] : [box.away, box.home];
    for (const key of Object.keys(own) as (keyof typeof own)[]) {
      own[key] += mine[key];
      other[key] += theirs[key];
    }
  }
  const over = (a: number, b: number) => (b ? a / b : null);
  return {
    gp,
    gf: over(gf, gp),
    ga: over(ga, gp),
    shots: over(own.shots, boxed),
    against: over(other.shots, boxed),
    pp: over(own.ppGoals, own.ppChances),
    pk: other.ppChances ? 1 - other.ppGoals / other.ppChances : null,
    faceoffs: over(own.faceoffs, own.faceoffs + other.faceoffs),
    pim: over(own.pim, boxed),
  };
}

export const stageGames = (d: League, preseason: boolean) =>
  d.overview.season.games.filter((g) => g.preseason === preseason && g.result
    && (!d.overview.simulationDate || g.day <= d.overview.simulationDate));

/** Every club's rates and where each one places. Equal values share a place. */
export function rankedRates(d: League, preseason: boolean) {
  const games = stageGames(d, preseason);
  const table = new Map([...new Set(games.flatMap((g) => g.teams))].map((team) => [team, clubRates(games, team)]));
  const place = (team: number, key: RateKey) => {
    const value = table.get(team)?.[key];
    if (value == null) return null;
    const low = RATES.find((r) => r.key === key)!.low;
    return 1 + [...table.values()].filter((row) => row[key] != null && (low ? row[key]! < value : row[key]! > value)).length;
  };
  return { table, place };
}

export const ordinal = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");

export type SkaterLine = { player: Player; goals: number; assists: number; points: number; shots: number; hits: number; blocks: number; pim: number; plus_minus: number; toi: number };
const FIELDS = ["goals", "assists", "points", "shots", "hits", "blocks", "pim", "plus_minus", "toi"] as const;

/**
 * What each skater did in one game. The save keeps season totals only, so this compares two
 * saves of the same franchise. It answers only when the club played exactly this game between
 * them and the goals and shots add up to the stored box score.
 */
export function skaterBox(d: League, previous: League | undefined, game: Game, team: number): SkaterLine[] | null {
  const box = boxOf(game);
  if (!previous || !box || previous.slot !== d.slot || previous.overview.year !== d.overview.year) return null;
  const played = (league: League) => league.overview.season.games
    .filter((g) => g.result && g.preseason === game.preseason && g.teams.includes(team));
  const before = played(previous), added = played(d).filter((g) => !before.some((old) => sameGame(old, g)));
  if (added.length !== 1 || !sameGame(added[0], game)) return null;
  const line = (p: Player | undefined) => p?.stats.find((s) => s.team === team && s.year === d.overview.year
    && s.league === 0 && s.game_type === (game.preseason ? 9 : 0) && !s.goalie)?.values;
  const earlier = new Map(previous.players.map((p) => [p.playerId, p]));
  const lines: SkaterLine[] = [];
  for (const player of d.players) {
    const now = line(player);
    if (!now) continue;
    const old = line(earlier.get(player.playerId));
    const games = (now.gp ?? 0) - (old?.gp ?? 0);
    if (!games) continue;
    if (games !== 1) return null;
    lines.push({ player, ...Object.fromEntries(FIELDS.map((k) => [k, (now[k] ?? 0) - (old?.[k] ?? 0)])) } as SkaterLine);
  }
  const side = game.teams[0] === team ? box.home : box.away;
  const total = (key: "goals" | "shots") => lines.reduce((sum, row) => sum + row[key], 0);
  if (total("goals") !== scoredIn(side) || total("shots") !== side.shots) return null;
  return lines.sort((a, b) => b.points - a.points || b.goals - a.goals || b.shots - a.shots);
}
