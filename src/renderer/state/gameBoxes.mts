import { boxOf, scoredIn, skaterBox, type SkaterLine } from "../models/boxScore.mts";
import type { League } from "../types";

type Game = League["overview"]["season"]["games"][number];
const BOXES = "blue-skater-boxes", BASES = "blue-skater-bases";
const FIELDS = ["goals", "assists", "points", "shots", "hits", "blocks", "pim", "plus_minus", "toi"] as const;
/** Season totals at one save: enough to work out the next game's lines later. */
type Base = { year: number | null; club: number | null; games: string[]; lines: (number | null)[][] };

function read<T>(key: string, empty: T): T {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? empty; } catch { return empty; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Full storage only costs the history. */ }
}
const keyOf = (d: League, game: Game, team: number) => [game.day, ...game.teams, team, d.controlledTeam].join("/");
const stamp = (g: Game) => [g.day, ...g.teams, Number(g.preseason), g.result!.home, g.result!.away, g.result!.finish].join("/");

function baseOf(d: League): Base {
  return {
    year: d.overview.year, club: d.controlledTeam,
    games: d.overview.season.games.filter((g) => g.result).map(stamp),
    lines: d.players.flatMap((p) => p.stats
      .filter((s) => s.league === 0 && !s.goalie && s.year === d.overview.year && (s.game_type === 0 || s.game_type === 9))
      .map((s) => [p.playerId, s.team, s.game_type, s.values.gp ?? 0, ...FIELDS.map((f) => s.values[f] ?? 0)])),
  };
}

/** A base as the league it came from, or undefined when it belongs to another career or a later date. */
function leagueFrom(d: League, base: Base): League | undefined {
  if (base.year !== d.overview.year || base.club !== d.controlledTeam || !base.games.length) return;
  const known = new Set(base.games);
  const games = d.overview.season.games.filter((g) => g.result && known.has(stamp(g)));
  // Every earlier score must still be there, which is what makes it the same career in any slot.
  if (games.length !== base.games.length) return;
  const players = new Map<number, unknown[]>();
  for (const [id, team, game_type, gp, ...values] of base.lines) {
    const stats = players.get(id!) ?? [];
    players.set(id!, stats);
    stats.push({ year: base.year, league: 0, goalie: false, team, game_type, values: { gp, ...Object.fromEntries(FIELDS.map((f, i) => [f, values[i]])) } });
  }
  return {
    slot: d.slot, overview: { year: base.year, season: { games } },
    players: [...players].map(([playerId, stats]) => ({ playerId, stats })),
  } as unknown as League;
}

/** Works out new games' skater lines whenever a save opens and keeps them, since the save never stores them. */
export function rememberBoxes(d: League) {
  const store = read<Record<string, number[][]>>(BOXES, {}), bases = read<Base[]>(BASES, []);
  const earlier = bases.flatMap((b) => leagueFrom(d, b) ?? []);
  let found = false;
  for (const previous of earlier) {
    const old = new Set(previous.overview.season.games.map(stamp));
    for (const game of d.overview.season.games) {
      if (!boxOf(game) || old.has(stamp(game))) continue;
      for (const team of game.teams) {
        const lines = skaterBox(d, previous, game, team);
        if (!lines) continue;
        store[keyOf(d, game, team)] = lines.map((l) => [l.player.playerId, ...FIELDS.map((f) => l[f])]);
        found = true;
      }
    }
  }
  if (found) {
    // About a month of league games. Your own club's lines stay for the season.
    const others = Object.keys(store).filter((k) => k.split("/")[3] !== String(d.controlledTeam)).sort();
    for (const key of others.slice(0, Math.max(0, others.length - 400))) delete store[key];
    write(BOXES, store);
  }
  const base = baseOf(d), id = base.games.join();
  write(BASES, [base, ...bases.filter((b) => b.club !== base.club || b.games.join() !== id)].slice(0, 4));
}

export function skatersFor(d: League, game: Game, team: number): SkaterLine[] | null {
  const box = boxOf(game), saved = read<Record<string, number[][]>>(BOXES, {})[keyOf(d, game, team)];
  if (!box || !saved) return null;
  const lines = saved.flatMap(([id, ...values]) => {
    const player = d.players.find((p) => p.playerId === id);
    return player ? [{ player, ...Object.fromEntries(FIELDS.map((f, i) => [f, values[i]])) } as SkaterLine] : [];
  });
  // Another career can share a date and matchup, so the kept lines must still match this box score.
  const side = game.teams[0] === team ? box.home : box.away;
  const total = (key: "goals" | "shots") => lines.reduce((n, l) => n + l[key], 0);
  return total("goals") === scoredIn(side) && total("shots") === side.shots ? lines : null;
}
