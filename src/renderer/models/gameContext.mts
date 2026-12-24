import type { League } from "../types";

export type Game = League["overview"]["season"]["games"][number];
export type Outcome = "W" | "L" | "OTL";

/** One completed game from a single club's side. Null when it is not a verified result. */
export function clubResult(game: Game, team: number) {
  if (!game.result || !game.teams.includes(team)) return null;
  const home = game.teams[0] === team;
  const { home: a, away: b, finish } = game.result;
  const [scored, allowed] = home ? [a, b] : [b, a];
  if (scored === allowed) return null;
  const outcome: Outcome = scored > allowed ? "W" : finish === "REG" ? "L" : "OTL";
  return { home, scored, allowed, finish, outcome, opponent: game.teams[home ? 1 : 0] };
}

const sameStage = (a: Game, b: Game) => a.preseason === b.preseason;
const byDay = (a: Game, b: Game) => a.day.localeCompare(b.day);

export const sameGame = (a: Game, b: Game) =>
  a.day === b.day && a.teams[0] === b.teams[0] && a.teams[1] === b.teams[1];

/** A club's season through one game, built only from verified final scores. */
export function seasonThrough(games: Game[], game: Game, team: number) {
  const played = games
    .filter((g) => sameStage(g, game) && g.day <= game.day && clubResult(g, team))
    .sort(byDay);
  const results = played.map((g) => clubResult(g, team)!);
  const count = (outcome: Outcome) => results.filter((r) => r.outcome === outcome).length;
  const [wins, losses, otl] = [count("W"), count("L"), count("OTL")];
  // Shootout winners are credited with a deciding goal that team totals leave out.
  const goals = (side: "scored" | "allowed") =>
    results.reduce((sum, r) => {
      const extra = r.finish === "SO" && (side === "scored") === (r.outcome === "W") ? 1 : 0;
      return sum + r[side] - extra;
    }, 0);
  const latest = results.at(-1)?.outcome;
  const won = latest === "W";
  let streak = 0;
  while (streak < results.length && (results[results.length - 1 - streak].outcome === "W") === won)
    streak++;
  return {
    games: played,
    wins,
    losses,
    otl,
    points: wins * 2 + otl,
    scored: goals("scored"),
    allowed: goals("allowed"),
    streak: latest ? { won, length: streak } : null,
  };
}

/** Every meeting of the two clubs in the same stage of the season. */
export const meetings = (games: Game[], game: Game) =>
  games
    .filter((g) => sameStage(g, game) && game.teams.every((team) => g.teams.includes(team)))
    .sort(byDay);

/** The club's completed games on either side of this one. */
export function neighbors(games: Game[], game: Game, team: number) {
  const list = games.filter((g) => clubResult(g, team)).sort(byDay);
  const at = list.findIndex((g) => sameGame(g, game));
  return { previous: at > 0 ? list[at - 1] : undefined, next: at < 0 ? undefined : list[at + 1] };
}

/** Whole days from one ISO date to another. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
