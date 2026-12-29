import {
  checkLines,
  type Lines,
  defaultTactics,
  type MatchReport,
  type MatchSetup,
  type Position,
} from "../engine/contract.mts";
import { available, clubName, clubOf, roster } from "./core.mts";
import { makePlayer, makeSchedule } from "./create.mts";
import { autoLines } from "./lines.mts";
import { hasTies, outcome, overtimeSetup } from "./eras.mts";
import { addStats, blank, tabulate } from "./records.mts";
import type { AffiliateGame, Club, League, Player } from "./types.mts";

/**
 * Each club's affiliate plays the other affiliates on the same engine. A club has about a dozen
 * players down there, so camp players on tryouts fill the other spots. They belong to nobody,
 * are the same all season, and leave no statistics behind.
 */
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export const affiliateGames = (l: League) =>
  Math.max(4, Math.round((l.config.games * 0.45) / 2) * 2);
/** Draws from its own seed, so the rest of the career goes on as it would without it. */
export function scheduleAffiliates(l: League) {
  const box = { rng: hash(l.config.seed + "affiliate" + l.season) };
  l.affiliate = {
    schedule: makeSchedule(
      box,
      l.clubs.map((c) => c.id),
      affiliateGames(l),
      l.season,
    ).map((g) => ({
      ...g,
      id: "a-" + g.id,
    })),
    stats: {},
  };
}
const spots: Position[] = [
  "C",
  "LW",
  "RW",
  "C",
  "LW",
  "RW",
  "C",
  "LW",
  "RW",
  "C",
  "LW",
  "RW",
  "LD",
  "RD",
  "LD",
  "RD",
  "LD",
  "RD",
  "G",
  "G",
];
export function tryouts(l: League, clubId: string): Player[] {
  const box = { rng: hash(l.config.seed + clubId + l.season), serial: 0 };
  return spots.map((position, i) => ({
    ...makePlayer(box, position, 58 + (i % 3), 24, l.season + "-09-20"),
    id: `x-${clubId}-${i + 1}`,
  }));
}
/** Missing players are normal after a call-up. Validate the saved shape separately. */
export function validAffiliateLines(lines: Lines) {
  const ids = (a: string[]) =>
    Array.isArray(a) && a.every((id) => typeof id === "string" && id.length > 0);
  if (
    !lines ||
    !ids(lines.goalies) ||
    lines.goalies.length !== 2 ||
    ![lines.forwards, lines.defence, lines.powerPlay, lines.penaltyKill].every(
      (a) => Array.isArray(a) && a.every(ids),
    ) ||
    (lines.extra !== undefined && !ids(lines.extra))
  )
    return false;
  const known = new Map<string, { position: Position }>();
  for (const id of [...lines.forwards.flat(), ...lines.defence.flat()])
    known.set(id, { position: "C" });
  for (const id of lines.goalies) known.set(id, { position: "G" });
  return !checkLines(lines, known).length;
}

export function affiliateLineup(l: League, id: string) {
  const players = [...roster(l, id, "minors").filter((p) => available(l, p)), ...tryouts(l, id)];
  const saved = id === l.user ? l.affiliate.lines : undefined;
  const missing = !!saved && !!checkLines(saved, new Map(players.map((p) => [p.id, p]))).length;
  return { players, lines: saved && !missing ? saved : autoLines(players)!, missing };
}

export function setAffiliateLines(l: League, lines?: Lines): League {
  if (lines) {
    const { players } = affiliateLineup(l, l.user);
    if (
      !validAffiliateLines(lines) ||
      checkLines(lines, new Map(players.map((p) => [p.id, p]))).length
    )
      throw Error("Choose eligible affiliate players and dress every special teams skater.");
  }
  const n = structuredClone(l);
  if (lines) n.affiliate.lines = structuredClone(lines);
  else delete n.affiliate.lines;
  return n;
}

function sheet(l: League, club: Club): MatchSetup["teams"][number] {
  const { players, lines } = affiliateLineup(l, club.id);
  const ids = new Set([...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies]);
  return {
    clubId: club.id,
    name: clubName(club) + " affiliate",
    short: club.short,
    colors: { field: club.field, trim: club.trim },
    players: players
      .filter((p) => ids.has(p.id))
      .map(({ id, name, number, position, shoots, ratings }) => ({
        id,
        name,
        number,
        position,
        shoots,
        ratings: { ...ratings },
      })),
    lines: structuredClone(lines),
    tactics: { ...defaultTactics },
    matching: [],
    instructions: {},
  };
}
export const affiliateSetup = (l: League, g: AffiliateGame): MatchSetup => ({
  matchId: g.id,
  seed: hash(l.config.seed + g.id),
  teams: [sheet(l, clubOf(l, g.home)), sheet(l, clubOf(l, g.away))],
  // Injuries are only modelled in the main league.
  rules: { playoff: false, injuries: false, ...overtimeSetup(l.config) },
});
export function fileAffiliate(l: League, g: AffiliateGame, r: MatchReport) {
  if (g.score) throw Error("This game already has a result.");
  g.score = r.score;
  g.finish = r.finish;
  for (const [id, s] of Object.entries(r.final.players)) {
    const p = l.players[id];
    if (!p || !s.toi) continue;
    const line = (l.affiliate.stats[id] ??= blank(l.season, false, p.clubId!));
    addStats(line, s);
    line.gp++;
    line.clubId = p.clubId!;
    const side = p.clubId === g.home ? 0 : 1;
    if (p.position !== "G" || r.final.goalies[side] !== id) continue;
    const end = outcome(l.config, r.score[side], r.score[1 - side], r.finish);
    if (end === "W") line.w++;
    else if (end === "L") line.l++;
    else if (end === "T") line.t = (line.t ?? 0) + 1;
    else line.otl++;
    if (!r.score[1 - side]) line.so++;
  }
}
export const affiliateTable = (l: League) =>
  tabulate(
    l,
    l.affiliate.schedule.flatMap((g) =>
      g.score ? [{ home: g.home, away: g.away, score: g.score, finish: g.finish! }] : [],
    ),
  );
