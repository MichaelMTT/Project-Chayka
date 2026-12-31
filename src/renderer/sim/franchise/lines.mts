import { roles, roleRatings } from "../../engine/systems.mts";
import { planGames } from "./plans.mts";
import type { PlayerSheet } from "../engine/contract.mts";
export function trainingRole(p: Player): PlayerSheet["familiarity"] {
  const project = p.plan?.learning;
  if (
    !project ||
    !p.clubId ||
    p.plan?.clubId !== p.clubId ||
    !Number.isSafeInteger(project.games) ||
    p.alternate ||
    p.position === "G" ||
    !(p.status === "club" || p.status === "minors") ||
    project.games < planGames
  )
    return;
  return { slot: project.slot, tier: project.games >= 3 * planGames ? 2 : 1 };
}
import { completeUnits, deployments, shortKeys, shortUnits } from "./unitLines.mts";
import { atPosition } from "./positions.mts";
import { lineLockStatus, storeLocks } from "./lineLocks.mts";
export { lineLockStatus, setLineLock, type LineSlot } from "./lineLocks.mts";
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
} from "./core.mts";
import { overtimeSetup } from "./eras.mts";
import { startFor, strain } from "./goalies.mts";
import { backText } from "./medical.mts";
import { fragility } from "./injuries.mts";
import { iceShares, minutesOf } from "../../engine/minutes.mts";
import { minutesPromised, promisesNow } from "./promises.mts";
import type { Club, Game, League, Player, PromiseKind, LineLock } from "./types.mts";

export const slots = {
  forwards: ["LW", "C", "RW"] as Position[],
  defence: ["LD", "RD"] as Position[],
};
/** Overall in a spot, with a cost for playing away from the listed position. */
export function fit(p: Player, slot: Position) {
  if (p.position === slot) return overall(p);
  if (p.alternate === slot) return overallAs(p.ratings, slot);
  if ((p.position === "G") !== (slot === "G")) return 0;
  return overallAs(
    roleRatings(
      {
        position: p.position,
        alternate: p.alternate,
        ratings: p.ratings,
        familiarity: trainingRole(p),
      },
      roles.indexOf(slot),
    ),
    slot,
  );
}
// Preserve the coach’s existing preference for reliable cover in automatic selections.
// Once a trainee earns partial credit use the effective grade for that assignment.
function deploymentScore(p: Player, slot: Position) {
  if (p.position === slot) return overall(p);
  if (p.alternate === slot) return overallAs(p.ratings, slot);
  if ((p.position === "G") !== (slot === "G")) return 0;
  if (trainingRole(p)?.slot === slot) return fit(p, slot);
  const a = group(p.position),
    b = group(slot);
  return overallAs(p.ratings, slot) - (a === b ? 1 : (a === "D") !== (b === "D") ? 14 : 3);
}
// The centre rating already includes faceoffs. Penalize a weak draw by three points per
// ten below that rating. Being able to take draws alone never promotes a fourth-liner.
function selection(p: Player, slot: Position) {
  const rating = deploymentScore(p, slot);
  if (slot !== "C" || rating <= 0) return rating;
  const short = Math.max(0, rating - p.ratings.faceoffs);
  return Math.max(1, rating - 0.3 * short - Number(p.position !== "C"));
}
/** Forwards at forward, defensemen on defence and goalies in net */
const sameSide = (p: Player, slot: Position) =>
  deploymentScore(p, slot) > 0 && (group(p.position) === "D") === (group(slot) === "D");
const attack = (p: Player) => p.ratings.shooting + p.ratings.passing + p.ratings.puck;
const guard = (p: Player) => p.ratings.defence * 1.6 + p.ratings.skating + p.ratings.physical * 0.4;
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
  const wing = (pos: Position, exclude: string[]) =>
    f.find((id) => !exclude.includes(id) && atPosition(known.get(id)!, pos)) ??
    f.find((id) => !exclude.includes(id))!;
  const left = wing("LW", [centre]),
    right = wing("RW", [centre, left]);
  const [extra, net] = f.filter((id) => ![left, centre, right].includes(id));
  return [left, centre, right, by(lines.defence.flat())[0], net, extra];
}
/** Lines from the best available players. Null when the club cannot dress a team. */
export function autoLines(players: Player[]): Lines | null {
  return selectLines(players, []);
}
type Preference = (p: Player, slot: Position) => number;
function selectLines(players: Player[], locks: LineLock[], preference?: Preference): Lines | null {
  const pinned = locks.map((s) => ({ ...s, p: players.find((p) => p.id === s.playerId)! }));
  const left = new Set(players);
  for (const { p } of pinned) left.delete(p);
  const score = (p: Player, slot: Position) => selection(p, slot) + (preference?.(p, slot) ?? 0);
  const take = (slot: Position, anyone = false) => {
    let best: Player | undefined;
    let high = -Infinity;
    for (const p of left) {
      if (anyone ? deploymentScore(p, slot) <= 0 : !sameSide(p, slot)) continue;
      const value = score(p, slot);
      if (value > high) {
        best = p;
        high = value;
      }
    }
    if (best) left.delete(best);
    return best;
  };
  const goalies = [take("G"), take("G")];
  const forwards = Array.from({ length: 4 }, () => [] as (Player | undefined)[]);
  const defence = Array.from({ length: 3 }, () => [] as (Player | undefined)[]);
  for (const { unit, row, slot, p } of pinned)
    (unit === "forwards" ? forwards : defence)[row][slot] = p;
  // Match every possible listed spot before using out-of-position cover. A dual-position
  // player can move if someone else can fill their original spot. Never displace a lock.
  type Vacancy = { row: (Player | undefined)[]; i: number; role: Position };
  const openings: Vacancy[] = [];
  for (const i of [1, 0, 2])
    for (const row of forwards) if (!row[i]) openings.push({ row, i, role: slots.forwards[i] });
  for (const row of defence)
    slots.defence.forEach((role, i) => {
      if (!row[i]) openings.push({ row, i, role });
    });
  const assigned = new Map<Player, Vacancy>();
  const pools = new Map<Position, Player[]>();
  function match(spot: Vacancy, visited: Set<Player>): boolean {
    const { role } = spot;
    let pool = pools.get(role);
    if (!pool) {
      pool = [...left]
        .filter((p) => sameSide(p, role) && atPosition(p, role))
        .sort((a, b) => score(b, role) - score(a, role));
      pools.set(role, pool);
    }
    const free = pool.find((p) => !assigned.has(p));
    if (free) {
      assigned.set(free, spot);
      return true;
    }
    // Another opening with the same role has the identical candidate pool.
    for (const p of pool) {
      const prior = assigned.get(p)!;
      if (prior.role === role || visited.has(p)) continue;
      visited.add(p);
      if (match(prior, visited)) {
        assigned.set(p, spot);
        return true;
      }
    }
    return false;
  }
  for (const spot of openings) match(spot, new Set());
  // Re-rank after an alternate reassignment so a depth substitute cannot jump a line.
  for (const [role, pool] of pools) {
    const active = pool.filter((p) => assigned.get(p)?.role === role);
    for (const spot of openings) {
      if (spot.role !== role) continue;
      const p = active.shift();
      if (!p) break;
      spot.row[spot.i] = p;
      left.delete(p);
    }
  }
  for (const { row, i, role } of openings) row[i] ??= take(role);
  // Only spots their own kind cannot fill go to somebody from the other side, after both are set.
  // Otherwise the best defenseman would play on the fourth line.
  for (const line of forwards) slots.forwards.forEach((s, i) => (line[i] ??= take(s, true)));
  for (const pair of defence) slots.defence.forEach((s, i) => (pair[i] ??= take(s, true)));
  if ([...goalies, ...forwards.flat(), ...defence.flat()].some((p) => !p)) return null;
  const f = forwards.flat() as Player[],
    d = defence.flat() as Player[];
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
  return completeUnits({ ...lines, extra: extraUnit(lines, players) });
}
/** How much a spot on each line and pair counts when somebody has to make room */
const weight = { forwards: [1, 0.9, 0.8, 0.65], defence: [1, 0.85, 0.7] } as const;
/** Room over the promised minutes, because a game with many penalties gives less */
const spareMinutes = 0.5;
/**
 * Puts everyone where the user promised, with as few changes as possible and the least loss. A player
 * who was promised the same is never moved out for it.
 */
function keepPromises(l: League, club: Club, from: Lines, ready: Player[]): Lines {
  const known = new Map(ready.map((p) => [p.id, p]));
  const vowed = promisesNow(l).filter((p) => known.has(p.id));
  if (!vowed.length) return from;
  const lines = structuredClone(from);
  const has = (kind: PromiseKind) => vowed.filter((p) => p.promise!.kind === kind);
  const isD = (p: Player) => group(p.position) === "D";
  const ids = (list: Player[]) => new Set(list.map((p) => p.id));
  const locked = new Set(club.lineLocks?.map((s) => s.playerId));
  const top = ids([...has("line"), ...has("minutes")]);
  /** Moves a player to one of the first lines or pairs, unless everyone there was promised it too */
  const raise = (p: Player, units: number, fixed: Set<string>) => {
    const key = isD(p) ? "defence" : "forwards",
      rows = lines[key] as string[][],
      spots = slots[key];
    if (locked.has(p.id) || rows.slice(0, units).some((u) => u.includes(p.id))) return;
    const at = rows.findIndex((u) => u.includes(p.id)),
      col = at < 0 ? -1 : rows[at].indexOf(p.id);
    let best: { row: number; i: number; value: number } | undefined;
    for (let row = 0; row < units; row++)
      spots.forEach((slot, i) => {
        const other = known.get(rows[row][i])!;
        if (locked.has(other.id) || fixed.has(other.id)) return;
        const value =
          // Prefer like-for-like promise changes, including the displaced player's new job.
          1000 * (Number(atPosition(p, slot)) + Number(at >= 0 && atPosition(other, spots[col]))) +
          weight[key][row] * (deploymentScore(p, slot) - deploymentScore(other, slot)) +
          (at < 0
            ? 0
            : weight[key][at] *
              (deploymentScore(other, spots[col]) - deploymentScore(p, spots[col])));
        if (!best || value > best.value) best = { row, i, value };
      });
    if (!best) return;
    let out = rows[best.row][best.i];
    rows[best.row][best.i] = p.id;
    // Whoever makes room drops one line and not to the bottom, and so on down.
    const down = at < 0 ? best.i : col,
      stay = at < 0 ? ids(vowed) : top;
    for (let row = best.row + 1; row < (at < 0 ? rows.length : at); row++) {
      const other = rows[row][down],
        better =
          deploymentScore(known.get(out)!, spots[down]) >
            deploymentScore(known.get(other)!, spots[down]) || stay.has(out);
      if (locked.has(other) || stay.has(other) || !better) continue;
      rows[row][down] = out;
      out = other;
    }
    if (at >= 0) rows[at][col] = out;
    // Someone who no longer dresses leaves the special teams as well.
    else for (const u of deployments(lines)) if (u.includes(out)) u[u.indexOf(out)] = p.id;
  };
  /** Gives a dressed player a spot on a special team, the weakest one that is free, second unit first */
  const special = (p: Player, key: "powerPlay" | "penaltyKill", fixed: Set<string>) => {
    const units = lines[key],
      rate = key === "powerPlay" ? attack : guard;
    if (!dresses(p) || units.some((u) => u.includes(p.id))) return;
    const spots = key === "powerPlay" ? (isD(p) ? [0] : [1, 2, 3, 4]) : isD(p) ? [2, 3] : [0, 1];
    for (const u of [...units].reverse()) {
      const free = spots
        .filter((i) => !fixed.has(u[i]))
        .sort((a, b) => rate(known.get(u[a])!) - rate(known.get(u[b])!));
      if (!free.length) continue;
      u[free[0]] = p.id;
      return;
    }
  };
  const dresses = (p: Player) => [...lines.forwards.flat(), ...lines.defence.flat()].includes(p.id);
  const onLine = has("line"),
    onIce = has("minutes"),
    power = has("powerPlay"),
    kill = has("penaltyKill");
  for (const p of onLine) raise(p, isD(p) ? 1 : 2, ids(onLine));
  // A special team needs a spot in the lineup first.
  for (const p of [...power, ...kill]) if (!dresses(p)) raise(p, isD(p) ? 3 : 4, ids(vowed));
  for (const p of power) special(p, "powerPlay", ids(power));
  for (const p of kill) special(p, "penaltyKill", ids(kill));
  for (const p of onIce) {
    const enough = () =>
      dresses(p) &&
      minutesOf(iceShares(lines, club.iceTime, club.instructions).get(p.id)!) >=
        minutesPromised[group(p.position)] + spareMinutes;
    // One step after the other, and no more than it takes.
    for (const step of [
      () => raise(p, isD(p) ? 1 : 2, top),
      () => dresses(p) && special(p, "powerPlay", ids([...power, ...onIce])),
      () => raise(p, 1, top),
      () => dresses(p) && special(p, "penaltyKill", ids([...kill, ...onIce])),
    ])
      if (!enough()) step();
  }
  for (const p of has("starts"))
    if (!lines.goalies.includes(p.id)) {
      const i = [1, 0].find((k) => known.get(lines.goalies[k])!.promise?.kind !== "starts");
      if (i !== undefined) lines.goalies[i] = p.id;
    }
  return { ...lines, extra: extraUnit(lines, ready) };
}
/** The assistant's lines for a club: the best players, and for the user what was promised to them */
export function bestLines(l: League, club: Club, preference?: Preference): Lines | null {
  const ready = roster(l, club.id).filter((p) => available(l, p));
  const locks = club.id === l.user ? lineLockStatus(l, club).filter((s) => !s.reason) : [];
  const lines = selectLines(ready, locks, preference);
  return lines && club.id === l.user ? keepPromises(l, club, lines, ready) : lines;
}
/** Points a player who sits out has to be better by before the user hears about it */
const clearlyBetter = 3;
/**
 * Healthy players who sit out although somebody clearly weaker plays. Saved lines are never
 * rearranged, so this is how the user finds out. Nobody is named whom Best lines would leave out too.
 */
export function sittingOut(l: League, club: Club) {
  const { lines } = repairLines(l, club),
    best = club.lines && lines && bestLines(l, club);
  if (!best) return [];
  const all = (x: Lines) => [...x.forwards.flat(), ...x.defence.flat(), ...x.goalies];
  const plays = new Set(all(lines)),
    wanted = new Set(all(best)),
    kept = new Set(promisesNow(l).map((p) => p.id));
  const spots = [
    ...lines.forwards.flatMap((u, k) =>
      u.map((id, i) => ({ id, slot: slots.forwards[i], place: `line ${k + 1}` })),
    ),
    ...lines.defence.flatMap((u, k) =>
      u.map((id, i) => ({ id, slot: slots.defence[i], place: `pair ${k + 1}` })),
    ),
    ...lines.goalies.map((id, i) => ({
      id,
      slot: "G" as Position,
      place: i ? "as the backup" : "as the starter",
    })),
  ].filter((s) => !kept.has(s.id));
  const out: { player: Player; now: number; over: Player; is: number; place: string }[] = [];
  const waiting = roster(l, club.id)
    .filter((p) => available(l, p) && !plays.has(p.id) && wanted.has(p.id))
    .sort((a, b) => overall(b) - overall(a));
  for (const player of waiting) {
    const gain = (s: (typeof spots)[number]) => fit(player, s.slot) - fit(l.players[s.id], s.slot);
    const at = spots.sort((a, b) => gain(b) - gain(a))[0];
    if (!at || gain(at) < clearlyBetter) continue;
    // Two players who sit out are not compared with the same one.
    spots.shift();
    const over = l.players[at.id];
    out.push({
      player,
      now: Math.round(fit(player, at.slot)),
      over,
      is: Math.round(fit(over, at.slot)),
      place: at.slot === "G" ? at.place : `at ${at.slot} on ${at.place}`,
    });
  }
  return out;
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
        `${spot}: ${p.name} is ${p.clubId !== clubId ? "no longer with the club. Choose someone else" : l.level ? "with the NHL club. Send the player down first" : "not on the roster. Call the player up first"}.`,
      );
    else if (onWaivers(l, p)) out.push(`${spot}: ${p.name} is on waivers. Choose someone else.`);
    else if (!healthy(l, p))
      out.push(
        `${spot}: ${p.name} is hurt until cleared. Expected back ${backText(l, p)}. Choose someone else.`,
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
    ...shortKeys.map(
      (key) => [lines[key] ?? [], shortUnits[key].name, shortUnits[key].spots.length] as const,
    ),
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
/** Null delegates to Best lines on every sheet. Editing a spot saves an explicit lineup. */
export function setLines(l: League, lines: Lines | null): League {
  const wrong = lines === null ? [] : lineProblems(l, l.user, lines);
  if (wrong.length) throw Error(wrong.join(" "));
  const n = structuredClone(l);
  const c = clubOf(n, n.user);
  const saved = structuredClone(lines);
  if (saved && c.lineLocks?.length) {
    // Editing another slot during an absence must not turn cover into a permanent replacement.
    const shown = repairLines(l, clubOf(l, l.user)).lines;
    const kept = c.lineLocks.filter(({ unit, row, slot, playerId }) => {
      const id = saved[unit][row][slot];
      if (id === playerId) return true;
      if (id !== shown?.[unit][row][slot]) return false;
      // Save the same skater on every unit so a bench remains internally consistent.
      saved[unit][row][slot] = playerId;
      for (const u of deployments(saved)) {
        const i = u.indexOf(id);
        if (i >= 0) u[i] = playerId;
      }
      return true;
    });
    storeLocks(c, kept);
  }
  c.lines = saved;
  return n;
}
/** Somebody plays on the other side of the puck although enough of the right kind can play. */
function crossed(lines: Lines, ready: Player[]) {
  const back = new Set(ready.filter((p) => group(p.position) === "D").map((p) => p.id)),
    front = new Set(ready.filter((p) => p.position !== "G" && !back.has(p.id)).map((p) => p.id));
  return (
    (front.size >= 12 && lines.forwards.flat().some((id) => back.has(id))) ||
    (back.size >= 6 && lines.defence.flat().some((id) => front.has(id)))
  );
}
/** Keeps the saved lines and fills only the spots that no longer have a healthy player. */
export function repairLines(l: League, club: Club): { lines: Lines | null; changed: string[] } {
  if (!club.lines) return { lines: bestLines(l, club), changed: [] };
  const ready = roster(l, club.id).filter((p) => available(l, p));
  // Nobody looks after the saved lines of the other clubs, so those are made again.
  if (club.id !== l.user && crossed(club.lines, ready))
    return { lines: bestLines(l, club), changed: [] };
  const ok = new Map(ready.map((p) => [p.id, p]));
  // Special teams may only use skaters who are dressed, which checkLines does not look at.
  const inLineup = new Set([...club.lines.forwards.flat(), ...club.lines.defence.flat()]);
  // Lines saved before 0.4.0 have no unit for a pulled goalie, so the best one is added.
  const whole = (lines: Lines) =>
    completeUnits(lines.extra ? lines : { ...lines, extra: extraUnit(lines, ready) });
  if (
    !checkLines(club.lines, ok).length &&
    deployments(club.lines)
      .flat()
      .every((id) => inLineup.has(id))
  )
    return { lines: whole(club.lines), changed: [] };
  const lines = structuredClone(club.lines),
    changed: string[] = [];
  const used = new Set(
    [...lines.forwards.flat(), ...lines.defence.flat()].filter((id) => ok.has(id)),
  );
  const vowed = club.id === l.user ? promisesNow(l).filter((p) => ok.has(p.id)) : [];
  /** An open spot goes first to somebody it was promised to. */
  const promisedTo = (p: Player, slot: Position, kinds: PromiseKind[]) =>
    Number(
      vowed.includes(p) &&
        kinds.includes(p.promise!.kind) &&
        (group(p.position) === "D") === (group(slot) === "D"),
    );
  const fill = (
    unit: string[],
    i: number,
    slot: Position,
    taken: Set<string>,
    kinds: PromiseKind[] = [],
  ) => {
    if (ok.has(unit[i])) return true;
    const candidates = ready.filter((p) => !taken.has(p.id) && fit(p, slot) > 0);
    // A wing vacancy can precede a centre vacancy. Recheck after each replacement
    // because a promise may have taken precedence over the usual centre order.
    const openings =
      slot === "LW" || slot === "RW" ? lines.forwards.filter((line) => !ok.has(line[1])).length : 0;
    const reserved = new Set(
      openings
        ? candidates
            .filter((p) => sameSide(p, "C"))
            .sort((a, b) => selection(b, "C") - selection(a, "C"))
            .slice(0, openings)
            .filter((p) => p.position === "C" || p.alternate === "C")
        : [],
    );
    const best = candidates.sort(
      (a, b) =>
        promisedTo(b, slot, kinds) - promisedTo(a, slot, kinds) ||
        Number(sameSide(b, slot)) - Number(sameSide(a, slot)) ||
        Number(reserved.has(a)) - Number(reserved.has(b)) ||
        Number(atPosition(b, slot)) - Number(atPosition(a, slot)) ||
        selection(b, slot) - selection(a, slot),
    )[0];
    if (!best) return false;
    changed.push(best.id);
    taken.add(best.id);
    unit[i] = best.id;
    return true;
  };
  let good = true;
  const early: PromiseKind[] = ["line", "minutes"];
  lines.forwards.forEach((line, k) =>
    slots.forwards.forEach((s, i) => (good = fill(line, i, s, used, k < 2 ? early : []) && good)),
  );
  lines.defence.forEach((pair, k) =>
    slots.defence.forEach((s, i) => (good = fill(pair, i, s, used, k ? [] : early) && good)),
  );
  // The backup takes over from a starter who is out, and the recalled goalie sits on the bench.
  if (!ok.has(lines.goalies[0]) && ok.has(lines.goalies[1])) lines.goalies.reverse();
  const nets = new Set(lines.goalies.filter((id) => ok.has(id)));
  [0, 1].forEach((i) => (good = fill(lines.goalies, i, "G", nets, ["starts"]) && good));
  if (!good) return { lines: bestLines(l, club), changed: [] };
  // Special teams only use dressed skaters.
  const dressed = new Set([...lines.forwards.flat(), ...lines.defence.flat()]);
  const f = lines.forwards.flat(),
    d = lines.defence.flat();
  const patch = (
    unit: string[],
    defenders: (i: number) => boolean,
    kind?: PromiseKind,
    all: string[][] = [],
  ) => {
    unit.forEach((id, i) => {
      if (dressed.has(id)) return;
      const lock = club.lineLocks?.find((s) => s.playerId === id);
      const cover = lock && lines[lock.unit][lock.row][lock.slot];
      if (cover && !unit.includes(cover)) {
        unit[i] = cover;
        return;
      }
      const list = defenders(i) ? d : f;
      const first = list.filter(
        (x) => ok.get(x)?.promise?.kind === kind && kind && !all.some((u) => u.includes(x)),
      );
      unit[i] = [...first, ...list, ...(defenders(i) ? f : d)].find((x) => !unit.includes(x))!;
    });
  };
  lines.powerPlay.forEach((u) => patch(u, (i) => i === 0, "powerPlay", lines.powerPlay));
  lines.penaltyKill.forEach((u) => patch(u, (i) => i > 1, "penaltyKill", lines.penaltyKill));
  if (lines.extra) patch(lines.extra, (i) => i === 3);
  for (const key of shortKeys)
    lines[key]?.forEach((u) =>
      patch(u, (i) => ["LD", "RD", "D", "Point"].includes(shortUnits[key].spots[i])),
    );
  return checkLines(lines, ok).length
    ? { lines: bestLines(l, club), changed: [] }
    : { lines: whole(lines), changed };
}
export function sheetFor(l: League, club: Club, date = l.date): TeamSheet {
  const rest = freshness(l, club.id, date);
  const { lines } = repairLines(l, club);
  if (!lines)
    throw Error(`${clubName(club)} cannot dress 12 forwards, 6 defensemen and 2 goalies.`);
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
        ...(p.alternate && { alternate: p.alternate }),
        ...(trainingRole(p) && { familiarity: trainingRole(p) }),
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
    // The other benches answer what happens. The user's own bench does what the user says.
    ...(club.id !== l.user && { adapts: true }),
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
