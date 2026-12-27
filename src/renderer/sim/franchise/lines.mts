import {
  checkLines,
  defaultTactics,
  type Lines,
  type MatchSetup,
  type Position,
  type TeamSheet,
} from "../engine/contract.mts";
import { benchStaff, chemistry, freshness, startedYesterday } from "./condition.mts";
import {
  available,
  clubName,
  clubOf,
  group,
  healthy,
  onWaivers,
  overall,
  overallAs,
  roster,
  shortDate,
} from "./core.mts";
import { overtimeSetup } from "./eras.mts";
import { startFor, strain } from "./goalies.mts";
import { fragility } from "./injuries.mts";
import type { Club, Game, League, Player } from "./types.mts";

export const slots = {
  forwards: ["LW", "C", "RW"] as Position[],
  defence: ["LD", "RD"] as Position[],
};
/** Overall in a spot, with a cost for playing away from the listed position. */
export function fit(p: Player, slot: Position) {
  if (p.position === slot) return overall(p);
  if ((p.position === "G") !== (slot === "G")) return 0;
  const a = group(p.position),
    b = group(slot);
  return overallAs(p.ratings, slot) - (a === b ? 1 : (a === "D") !== (b === "D") ? 14 : 3);
}
const attack = (p: Player) => p.ratings.shooting + p.ratings.passing + p.ratings.puck;
/**
 * Who comes on when the goalie is pulled: the best attackers among those who dress, with a centre
 * for the faceoff and one defender at the point.
 */
export function extraUnit(lines: Lines, players: Player[]): string[] {
  const known = new Map(players.map((p) => [p.id, p]));
  const by = (ids: string[]) =>
    [...ids].sort((a, b) => attack(known.get(b)!) - attack(known.get(a)!));
  const f = by(lines.forwards.flat()),
    centre = f.find((id) => known.get(id)!.position === "C") ?? f[0];
  const [left, right, extra, net] = f.filter((id) => id !== centre);
  return [left, centre, right, by(lines.defence.flat())[0], net, extra];
}
/** Lines from the best available players. Null when the club cannot dress a team. */
export function autoLines(players: Player[]): Lines | null {
  const left = new Set(players);
  const take = (slot: Position) => {
    let best: Player | undefined;
    for (const p of left) if (fit(p, slot) > (best ? fit(best, slot) : 0)) best = p;
    if (best) left.delete(best);
    return best;
  };
  const goalies = [take("G"), take("G")];
  const forwards = Array.from({ length: 4 }, () => [] as (Player | undefined)[]);
  for (const line of forwards) {
    line[1] = take("C");
    line[0] = take("LW");
    line[2] = take("RW");
  }
  const defence = [0, 1, 2].map(() => slots.defence.map(take));
  if ([...goalies, ...forwards.flat(), ...defence.flat()].some((p) => !p)) return null;
  const f = forwards.flat() as Player[],
    d = defence.flat() as Player[];
  const guard = (p: Player) =>
    p.ratings.defence * 1.6 + p.ratings.skating + p.ratings.physical * 0.4;
  const top = [...f].sort((a, b) => attack(b) - attack(a)),
    points = [...d].sort((a, b) => attack(b) - attack(a));
  const kill = [...f].sort((a, b) => guard(b) - guard(a)),
    stay = [...d].sort((a, b) => guard(b) - guard(a));
  const lines: Lines = {
    forwards: forwards.map((x) => x.map((p) => p!.id)) as Lines["forwards"],
    defence: defence.map((x) => x.map((p) => p!.id)) as Lines["defence"],
    powerPlay: [0, 1].map((u) =>
      [points[u], top[u * 4 + 1], top[u * 4], top[u * 4 + 2], top[u * 4 + 3]].map((p) => p.id),
    ),
    penaltyKill: [0, 1].map((u) =>
      [kill[u * 2], kill[u * 2 + 1], stay[u * 2], stay[u * 2 + 1]].map((p) => p.id),
    ),
    goalies: goalies.map((p) => p!.id) as [string, string],
  };
  return { ...lines, extra: extraUnit(lines, players) };
}
/**
 * Everything wrong with a set of lines, with the player, the spot and what to do about it. Empty when
 * the club can play with them today.
 */
export function lineProblems(l: League, clubId: string, lines: Lines): string[] {
  const out: string[] = [],
    names = new Map<string, string>();
  const dressed = new Set([...lines.forwards.flat(), ...lines.defence.flat()]);
  const look = (id: string, spot: string, goalie: boolean) => {
    const p = l.players[id];
    if (!p) return void out.push(`${spot} is empty. Choose a player.`);
    if (p.clubId !== clubId || p.status !== "club")
      out.push(
        `${spot}: ${p.name} is ${p.clubId === clubId ? "not on the roster. Call the player up first" : "no longer with the club. Choose someone else"}.`,
      );
    else if (onWaivers(l, p)) out.push(`${spot}: ${p.name} is on waivers. Choose someone else.`);
    else if (!healthy(l, p))
      out.push(
        `${spot}: ${p.name} is hurt until ${shortDate(p.injury!.until)}. Choose someone else.`,
      );
    else if (p.suspension)
      out.push(
        `${spot}: ${p.name} is suspended for ${p.suspension.games} more games. Choose someone else.`,
      );
    else if ((p.position === "G") !== goalie)
      out.push(
        `${spot}: ${p.name} is a ${goalie ? "skater" : "goalie"}. Choose a ${goalie ? "goalie" : "skater"}.`,
      );
  };
  const even = (units: string[][], name: string, spots: readonly string[]) =>
    units.forEach((u, i) =>
      spots.forEach((s, k) => {
        const spot = `${name} ${i + 1} ${s}`,
          first = names.get(u[k]);
        look(u[k], spot, false);
        if (first && l.players[u[k]])
          out.push(`${l.players[u[k]].name} is in two spots, ${first} and ${spot}. Change one.`);
        names.set(u[k], first ?? spot);
      }),
    );
  even(lines.forwards, "Line", slots.forwards);
  even(lines.defence, "Pair", slots.defence);
  for (const [units, name, size] of [
    [lines.powerPlay, "Power play", 5],
    [lines.penaltyKill, "Penalty kill", 4],
    [lines.extra ? [lines.extra] : [], "Goalie pulled", 6],
  ] as const)
    units.forEach((u, i) => {
      const spot = size === 6 ? name : `${name} ${i + 1}`;
      if (u.length !== size) out.push(`${spot} needs ${size} skaters.`);
      if (new Set(u).size !== u.length) out.push(`${spot} has the same skater twice. Change one.`);
      for (const id of u)
        if (!dressed.has(id))
          out.push(
            `${spot}: ${l.players[id]?.name ?? "someone"} is not in the lineup. Put the player on a line or pair first.`,
          );
    });
  lines.goalies.forEach((id, i) => look(id, i ? "Backup" : "Starter", true));
  if (lines.goalies[0] === lines.goalies[1])
    out.push("The starter and the backup are the same goalie. Change one.");
  const known = new Map(Object.values(l.players).map((p) => [p.id, p]));
  return out.length ? [...new Set(out)] : checkLines(lines, known);
}
/** Saves the user's lines, or says what is wrong and changes nothing. */
export function setLines(l: League, lines: Lines): League {
  const wrong = lineProblems(l, l.user, lines);
  if (wrong.length) throw Error(wrong.join(" "));
  const n = structuredClone(l);
  clubOf(n, n.user).lines = structuredClone(lines);
  return n;
}
/** Keeps the saved lines and fills only the spots that no longer have a healthy player. */
export function repairLines(l: League, club: Club): { lines: Lines | null; changed: string[] } {
  const ready = roster(l, club.id).filter((p) => available(l, p));
  if (!club.lines) return { lines: autoLines(ready), changed: [] };
  const ok = new Map(ready.map((p) => [p.id, p]));
  // Special teams may only use skaters who are dressed, which checkLines does not look at.
  const inLineup = new Set([...club.lines.forwards.flat(), ...club.lines.defence.flat()]);
  // Lines saved before 0.4.0 have no unit for a pulled goalie, so the best one is added.
  const whole = (lines: Lines) =>
    lines.extra ? lines : { ...lines, extra: extraUnit(lines, ready) };
  if (
    !checkLines(club.lines, ok).length &&
    [...club.lines.powerPlay, ...club.lines.penaltyKill, club.lines.extra ?? []]
      .flat()
      .every((id) => inLineup.has(id))
  )
    return { lines: whole(club.lines), changed: [] };
  const lines = structuredClone(club.lines),
    changed: string[] = [];
  const used = new Set(
    [...lines.forwards.flat(), ...lines.defence.flat()].filter((id) => ok.has(id)),
  );
  const fill = (unit: string[], i: number, slot: Position, taken: Set<string>) => {
    if (ok.has(unit[i])) return true;
    const best = ready
      .filter((p) => !taken.has(p.id) && fit(p, slot) > 0)
      .sort((a, b) => fit(b, slot) - fit(a, slot))[0];
    if (!best) return false;
    changed.push(best.id);
    taken.add(best.id);
    unit[i] = best.id;
    return true;
  };
  let good = true;
  for (const line of lines.forwards)
    slots.forwards.forEach((s, i) => (good = fill(line, i, s, used) && good));
  for (const pair of lines.defence)
    slots.defence.forEach((s, i) => (good = fill(pair, i, s, used) && good));
  // The backup takes over from a starter who is out, and the recalled goalie sits on the bench.
  if (!ok.has(lines.goalies[0]) && ok.has(lines.goalies[1])) lines.goalies.reverse();
  const nets = new Set(lines.goalies.filter((id) => ok.has(id)));
  [0, 1].forEach((i) => (good = fill(lines.goalies, i, "G", nets) && good));
  if (!good) return { lines: autoLines(ready), changed: [] };
  // Special teams only use dressed skaters.
  const dressed = new Set([...lines.forwards.flat(), ...lines.defence.flat()]);
  const f = lines.forwards.flat(),
    d = lines.defence.flat();
  const patch = (unit: string[], defenders: (i: number) => boolean) => {
    unit.forEach((id, i) => {
      if (dressed.has(id)) return;
      unit[i] = (defenders(i) ? [...d, ...f] : [...f, ...d]).find((x) => !unit.includes(x))!;
    });
  };
  lines.powerPlay.forEach((u) => patch(u, (i) => i === 0));
  lines.penaltyKill.forEach((u) => patch(u, (i) => i > 1));
  if (lines.extra) patch(lines.extra, (i) => i === 3);
  return checkLines(lines, ok).length
    ? { lines: autoLines(ready), changed: [] }
    : { lines: whole(lines), changed };
}
export function sheetFor(l: League, club: Club, date = l.date): TeamSheet {
  const rest = freshness(l, club.id, date);
  const { lines } = repairLines(l, club);
  if (!lines) throw Error(`${clubName(club)} cannot dress 12 forwards, 6 defenders and 2 goalies.`);
  const ids = new Set([...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies]);
  return {
    clubId: club.id,
    name: clubName(club),
    short: club.short,
    colors: { field: club.field, trim: club.trim },
    players: [...ids].map((id) => {
      const p = l.players[id];
      return {
        id,
        name: p.name,
        number: p.number,
        position: p.position,
        shoots: p.shoots,
        ratings: { ...p.ratings },
        fragility: fragility(l, p),
        ...(p.abilities?.length && { abilities: p.abilities.map((a) => ({ ...a })) }),
        // A goalie who sat out yesterday is rested whatever the club did.
        freshness:
          p.position !== "G"
            ? rest
            : (startedYesterday(l, club.id, id, date) ? rest - 6 : 100) -
              strain(l, club.id, id, date),
      };
    }),
    lines: structuredClone(lines),
    // A career from before the faceoff plays leaves them to the assistant.
    tactics: { ...defaultTactics, ...club.tactics },
    matching: structuredClone(club.matching),
    instructions: structuredClone(club.instructions),
    ...(club.iceTime && { iceTime: structuredClone(club.iceTime) }),
    staff: benchStaff(l, club.id),
    chemistry: chemistry(club, lines),
  };
}
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** Who starts the game, as things are now. Null when the club cannot dress a lineup. */
export function goalieFor(l: League, clubId: string, game: Game) {
  const club = clubOf(l, clubId),
    { lines } = repairLines(l, club);
  return lines && startFor(l, club, game, lines.goalies);
}
export function setupFor(l: League, game: Game): MatchSetup {
  const [home, away] = [game.home, game.away].map((id) =>
    sheetFor(
      l,
      l.clubs.find((c) => c.id === id)!,
      game.date,
    ),
  );
  for (const sheet of [home, away])
    if (
      startFor(l, clubOf(l, sheet.clubId), game, sheet.lines.goalies).id !== sheet.lines.goalies[0]
    )
      sheet.lines.goalies.reverse();
  return {
    matchId: game.id,
    seed: (l.config.seed ^ hash(l.season + game.id)) >>> 0,
    teams: [home, away],
    rules: { playoff: !!game.series, injuries: l.config.injuries, ...overtimeSetup(l.config) },
  };
}
