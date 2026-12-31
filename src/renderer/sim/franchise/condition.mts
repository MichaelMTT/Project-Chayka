import { calendarGames } from "./preseason.mts";
import { markRole } from "./morale.mts";
import {
  neutralStaff,
  type BenchStaff,
  type Lines,
  type MatchReport,
  type MatchSetup,
  type TeamSheet,
} from "../engine/contract.mts";
import { addDays, clubOf } from "./core.mts";
import type { Club, Game, League, StaffRole } from "./types.mts";

/**
 * What a club brings to a game besides ratings: rest, familiarity and its staff. Engines that
 * follow contract 2 play these out. This file only reports them and never predicts their effect.
 */
const role: Record<keyof BenchStaff, StaffRole> = {
  coach: "Head coach",
  assistants: "Assistant coach",
  goalies: "Goalie coach",
  trainer: "Trainer",
};
export function benchStaff(l: League, clubId: string): BenchStaff {
  // Nobody hires the coaches of an affiliate, so every AHL bench is the same.
  if (l.level) return { ...neutralStaff };
  const of = (r: StaffRole) =>
    l.staff.find((s) => s.clubId === clubId && s.role === r)?.rating ?? 45;
  return {
    coach: of(role.coach),
    assistants: of(role.assistants),
    goalies: of(role.goalies),
    trainer: of(role.trainer),
  };
}

const recent = (l: League, clubId: string, date: string, days: number) => {
  const from = addDays(date, -days);
  return calendarGames(l).filter(
    (g) => g.date >= from && g.date < date && !!g.result && [g.home, g.away].includes(clubId),
  );
};
export const startedYesterday = (l: League, clubId: string, playerId: string, date: string) =>
  recent(l, clubId, date, 1).some((g) => g.result!.goalies?.includes(playerId));
/** 100 is fully rested. Playing yesterday costs most, and three games in four nights add to it. */
export function freshness(l: League, clubId: string, date: string) {
  const games = recent(l, clubId, date, 3);
  if (!games.length) return 100;
  const last = games.reduce((d, g) => (g.date > d ? g.date : d), "");
  return (
    100 -
    (last === addDays(date, -1) ? 6 : last === addDays(date, -2) ? 2 : 0) -
    (games.length > 1 ? 3 : 0)
  );
}

// Familiarity. A line or pair that keeps playing together gets to know itself over some 25 games.
const key = (ids: string[]) => [...ids].sort().join("+");
export const familiarity = (club: Club, ids: string[]) =>
  Math.round(36 + 28 * (1 - Math.exp(-(club.together[key(ids)] ?? 0) / 11)));
export const chemistry = (club: Club, lines: Lines): TeamSheet["chemistry"] => ({
  forwards: lines.forwards.map((x) => familiarity(club, x)),
  defence: lines.defence.map((x) => familiarity(club, x)),
});
export function playedTogether(club: Club, lines: Lines) {
  const units = [...lines.forwards, ...lines.defence].map(key),
    next: Club["together"] = {};
  for (const [k, n] of Object.entries(club.together))
    // Units that are split up slowly lose it.
    if (!units.includes(k) && n > 0.5) next[k] = Math.round(n * 0.94 * 100) / 100;
  for (const k of units) next[k] = Math.min(60, (club.together[k] ?? 0) + 1);
  club.together = next;
}

/**
 * Counts a game for everyone sitting out at the two clubs, then adds the new suspensions. A player
 * sits out the games of the team the player is with, so NHL games do not count for the affiliate.
 */
export function serveSuspensions(l: League, game: Game, r: MatchReport): string[] {
  const added: string[] = [];
  for (const p of Object.values(l.players))
    if (
      p.suspension &&
      p.status !== "minors" &&
      p.clubId &&
      [game.home, game.away].includes(p.clubId)
    )
      if (--p.suspension.games < 1) {
        p.suspension = null;
        // Games missed through a suspension are not the coach's choice.
        markRole(l, p, true);
      }
  for (const s of r.suspensions ?? []) {
    const p = l.players[s.player];
    if (!p) continue;
    p.suspension = { reason: s.reason, games: s.games + (p.suspension?.games ?? 0) };
    added.push(p.id);
  }
  return added;
}
export function learnTogether(l: League, setup: MatchSetup) {
  for (const t of setup.teams) playedTogether(clubOf(l, t.clubId), t.lines);
}
