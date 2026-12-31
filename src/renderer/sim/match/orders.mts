/**
 * What the bench can do from beside the ice, and what the game has shown so far. It turns buttons into
 * commands and counts what the engine reported. It never works out what a command will do.
 */
import {
  sideIndex,
  unitLabel,
  type Command,
  type GameState,
  type Instruction,
  type MatchEvent,
  type MatchSetup,
  type Receipt,
  type Side,
  type Tactics,
  type TeamSheet,
} from "../engine/contract.mts";
import { isShot } from "../analytics/derive.mts";

export const tacticNames: Record<keyof Tactics, string> = {
  forecheck: "Forecheck",
  neutralZone: "Neutral zone",
  coverage: "Defensive coverage",
  offence: "Offensive zone",
  breakout: "Breakout",
  entry: "Zone entry",
  shooting: "Shooting",
  powerPlay: "Power play",
  penaltyKill: "Penalty kill",
  emptyNet: "Pulling the goalie",
  drawAttack: "Faceoff won, attacking zone",
  drawNeutral: "Faceoff won, neutral zone",
  drawOwn: "Faceoff won, own zone",
};
export const nth = (i: number) => ["first", "second", "third", "fourth"][i] ?? String(i + 1);
const last = (name = "") => name.split(" ").slice(1).join(" ") || name;
const nameIn = (setup: MatchSetup, id: string) =>
  last(setup.teams.flatMap((t) => t.players).find((p) => p.id === id)?.name);

/** The sheet as it is once the engine has the command. Net and timeout are not on it. */
export function put(sheet: TeamSheet, c: Command): TeamSheet {
  switch (c.type) {
    case "tactics":
      return { ...sheet, tactics: { ...sheet.tactics, ...c.tactics } };
    case "lines":
      return { ...sheet, lines: structuredClone(c.lines) };
    case "matching":
      return { ...sheet, matching: c.rules };
    case "instruction":
      return {
        ...sheet,
        instructions: { ...sheet.instructions, [c.playerId]: c.instruction },
      };
    default:
      return sheet;
  }
}
/** The club's sheet after every change so far. Receipts come newest first. */
export const sheetNow = (setup: MatchSetup, side: Side, receipts: Receipt[]) =>
  receipts
    .filter((r) => r.side === side && r.status === "accepted")
    .reduceRight((s, r) => put(s, r.command), setup.teams[sideIndex(side)]);
/** Adds a change to those waiting. A second one for the same thing takes the place of the first. */
export function collect(list: Command[], c: Command): Command[] {
  const same = (x: Command) =>
    x.type === c.type &&
    (x.type !== "instruction" || (c.type === "instruction" && x.playerId === c.playerId));
  const old = list.find(same);
  const next =
    old?.type === "tactics" && c.type === "tactics"
      ? { ...c, tactics: { ...old.tactics, ...c.tactics } }
      : c;
  return old ? list.map((x) => (x === old ? next : x)) : [...list, next];
}
const settings = (t: Partial<Tactics>) =>
  Object.entries(t)
    .map(([k, v]) => `${tacticNames[k as keyof Tactics]}: ${v}`)
    .join(", ");
/** A change in words. Several for the same line of players become one entry. */
export function say(commands: Command[], setup: MatchSetup): string {
  const out: string[] = [];
  const all = commands.filter((c) => c.type === "instruction");
  // Only ice time at even strength, as the quick changes send it: say how much, and for how many.
  const time = all.filter((c) => Object.keys(c.instruction).join() === "evenStrength");
  const told = all.length > 1 ? all.filter((c) => !time.includes(c)) : all;
  if (told !== all && time.length)
    out.push(
      "Even-strength time: " +
        [...new Set(time.map((c) => c.instruction.evenStrength))]
          .map((v) => {
            const n = time.filter((c) => c.instruction.evenStrength === v).length;
            return `${v} for ${n} ${n > 1 ? "players" : "player"}`;
          })
          .join(", "),
    );
  if (told.length)
    out.push(
      told.length > 1
        ? `Instructions for ${told.length} players`
        : `Instructions for ${nameIn(setup, told[0].playerId)}`,
    );
  for (const c of commands)
    if (c.type === "tactics") out.push(settings(c.tactics));
    else if (c.type === "lines") out.push("New lines");
    else if (c.type === "next-unit")
      out.push(c.request ? unitLabel(c.request) : "Cancel next change");
    else if (c.type === "matching") out.push("Line matching");
    else if (c.type === "goalie") out.push(`${nameIn(setup, c.playerId)} in goal`);
    else if (c.type === "empty-net") out.push(c.pulled ? "Pull the goalie" : "Goalie back in");
    else if (c.type === "timeout") out.push("Timeout");
  return out.join(". ");
}

export type Quick = {
  id: string;
  title: string;
  /** The real settings it changes */
  detail: string;
  /** Already so. Pressing it again goes back to the plan from before the game. */
  on: boolean;
  /** So since before the game: there is nothing to go back to */
  fixed?: boolean;
  commands: Command[];
};
const plans: [id: string, title: string, tactics: Partial<Tactics>][] = [
  ["press", "More pressure", { forecheck: "2-1-2", neutralZone: "Aggressive gap" }],
  ["ease", "Less pressure", { forecheck: "1-1-3", neutralZone: "1-2-2 trap" }],
  ["protect", "Protect the lead", { forecheck: "1-1-3", coverage: "Collapse" }],
  ["push", "Push for a goal", { forecheck: "2-1-2", entry: "Carry in", shooting: "Shoot more" }],
];
const pick = (t: Tactics, keys: string[]) =>
  Object.fromEntries(keys.map((k) => [k, t[k as keyof Tactics]])) as Partial<Tactics>;
/** Even-strength time for a group, or back to the plan. The rest of each player's instructions stay. */
const time = (
  sheet: TeamSheet,
  ids: string[],
  v: Instruction["evenStrength"] | TeamSheet,
): Command[] =>
  ids.map((playerId) => ({
    type: "instruction",
    playerId,
    instruction: {
      ...sheet.instructions[playerId],
      evenStrength:
        typeof v === "object" ? (v.instructions[playerId]?.evenStrength ?? "Team default") : v,
    },
  }));
const has = (sheet: TeamSheet, ids: string[], v: string) =>
  ids.every((id) => (sheet.instructions[id]?.evenStrength ?? "Team default") === v);
export const energyOf = (state: GameState, ids: string[]) =>
  state.energy ? ids.reduce((n, id) => n + (state.energy![id] ?? 100), 0) / ids.length : null;
/** Of the forward lines on the bench, the one with the least energy. Null when the engine has no energy. */
export function tired(sheet: TeamSheet, state: GameState, side: Side) {
  const u = state.units[sideIndex(side)];
  if (!state.energy) return null;
  return sheet.lines.forwards
    .map((ids, i) => ({ i, energy: energyOf(state, ids)! }))
    .filter((x) => u.special || x.i !== u.forwards)
    .sort((a, b) => a.energy - b.energy)[0];
}
export function restLine(plan: TeamSheet, sheet: TeamSheet, i: number): Quick {
  const ids = sheet.lines.forwards[i],
    on = has(sheet, ids, "Less");
  return {
    id: "rest-" + i,
    title: `Rest line ${i + 1}`,
    detail: "Even-strength time: Less for its three forwards",
    on,
    fixed: on && has(plan, ids, "Less"),
    commands: time(sheet, ids, on ? plan : "Less"),
  };
}
/** Sends one of our lines whenever theirs is out. An earlier rule for that line goes. */
export function matchup(sheet: TeamSheet, theirs: number, ours: number | null): Quick {
  const rest = sheet.matching.filter((r) => r.unit !== "forwards" || r.theirs !== theirs);
  const rule = sheet.matching.find((r) => r.unit === "forwards" && r.theirs === theirs);
  return {
    id: "match-" + theirs,
    title:
      ours === null
        ? `No match for their line ${theirs + 1}`
        : `Line ${ours + 1} against their line ${theirs + 1}`,
    detail: "Matchups",
    on: (rule?.ours ?? null) === ours,
    commands: [
      {
        type: "matching",
        rules: ours === null ? rest : [...rest, { unit: "forwards" as const, theirs, ours }],
      },
    ],
  };
}
/** The buttons beside the ice. The plan is the sheet from before the game. */
export function quickChanges(
  setup: MatchSetup,
  side: Side,
  sheet: TeamSheet,
  net: { empty: boolean; goalie: string },
): Quick[] {
  const plan = setup.teams[sideIndex(side)];
  const out: Quick[] = plans.map(([id, title, t]) => {
    const keys = Object.keys(t);
    const on = keys.every((k) => sheet.tactics[k as keyof Tactics] === t[k as keyof Tactics]);
    const back = pick(plan.tactics, keys);
    return {
      id,
      title,
      detail: settings(t),
      on,
      fixed: on && keys.every((k) => back[k as keyof Tactics] === t[k as keyof Tactics]),
      commands: [{ type: "tactics", tactics: on ? back : t }],
    };
  });
  const { forwards } = sheet.lines,
    low = forwards.at(-1)!,
    top = forwards[0];
  const short = has(sheet, low, "Less") && has(sheet, top, "More");
  out.push({
    id: "short",
    title: "Shorten the bench",
    detail: `Even-strength time: More for line 1, Less for line ${forwards.length}`,
    on: short,
    fixed: short && has(plan, low, "Less") && has(plan, top, "More"),
    commands: [
      ...time(sheet, top, short ? plan : "More"),
      ...time(sheet, low, short ? plan : "Less"),
    ],
  });
  out.push({
    id: "net",
    title: net.empty ? "Goalie back in" : "Pull the goalie",
    detail: net.empty ? "Empty net: off" : "Empty net: on, with an extra skater",
    on: net.empty,
    commands: [{ type: "empty-net", pulled: !net.empty }],
  });
  const next = sheet.players.find((p) => p.position === "G" && p.id !== net.goalie);
  if (next)
    out.push({
      id: "goalie",
      title: "Change the goalie",
      detail: `In goal: ${last(next.name)}`,
      on: false,
      commands: [{ type: "goalie", playerId: next.id }],
    });
  return out;
}

/** Who is in goal and what is left, with changes made while the game stands still */
export function netNow(receipts: Receipt[], side: Side, state: GameState) {
  const i = sideIndex(side);
  // While the game is paused its state is from before a change made at this moment.
  const now = receipts.filter(
    (r) => r.side === side && r.status === "accepted" && r.at >= state.t - 1e-6,
  );
  const net = now.map((r) => r.command).find((c) => c.type === "empty-net");
  const swap = now
    .filter((r) => r.applies === "immediately")
    .map((r) => r.command)
    .find((c) => c.type === "goalie");
  return {
    empty: net ? net.pulled : state.netEmpty[i],
    goalie: swap ? swap.playerId : state.goalies[i],
    timeouts: now.some((r) => r.command.type === "timeout") ? 0 : state.timeouts[i],
  };
}

/** A chance is a shot the engine expects to go in at least one time in ten. */
export const CHANCE = 0.1;
export const isChance = (e: MatchEvent) =>
  isShot(e) && (e.type === "goal" || (e.xg ?? 0) >= CHANCE);

/** Lines come back to more than this between shifts in most games. */
const WORN = 45;
export type Tip = {
  id: string;
  /** Only what the game has shown up to now */
  text: string;
  change: Quick;
  weight: number;
};
type Look = {
  setup: MatchSetup;
  side: Side;
  sheet: TeamSheet;
  state: GameState;
  /** Up to the moment on screen, oldest first */
  events: MatchEvent[];
  /** Everyone on the ice at a moment that has been seen */
  onIce: (t: number) => string[];
  quick: Quick[];
};
/** Which unit is out: all of a pair, and two of a line, because one of the three may be changing. */
const together = (unit: string[], ids: string[]) =>
  unit.filter((id) => ids.includes(id)).length >= Math.min(2, unit.length);
export const unitOn = (units: string[][], ids: string[]) =>
  units.findIndex((u) => together(u, ids));
const times = (n: number) =>
  ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][n] ?? String(n);
const clockText = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** What the numbers show, most pressing first. Every sentence counts something that has happened. */
export function tips({ setup, side, sheet, state, events, onIce, quick }: Look): Tip[] {
  const i = sideIndex(side),
    foe = setup.teams[1 - i],
    out: Tip[] = [];
  const by = (id: string) => quick.find((q) => q.id === id)!;
  const add = (id: string, text: string, change: Quick | undefined, weight: number) => {
    // Nothing to suggest when it is already so.
    if (change && !change.on) out.push({ id, text, change, weight });
  };
  const us = state.teams[i],
    them = state.teams[1 - i],
    diff = us.score - them.score;

  const even = events.filter(
    (e) => e.side && e.side !== side && isChance(e) && e.strength === "5v5",
  );
  // During a change two lines can both have two skaters out. Count each qualifying
  // line once per chance, without giving the earlier line priority.
  const faced = even.map((e) => onIce(e.t));
  const theirs = foe.lines.forwards
    .map((line, k) => ({ k, list: faced.filter((ids) => together(line, ids)) }))
    .sort((a, b) => b.list.length - a.list.length)[0];
  if (even.length >= 5 && theirs.list.length >= 3 && theirs.list.length >= even.length * 0.45) {
    const count = (unit: string[]) => theirs.list.filter((ids) => together(unit, ids)).length;
    const pairs = sheet.lines.defence.map(count),
      worst = pairs.indexOf(Math.max(...pairs));
    const lines = sheet.lines.forwards.slice(0, 3).map(count);
    // Of the first three lines, the one that was out for the fewest.
    const send = lines.indexOf(Math.min(...lines));
    add(
      "line-" + theirs.k,
      `Their ${nth(theirs.k)} line was on the ice for ${times(theirs.list.length)} of their ${times(even.length)} chances at five on five.` +
        (pairs[worst] >= 2
          ? ` Your ${nth(worst)} pair was out for ${times(pairs[worst])} of them, your ${nth(send)} line for ${times(lines[send])}.`
          : ` Your ${nth(send)} line was out for ${times(lines[send])} of them.`),
      matchup(sheet, theirs.k, send),
      60 + theirs.list.length,
    );
  }

  const worn = tired(sheet, state, side);
  if (worn && worn.energy < WORN)
    add(
      "tired-" + worn.i,
      `Your ${nth(worn.i)} line is down to ${Math.round(worn.energy)} energy while it rests on the bench.`,
      restLine(setup.teams[i], sheet, worn.i),
      45 + (WORN - worn.energy) / 2,
    );

  const left = state.clock;
  if (state.period === 3 && left < 900 && left > 0 && !state.netEmpty[i]) {
    if (diff < 0 && diff >= -3)
      add(
        "trail",
        `You trail by ${times(-diff)} with ${clockText(left)} left in the third period.`,
        diff === -1 && left < 90 ? by("net") : by("push"),
        left < 90 ? 95 : 70,
      );
    if (diff > 0 && diff < 3 && left < 600)
      add(
        "lead",
        `You lead by ${times(diff)} with ${clockText(left)} left in the third period.`,
        by("protect"),
        68,
      );
  }

  const shots = events.filter(
    (e) => e.side && isShot(e) && (e.outcome === "saved" || e.outcome === "goal"),
  );
  const recent = shots.slice(-12),
    their = recent.filter((e) => e.side !== side).length;
  if (recent.length === 12 && their >= 9)
    add(
      "shots",
      `They have ${times(their)} of the last 12 shots on goal.`,
      by("press"),
      40 + their,
    );

  // Home attacks toward positive x in odd periods.
  const lost = events.filter(
    (e) =>
      e.type === "takeaway" &&
      e.side &&
      e.side !== side &&
      e.period === state.period &&
      (e.x ?? 0) * (e.period % 2 ? 1 : -1) * (i ? -1 : 1) < -25,
  ).length;
  if (lost >= 3) {
    const on = sheet.tactics.breakout === "Up the boards";
    add(
      "breakout",
      `They have taken the puck from you in your own zone ${times(lost)} times this period.`,
      {
        id: "boards",
        title: "Break out up the boards",
        detail: settings({ breakout: "Up the boards" }),
        on,
        commands: [{ type: "tactics", tactics: { breakout: "Up the boards" } }],
      },
      45 + lost,
    );
  }

  const goalie = sheet.players.find((p) => p.id === state.goalies[i]),
    line = goalie && state.players[goalie.id];
  if (line && line.sa >= 12 && (line.sa - line.ga) / line.sa < 0.83)
    add(
      "goalie",
      `${last(goalie.name)} has stopped ${line.sa - line.ga} of ${line.sa} shots.`,
      by("goalie"),
      55,
    );
  return out.sort((a, b) => b.weight - a.weight);
}

/** Seconds of play up to a moment */
export function played(setup: MatchSetup, period: number, clock: number) {
  const over = setup.rules.playoff ? 1200 : 300;
  return period <= 3
    ? (period - 1) * 1200 + (1200 - clock)
    : 3600 + (period - 4) * over + Math.max(0, over - clock);
}
export type Pair = [home: number, away: number];
export type Stretch = {
  seconds: number;
  shots: Pair;
  chances: Pair;
  xg: Pair | null;
  /** Seconds with the puck in the attacking zone */
  zone: Pair;
  faceoffs: Pair;
};
/** What happened between two moments. No first state means from the opening faceoff. */
export function stretch(
  setup: MatchSetup,
  events: MatchEvent[],
  from: GameState | null,
  to: GameState,
): Stretch {
  const two = (f: (i: 0 | 1) => number): Pair => [f(0), f(1)];
  const grew = (k: "shots" | "zone" | "fow") =>
    two((i) => Math.max(0, to.teams[i][k] - (from?.teams[i][k] ?? 0)));
  return {
    seconds: Math.max(
      0,
      played(setup, to.period, to.clock) - (from ? played(setup, from.period, from.clock) : 0),
    ),
    shots: grew("shots"),
    chances: two(
      (i) =>
        events.filter(
          (e) =>
            e.side === (i ? "away" : "home") && e.t > (from?.t ?? -1) && e.t <= to.t && isChance(e),
        ).length,
    ),
    xg: to.teams.some((t) => t.xg === null)
      ? null
      : two((i) => Math.max(0, to.teams[i].xg! - (from?.teams[i].xg ?? 0))),
    zone: grew("zone"),
    faceoffs: grew("fow"),
  };
}
/** Changes sent at one moment belong together. Newest first, like the receipts. */
export function changesOf(receipts: Receipt[], side: Side) {
  const out: { at: number; period: number; clock: number; receipts: Receipt[] }[] = [];
  for (const r of receipts) {
    if (r.side !== side) continue;
    const same = out.find((c) => Math.abs(c.at - r.at) < 1e-6);
    if (same) same.receipts.unshift(r);
    else out.push({ at: r.at, period: r.period, clock: r.clock, receipts: [r] });
  }
  return out;
}
