import { sine, cosine } from "../../src/renderer/engine/stableMath.mts";
import {
  type AbilityKey,
  emptyStats,
  neutralStaff,
  sideIndex,
  type Batch,
  type BenchStaff,
  type EngineInfo,
  type Finish,
  type Frame,
  type GameState,
  type Instruction,
  type Lines,
  type TeamSheet,
  type MatchEvent,
  type MatchReport,
  type MatchRule,
  type UnitKey,
  type NextUnit,
  unitLabel,
  unitLabels,
  type MatchSetup,
  type PlayerSheet,
  type Side,
  type StatLine,
  type SlotSeconds,
  type PressureTrace,
  type Tactics,
  type TeamStat,
} from "../../src/renderer/sim/engine/contract.mts";
import {
  aroundGoal,
  slideAtGoal,
  board,
  Box,
  clamp,
  fourAside,
  gap,
  goalChance,
  lane,
  length,
  netView,
  planFor,
  random,
  skaters,
  type Moving,
  type Plan,
  type ShotType,
  type XY,
} from "../../src/renderer/engine/rules.mts";
import { played } from "../../src/renderer/engine/curve.mts";
import { asked, iceShares, unitShares, type Shares, type Situation } from "../../src/renderer/engine/minutes.mts";
import { cleanChance, drawZone, pickPlay, playSpot, type Play } from "../../src/renderer/engine/draws.mts";
import {
  answer,
  crowded,
  deepCheck,
  expected,
  fit,
  roleRatings,
  legs,
  readPass,
  readPowerPlay,
} from "../../src/renderer/engine/systems.mts";
import { attackSpot, defendSpot, drawSpot, leash, marks, type Read, type Spot } from "../../src/renderer/engine/shape.mts";

/**
 * Blue Line Live. Ten steps a second, in feet. Skaters accelerate, coast and get tired, the puck is
 * a separate object, and every statistic comes from something that happened on the ice.
 *
 * Decisions are probabilities shaped by ratings, pressure, position, tactics and fatigue. Their
 * weights are assumptions tuned against league totals. See docs/ENGINE_API.md.
 */
export const DT = 0.1;
const TICKS = 10;
const PERIOD = 1200 * TICKS;
const OVERTIME = 300 * TICKS;
const BENCH_Y = -41;
/** Where a skater goes over the boards: a place of their own along the club's bench. */
const gate = (i: number, slot: number) => (i ? 1 : -1) * [27, 17.5, 8, 22, 12.5, 17.5][slot];
const NET = 89;
/** How far ahead a checker's own speed counts, in seconds */
const AHEAD = 0.4;
/** Feet per second squared: easing into a place, and the same in the own zone */
const EASE = 17;
/** Share of the way to a new place the target moves each time */
const FOLLOW = 0.3;
const GLIDE = 0.8;
/** Ticks before the shape turns around after the puck changes hands */
const TURN_AFTER = 3;
/** Feet between two skaters who touch, and from which a check can land */
const BODY = 3.6;
const REACH = 3.9;
/** Corrections smaller than this many feet are not worth a stride */
const SMALL = 5;
/** Feet past the middle before the strong side changes */
const ACROSS = 6;
/** Feet from the place at which a skater stops easing and hurries */
const FAR = 18;
const FOLLOW_FAR = 0.65;
const HURRY = 0.95;
const CRUISE = 0.78;
const HURRY_GRIP = 18;
const SKATER_GRIP = 19;
/** Feet at which a skater without a job on the puck goes around another, and how firmly */
const NEAR = 7;
const ASIDE = 0.8;
const EASE_OWN = 18;
const FOLLOW_OWN = 0.5;
const SMALL_OWN = 3;

// A selective team still jumps on an open slot chance. Volume adds the most
// attempts from the perimeter, where waiting can produce a better look.
export function shotPreference(style: Team["tactics"]["shooting"], value: number) {
  const quality = clamp((value - 0.035) / 0.075, 0, 1);
  switch (style) {
    case "Work for the best chance":
      return -0.08 + 0.17 * quality;
    case "Selective":
      return -0.04 + 0.085 * quality;
    case "Shoot more":
      return 0.03 * (1 - quality);
    case "Shoot on sight":
      return 0.06 * (1 - quality);
    default:
      return 0;
  }
}
/** The chance that a shot at an empty net goes in, if nobody blocks it */
const openNet = (v: { distance: number; angle: number }) =>
  clamp(0.68 - v.distance / 190 - v.angle / 300, 0.06, 0.9);

/** Rating points an ability is worth in its own situation, by tier */
const GIFT = [0, 4, 7, 11];
export class Skater implements Moving {
  readonly id: string;
  readonly name: string;
  readonly sheet: PlayerSheet;
  readonly i: number;
  readonly goalie: boolean;
  readonly back: boolean;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  tx = 0;
  ty = 0;
  /** How hard the skater is moving to the target, 0 to 1 */
  effort = 1;
  slot = 0;
  // Match-local counters only. Keep state snapshots and rating calculations untouched.
  readonly slotTicks = {
    even: [0, 0, 0, 0, 0, 0, 0],
    pp: [0, 0, 0, 0, 0, 0, 0],
    pk: [0, 0, 0, 0, 0, 0, 0],
  };
  slotTime() {
    const seconds = (ticks: number[]) => ticks.map((n) => n / TICKS) as SlotSeconds;
    const { even, pp, pk } = this.slotTicks;
    return { even: seconds(even), pp: seconds(pp), pk: seconds(pk) };
  }
  energy: number;
  top: number;
  stat: StatLine = emptyStats();
  orders: Instruction = {};
  /** What is left of the ratings in a place this skater does not know */
  fit = 1;
  private assigned = -1;

  private effective: PlayerSheet["ratings"];
  assign(slot: number) {
    if (this.assigned === slot) return;
    this.assigned = slot;
    this.fit = fit(this.sheet.position, slot, this.sheet.alternate, this.sheet.familiarity);
    this.effective = roleRatings(this.sheet, slot);
  }
  /** Holding a place in the club's shape, so the target may only drift */
  held = false;
  /** Close enough to that place to ease into it */
  calm = false;
  /** Ticks until which this skater cannot act: after a hit, or a missed check */
  down = 0;
  busy = 0;
  hurt = false;
  ejected = false;
  on = false;
  phase: number;
  shiftStart = 0;
  readonly speed: number;
  private gifts: Partial<Record<AbilityKey, number>> = {};
  constructor(sheet: PlayerSheet, i: number, back: boolean, n: number) {
    // Ratings are read through the curve once, so every rule below compares quality.
    this.effective = played(sheet.ratings, sheet.position);
    this.sheet = sheet = { ...sheet, ratings: this.effective };
    this.id = sheet.id;
    this.name = sheet.name;
    this.i = i;
    this.goalie = sheet.position === "G";
    this.back = back;
    this.top = this.energy = clamp(sheet.freshness ?? 100, 30, 100);
    this.phase = n * 1.7;
    for (const a of sheet.abilities ?? []) this.gifts[a.key] = GIFT[a.tier];
    this.speed = 23.5 + (sheet.ratings.skating + this.a("burst") - 60) * 0.13;
  }
  /** What an ability adds, in rating points. 0 without it, so older games replay the same. */
  a(k: AbilityKey) {
    return this.gifts[k] ?? 0;
  }
  /** A rating as it plays now. Tired legs cost up to a tenth. */
  r(k: keyof PlayerSheet["ratings"]) {
    return this.effective[k] * (0.9 + 0.001 * this.energy);
  }
}
type Team = {
  i: number;
  side: Side;
  roster: Skater[];
  byId: Map<string, Skater>;
  lines: Lines;
  tactics: Tactics;
  /** The system the club started with, for a bench that changes it during the game */
  own: Tactics;
  adapts: boolean;
  /** Pucks taken away in its own zone this period */
  robbed: number;
  matching: MatchRule[];
  staff: BenchStaff;
  chemistry: { forwards: number[]; defence: number[] };
  ice: Skater[];
  /** Who went at the puck last. They keep the job until someone is clearly closer. */
  first: Skater | null;
  second: Skater | null;
  /** Playing the attack rather than the defence, and when that last matched the puck */
  attacking: boolean;
  play: number;
  zone: number;
  turn: number;
  goalie: Skater;
  pulled: boolean;
  /** The extra-attacker unit is out, or on its way */
  six: boolean;
  manualNet: boolean;
  timeout: boolean;
  wantTimeout: boolean;
  wantGoalie: Skater | null;
  line: number;
  pair: number;
  unit: number;
  special: "pp" | "pk" | null;
  queued?: NextUnit;
  sending?: NextUnit;
  reduced?: UnitKey;
  lineTime: number[];
  /** Seconds each power-play unit has played */
  unitTime: number[];
  iceTime: TeamSheet["iceTime"];
  shares: Map<string, Shares>;
  /** Situations in which a player has more or less than the unit */
  personal: Record<Situation, boolean>;
  fresh: boolean;
  box: Box;
  plan: Plan;
  noChange: boolean;
  /** Skaters allowed now. Changes at whistles and when a penalty ends. */
  count: number;
  score: number;
  t: TeamStat;
};
type Pass = {
  kind: "pass";
  from: Skater;
  to: Skater;
  at: XY;
  until: number;
  start: XY;
  forced: boolean;
  tried: Set<Skater>;
  /** The draw being won back. Nobody can cut it off. */
  free?: boolean;
  /** Point shot meant for a stick in front */
  tip?: boolean;
};
type Attempt = { previous?: XY; screened?: boolean; cover?: number; sight?: {cover:number; distance:number; cue?: {at:number; x:number;y:number;vx:number;vy:number; cover:number}}; seconds?: number; read?: number;
  kind: "shot";
  by: Skater;
  type: ShotType;
  xg: number;
  outcome: "pending" | "goal" | "saved" | "missed" | "blocked";
  post: boolean;
  blocker?: Skater;
  keeper?: Skater;
  from: XY;
  to: XY;
  start: number;
  end: number;
  rise: number;
  rebound: boolean;
  breakaway: boolean;
};
type Dead = {
  left: number;
  spot: XY;
  /** Goal scorers celebrate first */
  party?: { side: Side; until: number; at: XY };
};
type Loss = { by: Skater; until: number };
type Release = { by: Skater; at: number };
type Cause =
  "strip" | "interception" | "error" | "dump" | "clear" | "rebound" | "loose puck" | "faceoff";
const hurts: [text: string, days: number][] = [
  ["Bruised foot", 5],
  ["Upper body", 9],
  ["Lower body", 11],
  ["Shoulder", 20],
  ["Knee sprain", 32],
  ["Concussion", 16],
  ["Groin strain", 13],
  ["Broken hand", 38],
  ["Torn ligament", 120],
];
import {inputs} from "../../scripts/sprintSkills238.mts"; export class LiveMatch { readonly labDelta: ReturnType<typeof inputs>;
  readonly setup: MatchSetup;
  readonly tracking: boolean;
  readonly teams: [Team, Team];
  tick = 0;
  period = 1;
  /** Ticks left in the period */
  clock = PERIOD;
  done = false;
  finish: Finish = "REG";
  phase: "dead" | "play" | "shootout" = "dead";
  private readonly adjustments: NonNullable<PressureTrace["adjustments"]> = [];
  private readonly extraChecks: PressureTrace["assignments"] = [];
  events: MatchEvent[] = [];
  frames: Frame[] = [];
  states: GameState[] = [];
  readonly injuries: MatchReport["injuries"] = [];
  readonly suspensions: NonNullable<MatchReport["suspensions"]> = [];
  readonly changes: Record<string, number> = {};
  private rng: () => number;
  private puck: Moving & { z: number } = { x: 0, y: 0, vx: 0, vy: 0, z: 0 };
  private holder: Skater | null = null;
  private flight: Pass | Attempt | null = null;
  private dead: Dead = { left: 12, spot: { x: 0, y: 0 } };
  /** Side that last had control */
  private with: Side = "home";
  private since = 0;
  private touches: Skater[] = [];
  /** Who had the puck before the other club got a stick on it, and until when they still count */
  private earlier: { i: number; touches: Skater[]; until: number } | null = null;
  private cause: Cause = "faceoff";
  private loss: Loss | null = null;
  private release: Release | null = null;
  private decide = 0;
  private aim: Spot = [0, 0];
  // One route at a time per club. The current skater still plays and accrues ice time.
  private routes = new Map<Team, { off: Skater; on: Skater; start: number }[]>();
  private leaving = new Map<Skater, number>();
  private called: {
    by: Skater;
    on?: Skater;
    infraction: string;
    minutes: number;
    out: boolean;
  } | null = null;
  private tagUp: Side | null = null;
  private icing: Side | null = null;
  private rebound = 0;
  private labSaveRebound?: { keeper: Skater; until: number };
  private caught = -99;
  /** The faceoff play being run. first gets the draw, and s is the side of the dot. */
  private set: {
    i: number;
    play: Play;
    first: Skater;
    s: number;
    step: number;
    until: number;
  } | null = null;
  private battle = 0;
  private nextId = 1;
  private byPeriod: [number[], number[]] = [[0], [0]];
  private so = {
    round: 0,
    goals: [0, 0],
    step: 0,
    until: 0,
    order: [[], []] as Skater[][],
    goal: false,
    by: null as Skater | null,
    at: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    type: "Wrist shot" as ShotType,
  };
  private started = false;
  private stateDue = 0;
  private dirty = false;

  constructor(setup: MatchSetup, tracking: boolean) {
    this.setup = setup; this.labDelta=inputs(setup);
    this.tracking = tracking;
    let seed = setup.seed >>> 0;
    for (const c of setup.matchId) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
    this.rng = random(seed);
    this.teams = [0, 1].map((i): Team => {
      const s = setup.teams[i];
      const d = new Set(s.lines.defence.flat());
      const roster = s.players.map(
        (p, n) =>
          new Skater(
            p,
            i,
            d.has(p.id) || (/D$/.test(p.position) && !s.lines.forwards.flat().includes(p.id)),
            n + i * 31,
          ),
      );
      const byId = new Map(roster.map((p) => [p.id, p]));
      for (const p of roster) p.orders = s.instructions[p.id] ?? {};
      return {
        i,
        side: i ? "away" : "home",
        roster,
        byId,
        lines: s.lines,
        tactics: s.tactics,
        own: s.tactics,
        adapts: !!s.adapts,
        robbed: 0,
        matching: s.matching,
        staff: { ...neutralStaff, ...s.staff },
        chemistry: s.chemistry ?? { forwards: [], defence: [] },
        ice: [],
        first: null,
        second: null,
        attacking: i === 0,
        play: 1,
        zone: 0,
        turn: 0,
        goalie: byId.get(s.lines.goalies[0])!,
        pulled: false,
        six: false,
        manualNet: false,
        timeout: true,
        wantTimeout: false,
        wantGoalie: null,
        line: 0,
        pair: 0,
        unit: 0,
        special: null,
        lineTime: [0, 0, 0, 0],
        unitTime: [0, 0],
        iceTime: s.iceTime,
        shares: new Map(),
        personal: { even: false, powerPlay: false, penaltyKill: false },
        fresh: false,
        box: new Box(),
        plan: "normal",
        noChange: false,
        count: 5,
        score: 0,
        t: {
          score: 0,
          shots: 0,
          attempts: 0,
          xg: 0,
          hits: 0,
          blocks: 0,
          fow: 0,
          pim: 0,
          ppGoals: 0,
          ppChances: 0,
          possession: 0,
          zone: 0,
          passes: 0,
          passesCompleted: 0,
          giveaways: 0,
          takeaways: 0,
          entries: 0,
          entriesCarried: 0,
        },
      };
    }) as [Team, Team];
    for (const t of this.teams) {
      this.planIce(t);
      this.deploy(t, true);
      for (const p of [...t.ice, t.goalie]) {
        const [x, y] = this.lineup(t, p, this.dead.spot);
        Object.assign(p, { x, y, tx: x, ty: y });
      }
    }
  }
  get time() {
    return this.tick / TICKS;
  }
  /** Direction a club attacks: 1 towards +x */
  dir(i: number) {
    return (i === 0 ? 1 : -1) * (this.period % 2 ? 1 : -1);
  }
  /** Five minutes of overtime with fewer skaters, in the regular season */
  private overtime(skaters: number) {
    const { playoff, overtime } = this.setup.rules;
    return this.period > 3 && !playoff && (overtime?.skaters ?? 3) === skaters;
  }
  private get threes() {
    return this.overtime(3);
  }
  private get fours() {
    return this.overtime(4);
  }
  private men(own: number, foe: number) {
    return this.fours ? fourAside(own, foe) : skaters(own, foe, this.threes);
  }
  private name(p: Skater) {
    return p.name;
  }

  // Reporting
  private emit(
    type: MatchEvent["type"],
    p: Skater | null,
    text: string,
    extra: Partial<MatchEvent> = {},
  ) {
    const id = this.nextId++;
    if (type === "pass" && !this.tracking) return;
    this.events.push({
      id,
      t: this.time,
      period: this.period,
      clock: this.clock / TICKS,
      type,
      side: p ? (p.i ? "away" : "home") : null,
      ...(p ? { player: p.id } : {}),
      ...(p && this.phase !== "shootout" ? { strength: this.strength() } : {}),
      score: [this.teams[0].score, this.teams[1].score],
      importance: 0,
      text,
      ...extra,
    });
    if (type !== "pass" && type !== "hit" && type !== "giveaway" && type !== "takeaway")
      this.dirty = true;
  }
  private strength() {
    if (this.phase === "shootout") return "Shootout";
    return this.teams[0].ice.length + "v" + this.teams[1].ice.length;
  }
  /** The highlight can open where this spell of possession did, up to 14 seconds back. */
  private from() {
    return Math.max(this.since, this.tick - 14 * TICKS) / TICKS;
  }
  state(): GameState {
    const energy: Record<string, number> = {},
      players: Record<string, StatLine> = {};
    for (const t of this.teams)
      for (const p of t.roster) {
        energy[p.id] = Math.round(p.energy * 10) / 10;
        players[p.id] = { ...p.stat };
      }
    return {
      t: this.time,
      period: this.period,
      clock: this.clock / TICKS,
      strength: this.strength(),
      penalties: this.teams.flatMap((t) => {
        const rows: GameState["penalties"] = [];
        // A double minor is one row with all of its time.
        for (const p of t.box.list) {
          const row = rows.find((r) => r.player === p.player && r.infraction === p.infraction);
          if (row) {
            row.minutes += p.minutes;
            row.remaining += p.left;
          } else
            rows.push({
              player: p.player,
              side: t.side,
              infraction: p.infraction,
              minutes: p.minutes,
              remaining: Math.max(0, p.left),
            });
        }
        return rows;
      }),
      goalies: [this.teams[0].goalie.id, this.teams[1].goalie.id],
      netEmpty: [this.teams[0].pulled, this.teams[1].pulled],
      timeouts: [Number(this.teams[0].timeout), Number(this.teams[1].timeout)],
      // A box return changes strength before either bench can rotate. Report
      // the live manpower, keeping the last deployment for rotation decisions.
      units: this.teams.map((t) => {
        const other = this.teams[1 - t.i].count;
        const group = this.group(t, t.count, other);
        return {
          forwards: t.line,
          defence: t.pair,
          special: t.count > other ? "pp" : t.count < other ? "pk" : null,
          ...(group !== "forwards" &&
            group !== "powerPlay" &&
            group !== "penaltyKill" && {
              reduced: group,
            }),
        };
      }),
      energy,
      players,
      teams: [{ ...this.teams[0].t }, { ...this.teams[1].t }],
      byPeriod: structuredClone(this.byPeriod),
    };
  }
  report(info: EngineInfo, events: MatchEvent[]): MatchReport {
    const final = this.state();
    const value = (p: Skater) =>
      p.goalie
        ? (p.stat.xga ?? 0) * 1.6 -
          p.stat.ga * 1.6 +
          p.stat.sa * 0.05 +
          Number(this.teams[p.i].score > this.teams[1 - p.i].score)
        : p.stat.g * 3 +
          p.stat.a * 2 +
          p.stat.sog * 0.15 +
          p.stat.plusMinus * 0.3 +
          p.stat.takeaways * 0.1;
    return {
      matchId: this.setup.matchId,
      engine: structuredClone(info),
      pressureTrace: {
        version: 1,
        assignments: structuredClone(this.extraChecks),
        ...(this.adjustments.length && { adjustments: structuredClone(this.adjustments) }),
      },
      slotTime: {
        version: 1,
        players: Object.fromEntries(
          this.teams.flatMap((t) => t.roster.map((p) => [p.id, p.slotTime()])),
        ),
      },
      finish: this.finish,
      score: [this.teams[0].score, this.teams[1].score],
      final,
      events,
      injuries: this.injuries,
      suspensions: this.suspensions,
      changes: this.changes,
      stars: this.teams
        .flatMap((t) => t.roster)
        .map((p) => ({ id: p.id, v: value(p) }))
        .sort((a, b) => b.v - a.v)
        .slice(0, 3)
        .map((p) => p.id),
    };
  }

  // Benches
  private ready(t: Team, p: Skater | undefined): p is Skater {
    return !!p && !p.goalie && !p.hurt && !p.ejected && !t.box.has(p.id);
  }
  /** Works out what every skater should play, after the lines or the orders change. */
  private planIce(t: Team) {
    const orders = Object.fromEntries(t.roster.map((p) => [p.id, p.orders]));
    t.shares = iceShares(t.lines, t.iceTime, orders);
    for (const s of ["even", "powerPlay", "penaltyKill"] as const)
      t.personal[s] = t.roster.some((p) => asked(p.orders, s) !== 0);
  }
  /** Does the bench keep to targets at even strength? */
  private planned(t: Team) {
    return !!t.iceTime || t.personal.even;
  }
  /** Seconds a skater is behind the target, by the time each really played */
  private behind(t: Team, s: Situation) {
    const played = (p: Skater) =>
      s === "even"
        ? p.stat.toi - p.stat.ppToi - p.stat.pkToi
        : s === "powerPlay"
          ? p.stat.ppToi
          : p.stat.pkToi;
    const done = [0, 0],
      due = [0, 0];
    for (const p of t.roster)
      if (!p.goalie) {
        done[Number(p.back)] += played(p);
        due[Number(p.back)] += t.shares.get(p.id)?.[s] ?? 0;
      }
    return (p: Skater) => {
      const k = Number(p.back);
      return due[k] ? ((t.shares.get(p.id)?.[s] ?? 0) / due[k]) * done[k] - played(p) : 0;
    };
  }
  /** The unit that is owed the most time, unless its legs are gone */
  private owed(t: Team, units: string[][], now: number, late: (k: number) => number) {
    const behind = this.behind(t, "even"),
      mean = (u: string[], f: (p: Skater) => number) =>
        u.reduce((n, id) => n + f(t.byId.get(id)!), 0) / u.length;
    let best = 0,
      top = -Infinity;
    units.forEach((u, k) => {
      if (k === now) return;
      const v = mean(u, (p) => p.energy) * 0.7 + mean(u, behind) + late(k);
      if (v > top) {
        top = v;
        best = k;
      }
    });
    return best;
  }
  /**
   * Gives a shift to someone who should play more, or takes one from someone who should play less.
   * One skater of each group at a time, so lines stay lines.
   */
  private share(
    t: Team,
    s: Situation,
    want: [slot: number, p: Skater | undefined][],
    only?: "forwards" | "defence",
  ) {
    if (!t.personal[s]) return want;
    const behind = this.behind(t, s),
      next = [...want];
    for (const back of [false, true]) {
      if (only && (only === "defence") !== back) continue;
      const own = next.filter(([, p]) => p && p.back === back && this.ready(t, p));
      const free = t.roster.filter(
        (p) =>
          p.back === back &&
          t.shares.has(p.id) &&
          this.ready(t, p) &&
          p.energy > 45 &&
          !next.some(([, q]) => q === p) &&
          !(p.on && this.tick - p.shiftStart > this.shiftLimit(t, p) * 0.6),
      );
      let best: [k: number, p: Skater] | null = null,
        top = s === "even" ? 25 : 12;
      for (const [slot, out] of own)
        for (const p of free) {
          if (!asked(out!.orders, s) && !asked(p.orders, s)) continue;
          const v =
            behind(p) -
            behind(out!) -
            (slot === 1 && s === "even" && p.sheet.position !== "C" ? 40 : 0);
          if (v > top) {
            top = v;
            best = [next.findIndex(([, q]) => q === out), p];
          }
        }
      if (best) next[best[0]] = [next[best[0]][0], best[1]];
    }
    return next;
  }
  private group(t: Team, mine: number, theirs: number): UnitKey {
    if (mine === theirs) {
      if (mine === 3 && t.lines.threeOnThree) return "threeOnThree";
      if (mine === 4 && t.lines.fourOnFour) return "fourOnFour";
      return "forwards";
    }
    if (mine > theirs) return mine === 4 && t.lines.powerPlayFour ? "powerPlayFour" : "powerPlay";
    return mine === 3 && t.lines.penaltyKillThree ? "penaltyKillThree" : "penaltyKill";
  }
  /** Picks who should be on the ice and sends them over the boards. */
  private deploy(t: Team, whistle: boolean, only?: "forwards" | "defence") {
    this.routes.delete(t);
    const foe = this.teams[1 - t.i];
    if (whistle) t.count = this.men(t.box.short, foe.box.short);
    const mine = t.count,
      theirs = whistle ? this.men(foe.box.short, t.box.short) : foe.count;
    const group = this.group(t, mine, theirs);
    const special = mine > theirs ? "pp" : mine < theirs ? "pk" : null;
    const reduced =
      group === "forwards" || group === "powerPlay" || group === "penaltyKill" ? undefined : group;
    if (!t.sending && reduced && t.reduced !== reduced) t.unit = 0;
    t.reduced = reduced;
    if (!t.sending && special && t.special !== special)
      t.unit = special === "pp" || t.unit > 1 ? 0 : t.unit;
    t.special = special;
    const at = (id: string) => t.byId.get(id)!;
    const L = t.lines;
    // Keep published line indices on the previous rotation until all handoffs
    // succeed. Cancelling a route must not force it at the next whistle.
    const order = t.sending;
    const f = L.forwards[order?.unit === "forwards" ? order.index : t.line].map(at),
      d = L.defence[order?.unit === "defence" ? order.index : t.pair].map(at),
      chosen = order?.unit === group ? order.index : t.unit;
    const want: [slot: number, p: Skater | undefined][] = this.sixOut(t, mine)
      ? L.extra!.map((id, k): [number, Skater] => [k, at(id)])
      : reduced
        ? L[reduced]![chosen].map((id, k): [number, Skater] => [
            (reduced === "powerPlayFour"
              ? [3, 0, 1, 2]
              : reduced === "penaltyKillThree"
                ? [1, 3, 4]
                : [1, 0, 3, 4])[k],
            at(id),
          ])
        : special === "pp"
          ? L.powerPlay[chosen].map((id, k): [number, Skater] => [[3, 0, 1, 2, 4][k], at(id)])
          : special === "pk"
            ? L.penaltyKill[chosen].map((id, k): [number, Skater] => [[1, 0, 3, 4][k], at(id)])
            : [
                [1, f[1]],
                [3, d[0]],
                [0, f[0]],
                [4, d[1]],
                [2, f[2]],
              ];
    const plan =
      t.six || this.threes || reduced || t.sending
        ? want
        : this.share(
            t,
            special === "pp" ? "powerPlay" : special === "pk" ? "penaltyKill" : "even",
            want,
            only,
          );
    const slots =
      special === "pk" && mine === 3
        ? plan.filter(([s]) => s !== 0)
        : plan.slice(0, t.six ? 6 : mine);

    const next: Skater[] = [];
    const put = (slot: number, p: Skater) => {
      p.slot = slot;
      next.push(p);
    };
    // After a box return the temporary slot may be outside this unit's plan.
    // Retain only slots still in use so the next rotation cannot add a skater.
    if (only)
      for (const p of t.ice)
        if (
          (p.slot === 5 ||
            ((only === "forwards") === p.slot >= 3 && slots.some(([slot]) => slot === p.slot))) &&
          this.ready(t, p)
        ) {
          next.push(p);
        }
    const open: number[] = [];
    for (const [slot, p] of slots) {
      if (next.some((q) => q.slot === slot)) continue;
      if (this.ready(t, p) && !next.includes(p)) put(slot, p);
      else open.push(slot);
    }
    if (t.pulled && !next.some((p) => p.slot === 5) && next.length + open.length < 6) open.push(5);
    // Someone is hurt, in the box or already out there: take the best rested player for the job.
    for (const slot of open) {
      const back = slot === 3 || slot === 4;
      const free = t.roster.filter((p) => this.ready(t, p) && !next.includes(p));
      if (!free.length) break;
      const score = (p: Skater) =>
        (p.back === back ? 40 : 0) +
        p.energy * 0.5 +
        p.sheet.ratings[back ? "defence" : slot === 5 ? "shooting" : "puck"] +
        (slot === 1 && p.sheet.position === "C" ? 15 : 0);
      put(
        slot,
        free.reduce((a, b) => (score(b) > score(a) ? b : a)),
      );
    }
    // A bench with nobody left plays its walking wounded rather than stopping the game.
    if (next.length < 3)
      for (const p of t.roster) {
        if (next.length >= 3) break;
        if (!p.goalie && !p.ejected && !next.includes(p))
          put(
            [1, 3, 0, 2, 4].find((s) => !next.some((q) => q.slot === s))!,
            p,
          );
      }
    // Keep the carrier's shift alive. Other slots can still change on the fly.
    const carrier = this.holder;
    if (
      !whistle &&
      carrier &&
      t.ice.includes(carrier) &&
      this.ready(t, carrier) &&
      !next.includes(carrier)
    ) {
      // A special-team rotation can change the slots in use.
      let index = next.findIndex((p) => p.slot === carrier.slot);
      if (index < 0) index = next.findIndex((p) => !p.on);
      if (index >= 0) {
        carrier.slot = next[index].slot;
        next[index] = carrier;
      }
    }
    if (!whistle && this.canExchange() && next.length === mine) {
      const outgoing = t.ice.filter((p) => !next.includes(p));
      const incoming = next.filter((p) => !p.on);
      // The deployment plan can move a retained skater to a different slot.
      // Fill each vacated slot with a retiring skater until its replacement arrives.
      const routes = incoming.map((on) => {
        const index = outgoing.findIndex((p) => p.slot === on.slot);
        const [off] = outgoing.splice(Math.max(0, index), 1);
        off.slot = on.slot;
        // Retiring skaters keep their previous assignment while skating to the bench.
        return { off, on, start: this.tick };
      });
      for (const p of next) p.assign(special || reduced || this.threes || t.six ? -1 : p.slot);
      t.ice.sort((a, b) => a.slot - b.slot);
      if (routes.length) this.routes.set(t, routes);
      return;
    }
    for (const p of t.ice)
      if (!next.includes(p)) {
        p.on = false;
        this.leaving.set(p, this.tick + 60);
        if (this.holder === p) this.lose("loose puck");
      }
    for (const p of next)
      if (!p.on) {
        p.on = true;
        p.shiftStart = this.tick;
        p.down = p.busy = 0;
        if (this.leaving.delete(p)) continue;
        p.x = gate(t.i, p.slot);
        p.y = BENCH_Y;
        p.vx = 0;
        p.vy = 8;
      }
    t.ice = next.sort((a, b) => a.slot - b.slot);
    for (const p of next) p.assign(special || reduced || this.threes || t.six ? -1 : p.slot);
    if (t.fresh && !special) {
      t.fresh = false;
      this.emit("coaching", null, "New lines are out.", { side: t.side });
    }
  }
  /** Skaters more than the other club, with the sixth one while the net is empty */
  private upBy(t: Team) {
    const foe = this.teams[1 - t.i];
    return t.count + Number(t.pulled) - foe.count - Number(foe.pulled);
  }
  /** The extra-attacker unit plays while the net is empty, until its legs are gone. */
  private sixOut(t: Team, count: number) {
    const unit = t.lines.extra;
    if (!unit || !t.pulled || this.threes || count < 5) return (t.six = false);
    const legs = unit.reduce((n, id) => n + t.byId.get(id)!.energy, 0) / unit.length;
    return (t.six = legs > (t.six ? 30 : 45));
  }
  /** Chooses the next forward line: rested, and used by its share of the ice time. */
  private nextLine(t: Team) {
    const foe = this.teams[1 - t.i];
    for (const r of t.matching)
      if (
        r.unit === "forwards" &&
        foe.line === r.theirs &&
        r.ours !== t.line &&
        this.unitEnergy(t, r.ours) > 55
      )
        return r.ours;
    const late = this.period >= 3 && t.plan === "press" ? 0.05 : 0;
    if (this.planned(t))
      return this.owed(t, t.lines.forwards, t.line, (k) => late * 600 * [1, 0.5, -0.5, -1][k]);
    const share = [0.295 + late, 0.27 + late / 2, 0.24 - late / 2, 0.195 - late];
    const total = t.lineTime.reduce((a, b) => a + b, 60);
    let best = 0,
      top = -Infinity;
    for (let k = 0; k < 4; k++) {
      if (k === t.line) continue;
      const v = this.unitEnergy(t, k) - 260 * (t.lineTime[k] / total - share[k]);
      if (v > top) {
        top = v;
        best = k;
      }
    }
    return best;
  }
  private unitEnergy(t: Team, line: number) {
    return t.lines.forwards[line].reduce((n, id) => n + t.byId.get(id)!.energy, 0) / 3;
  }
  private nextPair(t: Team) {
    const foe = this.teams[1 - t.i];
    for (const r of t.matching)
      if (r.unit === "defence" && foe.pair === r.theirs && r.ours !== t.pair) return r.ours;
    if (this.planned(t)) return this.owed(t, t.lines.defence, t.pair, () => 0);
    const e = (k: number) =>
      t.lines.defence[k].reduce((n, id) => n + t.byId.get(id)!.energy, 0) / 2 - k * 4.5;
    return [0, 1, 2].filter((k) => k !== t.pair).sort((a, b) => e(b) - e(a))[0];
  }
  private shiftLimit(t: Team, p: Skater) {
    const o = p.orders.shifts;
    const base =
      (this.threes
        ? 34
        : t.special === "pp" && t.iceTime
          ? // A unit stays for its part of the two minutes.
            120 * unitShares(t.iceTime)[t.unit]
          : t.special
            ? 52
            : p.back
              ? 45
              : 42) + (o === "Short shifts" ? -10 : o === "Long shifts" ? 14 : 0);
    return base * TICKS;
  }
  /** A queued choice overrides the automatic rotation, never an icing lock or carrier. */
  private sendQueued(t: Team, whistle: boolean, stay = false) {
    const q = t.queued,
      foe = this.teams[1 - t.i];
    if (!q || t.noChange || t.pulled || (!whistle && !this.canExchange())) return false;
    const mine = whistle ? this.men(t.box.short, foe.box.short) : t.count;
    const theirs = whistle ? this.men(foe.box.short, t.box.short) : foe.count;
    const group = this.group(t, mine, theirs);
    const even = q.unit === "forwards" || q.unit === "defence";
    if (even ? mine !== 5 || theirs !== 5 : q.unit !== group) return false;
    if (!whistle) {
      if (stay && q.unit !== "forwards") return false;
      if (this.puck.x * this.dir(t.i) <= (this.with === t.side ? -10 : 45)) return false;
    }
    const row = t.lines[q.unit]?.[q.index];
    if (!row || row.length > mine || row.some((id) => !this.ready(t, t.byId.get(id)))) return false;
    const only = !whistle && (q.unit === "forwards" || q.unit === "defence") ? q.unit : undefined;
    if (
      !whistle &&
      t.ice.some(
        (p) =>
          this.involved(p) &&
          (!only || (only === "forwards") === p.slot < 3) &&
          !row.includes(p.id),
      )
    )
      return false;
    t.sending = q;
    this.deploy(t, whistle, only);
    if (!this.routes.has(t)) this.confirmUnit(t);
    return true;
  }
  private confirmUnit(t: Team) {
    const q = t.sending;
    t.sending = undefined;
    if (!q || q !== t.queued || !t.lines[q.unit]?.[q.index]?.every((id) => t.byId.get(id)?.on))
      return;
    if (q.unit === "forwards") t.line = q.index;
    else if (q.unit === "defence") t.pair = q.index;
    else t.unit = q.index;
    t.queued = undefined;
    this.emit("coaching", null, unitLabel(q) + " is on the ice.", { side: t.side, deployed: q });
  }
  private rotate(t: Team, whistle: boolean, stay = false) {
    t.sending = undefined;
    if (whistle && t.noChange) return;
    if (this.sendQueued(t, whistle, stay)) return;
    const old = (ps: Skater[]) =>
      ps.length > 0 &&
      ps.reduce(
        (n, p) => n + (this.tick - p.shiftStart) - this.shiftLimit(t, p) * (whistle ? 0.45 : 1),
        0,
      ) > 0;
    const f = t.ice.filter((p) => p.slot < 3),
      d = t.ice.filter((p) => p.slot === 3 || p.slot === 4);
    if (this.sixOut(t, t.count)) {
      const waits = (from: number, to: number) =>
        t.lines.extra!.slice(from, to).some((id) => !t.byId.get(id)!.on);
      if (whistle) this.deploy(t, true);
      else if (old(f) && waits(0, 3)) this.deploy(t, false, "forwards");
      else if (old(d) && waits(3, 5)) this.deploy(t, false, "defence");
      return;
    }
    if (t.reduced) {
      if (old(t.ice)) {
        t.unit = 1 - t.unit;
        this.deploy(t, whistle);
      } else if (whistle) this.deploy(t, true);
      return;
    }
    if (t.special) {
      if (old(t.ice)) {
        const rested = (k: number) =>
          (t.special === "pp" ? t.lines.powerPlay : t.lines.penaltyKill)[k].reduce(
            (n, id) => n + t.byId.get(id)!.energy,
            0,
          ) / 5;
        if (t.iceTime && t.special === "pp") {
          const first = t.unitTime[0] / Math.max(1, t.unitTime[0] + t.unitTime[1]);
          t.unit = first < unitShares(t.iceTime)[0] && rested(0) > 30 ? 0 : 1;
        } else t.unit = t.unit === 0 ? 1 : rested(0) > 45 ? 0 : 1;
        this.deploy(t, whistle);
      } else if (whistle) this.deploy(t, true);
      return;
    }
    const forwards = old(f),
      defence = !stay && old(d);
    if (forwards) t.line = this.threes ? (t.line + 1) % 3 : this.nextLine(t);
    if (defence) t.pair = this.nextPair(t);
    if (whistle) this.deploy(t, true);
    else {
      // One group at a time, so nobody changes everyone while the puck is live.
      if (forwards) this.deploy(t, false, "forwards");
      else if (defence) this.deploy(t, false, "defence");
    }
  }
  private pull(t: Team, on: boolean, whistle: boolean) {
    if (t.pulled === on) return;
    this.routes.clear();
    for (const u of this.teams) u.sending = undefined;
    t.pulled = on;
    if (on) {
      this.leaving.set(t.goalie, this.tick + 80);
      if (whistle) this.deploy(t, true);
      else if (t.ice.length < 6) {
        const fresh = this.sixOut(t, t.count)
          ? [...t.lines.extra!].reverse().map((id) => t.byId.get(id)!)
          : [];
        this.join(
          t,
          fresh.find((p) => this.ready(t, p) && !p.on),
          5,
          true,
        );
      }
    } else {
      if (!this.leaving.delete(t.goalie))
        Object.assign(t.goalie, { x: t.i ? 18 : -18, y: BENCH_Y, vx: 0, vy: 0 });
      let extra = t.ice.find((p) => p.slot === 5);
      if (!whistle && extra && extra === this.holder && this.ready(t, extra)) {
        // Return the goalie on time. A different skater leaves in the carrier's place.
        const off = t.ice.find((p) => p !== extra && p.slot < 3) ?? t.ice.find((p) => p !== extra);
        if (off) {
          extra.slot = off.slot;
          extra.assign(t.special || t.reduced || this.threes ? -1 : extra.slot);
          off.slot = 5;
          extra = off;
          t.ice.sort((a, b) => a.slot - b.slot);
        }
      }
      if (extra) {
        t.ice = t.ice.filter((p) => p !== extra);
        extra.on = false;
        this.leaving.set(extra, this.tick + 60);
        if (this.holder === extra) this.lose("loose puck");
      }
    }
    this.emit(
      "goalie-change",
      t.goalie,
      on
        ? `${this.name(t.goalie)} leaves for an extra attacker.`
        : `${this.name(t.goalie)} is back in goal.`,
      { importance: 1 },
    );
  }
  private swapGoalie(t: Team, p: Skater) {
    if (p === t.goalie) return;
    if (!t.pulled) this.leaving.set(t.goalie, this.tick + 80);
    Object.assign(p, { x: t.i ? 18 : -18, y: BENCH_Y, vx: 0, vy: 0 });
    this.leaving.delete(p);
    t.goalie = p;
    t.pulled = false;
    this.emit("goalie-change", p, `${this.name(p)} comes in to play goal.`, { importance: 1 });
  }
  private takeTimeout(t: Team) {
    t.wantTimeout = false;
    for (const p of t.roster) p.energy = Math.min(p.top, p.energy + 18);
    this.dead.left += 60;
    this.emit("timeout", null, "Timeout.", { side: t.side, importance: 1 });
  }
  /** Settles what a bench asked for while the puck was live. */
  private orders(t: Team) {
    if (t.wantGoalie) {
      this.swapGoalie(t, t.wantGoalie);
      t.wantGoalie = null;
    }
    if (t.wantTimeout) this.takeTimeout(t);
  }

  // Commands from the bench. The adapter has already checked them.
  setTactics(i: number, tactics: Tactics) {
    this.dirty = true;
    this.teams[i].tactics = this.teams[i].own = tactics;
  }
  setLines(i: number, lines: Lines) {
    this.dirty = true;
    const t = this.teams[i];
    this.routes.delete(t);
    t.lines = lines;
    this.planIce(t);
    t.fresh = true;
    const d = new Set(lines.defence.flat());
    for (const p of t.roster) (p as { back: boolean }).back = d.has(p.id);
    t.sending = undefined;
    if (this.phase === "dead" && !t.noChange && !this.pending) this.deploy(t, true);
  }
  queueUnit(i: number, request: NextUnit | null) {
    if (this.phase === "shootout") throw Error("The shootout has started.");
    const t = this.teams[i];
    if (request !== null) {
      if (!request || !Object.hasOwn(unitLabels, request.unit) || !Number.isInteger(request.index))
        throw Error("Unknown unit.");
      const row = t.lines[request.unit]?.[request.index];
      if (!row) throw Error("Unknown unit.");
      if (row.some((id) => !this.ready(t, t.byId.get(id))))
        throw Error("A skater in this unit is unavailable.");
    }
    if (t.sending) this.routes.delete(t);
    t.sending = undefined;
    t.queued = request ?? undefined;
  }
  setMatching(i: number, rules: MatchRule[]) {
    this.teams[i].matching = rules;
  }
  setInstruction(i: number, id: string, o: Instruction) {
    this.teams[i].byId.get(id)!.orders = o;
    this.planIce(this.teams[i]);
  }
  setGoalie(i: number, id: string) {
    const t = this.teams[i],
      p = t.byId.get(id)!;
    if (p.hurt) throw Error("That goalie is hurt.");
    if (p === t.goalie && !t.pulled) throw Error("That goalie is already in.");
    if (this.phase === "dead") this.swapGoalie(t, p);
    else t.wantGoalie = p;
    return this.phase === "dead";
  }
  setNet(i: number, on: boolean) {
    this.dirty = true;
    const t = this.teams[i];
    if (this.phase === "shootout") throw Error("The shootout has started.");
    t.manualNet = true;
    this.pull(t, on, this.phase === "dead");
  }
  callTimeout(i: number) {
    this.dirty = true;
    const t = this.teams[i];
    if (!t.timeout) throw Error("The timeout is already used.");
    if (this.phase === "shootout") throw Error("The shootout has started.");
    t.timeout = false;
    if (this.phase === "dead") this.takeTimeout(t);
    else t.wantTimeout = true;
    return this.phase === "dead";
  }

  // Stoppages
  private lineup(t: Team, p: Skater, spot: XY): Spot {
    const d = this.dir(t.i);
    if (p === t.goalie) return [-86.5 * d, 0];
    if (p === this.taker(t)) return [spot.x - d * 2.4, spot.y];
    // The centre's place goes to whoever is not taking the draw from it.
    const taker = this.taker(t);
    const slot = p.slot === 1 && taker ? taker.slot : p.slot;
    const [x, y] = drawSpot(slot);
    return [clamp(spot.x + x * d, -86, 86), clamp(spot.y + y * d, -39, 39)];
  }
  /** Centres take draws. Without one on the ice, the best at faceoffs does. */
  private taker(t: Team): Skater {
    let best = t.ice[0],
      top = -Infinity;
    for (const p of t.ice) {
      const v =
        p.sheet.ratings.faceoffs +
        (p.sheet.position === "C" || (p.slot === 1 && p.sheet.alternate === "C" && !p.back) ? 100 : 0) +
        (p.back ? -60 : 0) +
        (p.slot === 1 ? 12 : 0);
      if (v > top) {
        top = v;
        best = p;
      }
    }
    return best;
  }
  private whistle(text: string, by: Skater | null, spot: XY, seconds = 6, importance: 0 | 1 = 0) {
    this.emit("stoppage", by, text, { x: this.puck.x, y: this.puck.y, importance });
    this.stop(spot, seconds);
  }
  private stop(spot: XY, seconds: number, party?: Dead["party"]) {
    this.routes.clear();
    this.phase = "dead";
    this.holder = null;
    this.flight = null;
    this.release = null;
    this.loss = null;
    this.tagUp = this.icing = null;
    this.rebound = 0;
    this.battle = 0;
    this.touches = [];
    this.earlier = null;
    this.set = null;
    this.puck.vx = this.puck.vy = 0;
    this.dead = { left: Math.round(seconds * TICKS), spot, party };
    if (this.called) this.serve();
    for (const t of this.teams) this.orders(t);
    this.bench();
    // The visitors change first and the home club answers.
    this.rotate(this.teams[1], true);
    const homeOrder = this.teams[0].queued;
    this.rotate(this.teams[0], true);
    for (const t of this.teams) {
      const other = this.teams[1 - t.i];
      if (t.count !== this.men(t.box.short, other.box.short)) this.deploy(t, true);
      if (t.i === 0 && !t.special && !t.reduced && !t.noChange && (!homeOrder || t.queued))
        for (const r of t.matching)
          if (
            r.unit === "forwards" &&
            other.line === r.theirs &&
            t.line !== r.ours &&
            this.unitEnergy(t, r.ours) > 45
          ) {
            t.line = r.ours;
            this.deploy(t, true);
          }
    }
  }
  private dot(x: number, y: number): XY {
    return { x, y: y >= 0 ? 22 : -22 };
  }
  private serve() {
    const c = this.called!;
    this.called = null;
    this.penalise(c.by, c.on, c.infraction, c.minutes, c.out);
    this.dead.spot = this.dot(-69 * this.dir(c.by.i), this.puck.y);
    this.dead.left = Math.max(this.dead.left, 70);
  }
  private penalise(
    p: Skater,
    on: Skater | undefined,
    infraction: string,
    minutes: number,
    out: boolean,
    short = true,
  ) {
    const t = this.teams[p.i];
    for (let left = minutes; left > 0; left -= minutes === 4 ? 2 : minutes)
      t.box.add({ player: p.id, infraction, minutes: minutes === 4 ? 2 : minutes, short });
    p.stat.pim += minutes;
    t.t.pim += minutes;
    // Only a penalty that costs the other club a skater was drawn by someone.
    if (on && short) on.stat.drawn = (on.stat.drawn ?? 0) + minutes;
    let games = 0;
    if (out) {
      p.ejected = true;
      p.stat.pim += 10;
      t.t.pim += 10;
      if (infraction !== "Fighting") {
        games = 1 + Math.floor(this.rng() ** 2 * 7);
        this.suspensions.push({ player: p.id, reason: infraction, games });
      }
    }
    this.emit(
      "penalty",
      p,
      `${this.name(p)}, ${minutes} minutes for ${infraction.toLowerCase()}${on ? " on " + this.name(on) : ""}${out ? ", and out of the game" : ""}.`,
      {
        other: on?.id,
        minutes,
        infraction,
        ...(games ? { games } : {}),
        x: this.puck.x,
        y: this.puck.y,
        importance: minutes >= 5 ? 3 : 2,
        from: this.from(),
      },
    );
  }
  /** Calls a penalty. Play goes on until the guilty club has the puck. */
  private foul(by: Skater, on: Skater | undefined, infraction: string, minutes = 2, out = false) {
    if (this.called || this.phase !== "play") return;
    this.called = { by, on, infraction, minutes, out };
    if (this.holder?.i === by.i) this.whistle("Penalty.", by, this.dead.spot, 7);
  }
  /** Decisions an assistant makes for a bench on its own. */
  private bench() {
    const left = this.clock / TICKS;
    for (const t of this.teams) {
      const diff = t.score - this.teams[1 - t.i].score;
      t.plan = this.period === 3 ? planFor(diff, left * (1.25 - t.staff.coach / 240)) : "normal";
      if (t.adapts && !this.threes) this.adapt(t, diff, left + (3 - this.period) * 1200);
      if (t.manualNet || t.tactics.emptyNet !== "Assistant decides") continue;
      if (t.pulled && (diff >= 0 || diff < -3 || this.period !== 3))
        this.pull(t, false, this.phase === "dead");
    }
  }
  /** A bench that reads the game goes to another system, or back to its own. */
  private adapt(t: Team, diff: number, left: number) {
    const foe = this.teams[1 - t.i].tactics;
    const response = answer(t.own, foe, { robbed: t.robbed, diff, left });
    const now = { ...t.own, ...response };
    const was = t.tactics;
    if (
      now.forecheck === was.forecheck &&
      now.breakout === was.breakout &&
      now.shooting === was.shooting
    )
      return;
    // Record only new decisions, never a return to the requested system.
    const reverse = response?.breakout === "Reverse" && was.breakout !== now.breakout;
    const forecheck = response?.forecheck && was.forecheck !== now.forecheck;
    const shooting = response?.shooting && was.shooting !== now.shooting;
    if (reverse || forecheck || shooting) {
      this.adjustments.push({
        side: t.side,
        t: this.time,
        period: this.period,
        clock: this.clock / TICKS,
        score: this.teams.map((u) => u.score),
        ...(reverse && { reverse: { opponent: foe.forecheck, takeaways: t.robbed } }),
        ...(forecheck && { forecheck: now.forecheck }),
        ...(shooting && { shooting: now.shooting }),
      });
    }
    t.tactics = now;
    const said = [
      now.forecheck !== was.forecheck && `${now.forecheck} forecheck`,
      now.breakout !== was.breakout && `${now.breakout.toLowerCase()} breakout`,
      now.shooting !== was.shooting &&
        now.shooting.toLowerCase() + (/ /.test(now.shooting) ? "" : " shooting"),
    ].filter(Boolean);
    const { name } = this.setup.teams[t.i];
    this.emit("coaching", null, `${name} change their system: ${said.join(", ")}.`, {
      side: t.side,
    });
  }
  private maybePull(t: Team) {
    if (t.pulled || t.manualNet || this.period !== 3 || t.tactics.emptyNet !== "Assistant decides")
      return;
    const diff = t.score - this.teams[1 - t.i].score,
      left = this.clock / TICKS;
    const at =
      diff === -1
        ? 30 + t.staff.coach * 0.7
        : diff === -2
          ? 45 + t.staff.coach * 0.9
          : diff === -3
            ? 80
            : 0;
    if (left < at && this.holder?.i === t.i && this.puck.x * this.dir(t.i) > -10)
      this.pull(t, true, false);
  }
  private drop() {
    const [a, b] = this.teams.map((t) => this.taker(t));
    const { spot } = this.dead;
    this.phase = "play";
    for (const t of this.teams) t.noChange = false;
    Object.assign(this.puck, { x: spot.x, y: spot.y, vx: 0, vy: 0, z: 0 });
    const chance = clamp(
      0.5 + (a.r("faceoffs") + a.a("draws") - b.r("faceoffs") - b.a("draws") + 5 * (this.labDelta(a,"faceoffs") - this.labDelta(b,"faceoffs"))) * 0.0055 + 0.004,
      0.2,
      0.8,
    );
    const [won, lost] = this.rng() < chance ? [a, b] : [b, a];
    for (const i of [0, 1]) this.outside[i] = spot.x * this.dir(i) < 24;
    won.stat.fow++;
    lost.stat.fol++;
    const t = this.teams[won.i];
    t.t.fow++;
    const play = this.callPlay(t, won, lost, spot);
    this.emit(
      "faceoff",
      won,
      `${this.name(won)} wins the draw from ${this.name(lost)}${play ? `. ${play}` : ""}.`,
      { other: lost.id, x: spot.x, y: spot.y, ...(play ? { play } : {}) },
    );
    this.flip(won.i, "faceoff");
    this.since = this.tick;
    this.touches = [won];
    const mates = t.ice.filter((p) => p !== won);
    const to =
      ((play && this.startPlay(t, play, mates, spot)) ||
        mates.filter((p) => p.back).sort((x, y) => gap(x, won) - gap(y, won))[
          Number(this.rng() < 0.4)
        ]) ??
      mates[Math.floor(this.rng() * mates.length)] ??
      won;
    // The shooter comes around the circle and meets the puck.
    const d0 = this.dir(won.i);
    const open = play === "Shot from the slot" && !!this.set;
    const at =
      open && this.set
        ? { x: spot.x - 7 * d0, y: spot.y - this.set.s * d0 * 10 }
        : { x: to.x, y: to.y };
    this.flight = {
      kind: "pass",
      from: won,
      to,
      at,
      until: this.tick + (open ? 18 : 14),
      start: { ...spot },
      forced: true,
      tried: new Set(),
      free: true,
    };
    const d = gap(spot, at) || 1;
    const pace = open ? 15 : 38;
    this.puck.vx = ((at.x - spot.x) / d) * pace;
    this.puck.vy = ((at.y - spot.y) / d) * pace;
  }

  // Set plays after a draw
  /** The play for a clean win at five against five. No play leaves the game as it was. */
  private callPlay(t: Team, won: Skater, lost: Skater, spot: XY): Play | null {
    const foe = this.teams[1 - t.i];
    if (t.count !== 5 || foe.count !== 5 || t.pulled || foe.pulled || this.fours) return null;
    const best = (list: Skater[], k: "shooting" | "passing") =>
      Math.max(0, ...list.map((p) => p.r(k)));
    const backs = t.ice.filter((p) => p.back && p !== won);
    const play = pickPlay(
      t.tactics,
      drawZone(spot.x * this.dir(t.i)),
      {
        point: best(backs, "shooting"),
        wing: best(
          t.ice.filter((p) => !p.back && p !== won),
          "shooting",
        ),
        outlet: best(backs, "passing"),
        protect: t.plan === "protect",
        x: spot.x * this.dir(t.i),
      },
      this.rng,
    );
    if (!play) return null;
    const edge = won.r("faceoffs") + won.a("draws") - lost.r("faceoffs") - lost.a("draws");
    return this.rng() < cleanChance(edge) ? play : null;
  }
  /** Sets the play up and returns who gets the draw. */
  private startPlay(t: Team, play: Play, mates: Skater[], spot: XY): Skater | null {
    const d = this.dir(t.i),
      s = spot.y * d >= 0 ? 1 : -1;
    const slot = (n: number) => mates.find((p) => p.slot === n);
    const first = play === "Shot from the slot" ? slot(s > 0 ? 0 : 2) : slot(s > 0 ? 4 : 3);
    if (!first) return null;
    this.set = { i: t.i, play, first, s, step: 0, until: this.tick + 45 };
    return first;
  }
  /** What the carrier does while a play runs. False goes on as usual. */
  private runPlay(p: Skater, t: Team, x: number, press: number): boolean {
    const set = this.set!,
      d = this.dir(p.i),
      { play, s } = set;
    const mate = (n: number) => t.ice.find((q) => q.slot === n && q !== p && q.down <= this.tick);
    const done = () => {
      this.set = null;
      return true;
    };
    if (p !== set.first && set.step === 0) {
      this.set = null;
      return false;
    }
    switch (play) {
      case "Point shot":
      case "Shot from the slot":
        this.set = null;
        // A closed lane ends the play. The club keeps the puck.
        if (this.freedom(p, { x: NET * d, y: 0 }) < 1.6) return false;
        this.shoot(p, t, press, false);
        return true;
      case "Across to the far point": {
        if (set.step === 0) {
          const far = mate(s > 0 ? 3 : 4);
          if (!far) break;
          set.step = 1;
          this.send(p, far, t, press);
          return true;
        }
        this.set = null;
        // The defence has seen the pass, so he needs a wider lane.
        if (!p.back || this.freedom(p, { x: NET * d, y: 0 }) < 2.6) return false;
        this.shoot(p, t, press, false);
        return true;
      }
      case "Quick up the wing":
      case "Up the boards": {
        if (set.step === 1) {
          // He has speed and ice in front of him.
          this.set = null;
          this.aim = [x + 45, clamp(p.y * d, -28, 28)];
          this.decide = this.tick + 13;
          return true;
        }
        const list = play === "Up the boards" ? [mate(s > 0 ? 2 : 0)] : [mate(0), mate(2)];
        const open = list
          .filter((q): q is Skater => !!q && (q.x - p.x) * d > 6 && q.x * d < 24.5)
          .sort((a, b) => this.freedom(p, b) - this.freedom(p, a))[0];
        if (!open) break;
        set.step = 1;
        this.send(p, open, t, press);
        return true;
      }
      case "Dump it in":
        // Behind the red line a dump would be icing.
        if (x < 1) {
          this.aim = [x + 40, p.y * d * 0.9];
          this.decide = this.tick + 2;
          return true;
        }
        done();
        this.dump(p, t, d, p.y * d >= 0 ? 1 : -1);
        return true;
      case "Behind the net":
        if (set.step === 0) {
          set.step = 1;
          this.aim = [-95, s * 5];
          this.decide = this.tick + 15;
          return true;
        }
        break;
      case "Clear the zone":
        done();
        this.clearPuck(p, d, s, false, true);
        return true;
    }
    this.set = null;
    return false;
  }

  // Possession
  private flip(i: number, cause: Cause) {
    const side: Side = i ? "away" : "home";
    if (this.with !== side) this.changes[cause] = (this.changes[cause] ?? 0) + 1;
    if (this.set && this.set.i !== i) this.set = null;
    this.with = side;
  }
  private lose(cause: Cause) {
    this.holder = null;
    this.cause = cause;
    this.battle = 0;
  }
  private control(p: Skater, cause: Cause = this.cause) {
    const side: Side = p.i ? "away" : "home",
      t = this.teams[p.i];
    if (this.called && this.called.by.i === p.i)
      return this.whistle("Penalty.", this.called.by, this.dead.spot, 7);
    if (this.tagUp === side)
      return this.whistle("Offside.", p, this.dot(20 * this.dir(p.i), this.puck.y));
    if (this.with !== side) {
      if (this.loss && this.loss.by.i !== p.i && this.tick <= this.loss.until) {
        this.loss.by.stat.giveaways++;
        this.teams[1 - p.i].t.giveaways++;
        this.emit("giveaway", this.loss.by, `${this.name(this.loss.by)} gives the puck away.`, {
          other: p.id,
          x: this.puck.x,
          y: this.puck.y,
        });
        cause = "error";
      }
      this.flip(p.i, cause);
      this.since = this.tick;
      // A club that loses the puck for a moment and wins it back keeps its assists.
      const back = this.earlier?.i === p.i && this.tick <= this.earlier.until;
      const before = back ? this.earlier!.touches : [];
      this.earlier = { i: 1 - p.i, touches: this.touches, until: this.tick + 10 };
      this.touches = before;
    }
    this.loss = null;
    this.icing = null;
    this.tagUp = null;
    this.holder = p;
    this.flight = null;
    this.battle = 0;
    this.puck.z = 0;
    this.touches = this.touches.filter((q) => q !== p);
    this.touches.push(p);
    if (this.touches.length > 5) this.touches.shift();
    this.decide = this.tick + (t.special === "pp" ? 6 : 3) + Math.floor(this.rng() * 7);
    // A play is known beforehand, so it goes on at once.
    if (this.set) this.decide = Math.min(this.decide, this.tick + 3);
    this.plot(p, t);
  }
  private takeaway(p: Skater, from: Skater) {
    p.stat.takeaways++;
    this.teams[p.i].t.takeaways++;
    if (from.x * this.dir(from.i) < -25) this.teams[from.i].robbed++;
    this.loss = null;
    this.emit("takeaway", p, `${this.name(p)} takes the puck from ${this.name(from)}.`, {
      other: from.id,
      x: this.puck.x,
      y: this.puck.y,
    });
  }
  private loose(vx: number, vy: number, cause: Cause) {
    this.labSaveRebound = undefined;
    this.lose(cause);
    this.flight = null;
    this.puck.vx = vx;
    this.puck.vy = vy;
    this.puck.z = 0;
  }
  private nearest(i: number, at: XY, skip?: Skater): [Skater, number] {
    let best = this.teams[i].ice[0],
      d = Infinity;
    for (const p of this.teams[i].ice) {
      if (p === skip || p.down > this.tick) continue;
      const g = gap(p, at);
      if (g < d) {
        d = g;
        best = p;
      }
    }
    return [best, d];
  }

  // Puck carrier
  /** Picks where the carrier skates next, in the club's own frame. */
  private plot(p: Skater, t: Team) {
    const d = this.dir(p.i),
      x = p.x * d,
      y = p.y * d,
      s = y >= 0 ? 1 : -1,
      rng = this.rng;
    if (x < -25) {
      const b = t.tactics.breakout;
      const lane =
        b === "Up the boards"
          ? s * 34
          : b === "Reverse" && x < -65
            ? -s * 26
            : clamp(y * 0.7 + (rng() - 0.5) * 24, -30, 30);
      this.aim = [x + 40, lane];
    } else if (x < 25)
      this.aim = [
        x + 40,
        clamp(y + (rng() - 0.5) * 26 + (t.tactics.entry === "Carry in" ? s * 8 : 0), -33, 33),
      ];
    else if (p.slot === 3 || (p.slot === 4 && t.special !== "pp"))
      this.aim = [clamp(x + (rng() - 0.35) * 18, 34, 58), clamp(y + (rng() - 0.5) * 24, -32, 32)];
    else {
      const [, near] = this.nearest(1 - p.i, { x: p.x + 9 * d, y: p.y * 0.8 });
      const drive = near > 9 || rng() < 0.22 + (p.r("puck") + p.a("hands") - 75) * 0.004;
      if (drive && x < 82) this.aim = [84, clamp(y * 0.35, -9, 9)];
      else {
        const spots: Spot[] = [
          [76, s * 30],
          [58, s * 31],
          [68, s * 14],
        ];
        if (t.tactics.offence !== "Point shots")
          spots.push([94, s * (t.tactics.offence === "Behind the net" ? 4 : 12)]);
        this.aim = spots[Math.floor(rng() * spots.length)];
      }
    }
  }
  private carry(p: Skater) {
    const t = this.teams[p.i],
      d = this.dir(p.i),
      rng = this.rng;
    const heading = length(p.vx, p.vy) || 1;
    this.puck.x += (p.x + (p.vx / heading) * 2.6 - this.puck.x) * 0.6;
    this.puck.y += (p.y + (p.vy / heading) * 2.6 - this.puck.y) * 0.6;
    this.puck.vx = p.vx;
    this.puck.vy = p.vy;
    board(this.puck, 0.4, 0);
    const x = p.x * d;
    t.t.possession += DT;
    if (x > 25) t.t.zone += DT;
    if (this.challenge(p)) return;
    if (this.tick >= this.decide) this.choose(p, t, x);
    else if (rng() < 0.0005) this.fumble(p);
  }
  private fumble(p: Skater) {
    this.loss = { by: p, until: this.tick + 25 };
    this.loose(p.vx * 0.7 + (this.rng() - 0.5) * 16, p.vy * 0.7 + (this.rng() - 0.5) * 16, "error");
  }
  /** Checks on the carrier. Returns true when the puck is no longer on their stick. */
  private challenge(p: Skater): boolean {
    const rng = this.rng,
      foe = this.teams[1 - p.i];
    // Deep in the carrier's own end the forecheck decides how hard they come.
    const [stick, body] =
      p.x * this.dir(p.i) < -25 ? deepCheck(foe.tactics, this.teams[p.i].tactics) : [0, 1];
    for (const q of foe.ice) {
      if (q.busy > this.tick || q.down > this.tick) continue;
      const g = gap(p, q);
      if (g > 5.2) continue;
      const wall = Math.abs(p.y) > 33 || Math.abs(p.x) > 88;
      const closing = ((p.x - q.x) * (q.vx - p.vx) + (p.y - q.y) * (q.vy - p.vy)) / (g || 1);
      const phys =
        q.orders.physical === "Finish checks"
          ? 1.9
          : q.orders.physical === "Avoid contact"
            ? 0.25
            : 1;
      if (
        g < REACH &&
        closing > 7 &&
        rng() <
          0.0245 *
            body *
            phys *
            (wall ? 2 : 1) *
            (0.55 + (q.r("physical") + 3 * q.a("hitter")) / 160)
      ) {
        this.hit(q, p, closing, wall);
        if (this.phase !== "play") return true;
        if (rng() < 0.5 + (q.r("physical") + q.a("hitter") - p.r("puck") - p.a("edges") - 8*this.labDelta(p,"strength")) * 0.004) {
          this.loose(
            q.vx * 0.5 + (rng() - 0.5) * 18,
            q.vy * 0.5 + (rng() - 0.5) * 18,
            "loose puck",
          );
          return true;
        }
        return false;
      }
      // A stick check
      if (rng() > 0.2) continue;
      const risk =
        p.orders.risk === "Take risks" ? 0.05 : p.orders.risk === "Safe plays" ? -0.045 : 0;
      const press = (foe.plan === "press" ? 0.012 : 0) + stick;
      const extra = this.upBy(this.teams[p.i]) > 0 ? 0.045 : 0;
      const win = clamp(
        -extra +
          0.118 +
          (q.r("defence") + q.a("stick") - p.r("puck") + 5 * (this.labDelta(q,"stickChecking") - this.labDelta(p,"puckControl")) - p.a("hands") - p.a("edges") / 2) * 0.0035 +
          risk +
          press +
          (100 - p.energy) * 0.0006,
        0.02,
        0.4,
      );
      q.busy = this.tick + 8 + Math.floor(rng() * 8);
      if (rng() < win) {
        if (rng() < 0.12) {
          this.takeaway(q, p);
          this.control(q, "strip");
          q.busy = 0;
        } else
          this.loose(
            p.vx * 0.3 + (rng() - 0.5) * 24,
            p.vy * 0.3 + (rng() - 0.5) * 24,
            "loose puck",
          );
        return true;
      }
      // Beaten sticks catch hands and legs.
      const beaten = closing < 2 ? 1.6 : 1;
      // phys^0.3 has only three possible inputs. Avoid platform pow.
      const penaltyFactor =
        phys === 1.9 ? 1.2123445941619542 : phys === 0.25 ? 0.6597539553864471 : 1;
      if (rng() < 0.006 * beaten * penaltyFactor * (1.6 - q.r("defence") / 130)) {
        const k = rng();
        this.foul(
          q,
          p,
          k < 0.33
            ? "Tripping"
            : k < 0.57
              ? "Hooking"
              : k < 0.77
                ? "Slashing"
                : k < 0.93
                  ? "Holding"
                  : "High-sticking",
          k > 0.98 ? 4 : 2,
        );
        if (this.phase !== "play") return true;
      }
    }
    return false;
  }
  private hit(q: Skater, p: Skater, force: number, wall: boolean, late = false) {
    const rng = this.rng,
      t = this.teams[q.i];
    q.stat.hits++;
    t.t.hits++;
    const big = force > 21;
    this.emit("hit", q, `${this.name(q)} ${big ? "hammers" : "checks"} ${this.name(p)}.`, {
      other: p.id,
      x: p.x,
      y: p.y,
      importance: big ? 1 : 0,
      from: this.from(),
    });
    const balance = this.phase === "play" && this.clock >= 0 && !p.goalie ? this.labDelta(p, "balance") : 0;
    p.down = this.tick + (big ? 14 : 7) - Math.sign(balance) * Math.round(Math.abs(balance) * (big ? 2 : 1));
    p.vx = p.vx * 0.2 + q.vx * 0.3;
    p.vy = p.vy * 0.2 + q.vy * 0.3;
    p.energy = Math.max(5, p.energy - 3);
    q.busy = this.tick + 30;
    q.vx *= 0.4;
    q.vy *= 0.4;
    this.maybeHurt(p, 0.0022 + (big ? 0.004 : 0));
    this.maybeHurt(q, (0.0016 + (big ? 0.003 : 0)) * this.hardness(q));
    const k = rng();
    const wild = q.orders.physical === "Finish checks" ? 1.5 : 1;
    if (k < (0.016 + (big ? 0.03 : 0) + (late ? 0.02 : 0)) * wild) {
      const bad = rng();
      const kind = late
        ? "Interference"
        : wall && bad < 0.55
          ? "Boarding"
          : bad < 0.7
            ? "Roughing"
            : bad < 0.88
              ? "Charging"
              : "Illegal check to the head";
      const serious =
        kind === "Illegal check to the head"
          ? 0.3
          : kind === "Boarding" || kind === "Charging"
            ? 0.07
            : 0;
      const major = rng() < serious;
      this.foul(q, p, kind, major ? 5 : 2, major);
    } else if (big && k > 0.982 && !this.called) this.fight(q, p);
  }
  private fight(a: Skater, b: Skater) {
    const t = this.teams[b.i];
    const tough = t.ice.reduce(
      (x, y) => (y.sheet.ratings.physical > x.sheet.ratings.physical ? y : x),
      b,
    );
    this.dead.spot = this.dot(20 * Math.sign(this.puck.x || 1), this.puck.y);
    for (const [p, q] of [
      [a, tough],
      [tough, a],
    ] as const)
      this.penalise(p, q, "Fighting", 5, false, false);
    for (const p of [a, tough]) this.maybeHurt(p, 0.05);
    this.whistle("Play stops for a fight.", a, this.dead.spot, 10, 1);
  }
  /**
   * What a hard style costs the one who hits: about 1 on average, more for those who live from it.
   * Style is how physical a player is next to his own skill, because stars rate high in everything.
   */
  private hardness(p: Skater) {
    const order = p.orders.physical,
      r = p.sheet.ratings;
    const style = r.physical - (r.shooting + r.passing + r.puck) / 3 + (p.back ? -7.5 : 3.5);
    return (
      clamp(1 + style * 0.13, 0.2, 3) *
      (order === "Finish checks" ? 1.2 : order === "Avoid contact" ? 0.8 : 1)
    );
  }
  private maybeHurt(p: Skater, chance: number) {
    if (
      this.rng() >= chance * (p.sheet.fragility ?? 1) ||
      this.setup.rules.injuries === false ||
      p.hurt
    )
      return;
    const t = this.teams[p.i];
    // The last goalie standing plays on.
    if (p.goalie && !t.roster.some((q) => q.goalie && q !== p && !q.hurt)) return;
    const roll = this.rng();
    const [description, base] = hurts[Math.floor(roll * Math.sqrt(roll) * hurts.length)];
    const days = Math.max(1, Math.round(base * (0.4 + this.rng() * 1.5)));
    p.hurt = true;
    this.injuries.push({ player: p.id, description, days });
    this.emit("injury", p, `${this.name(p)} leaves the game. ${description}.`, {
      days,
      importance: 1,
      x: p.x,
      y: p.y,
    });
    if (p.goalie) t.wantGoalie = t.roster.find((q) => q.goalie && q !== p && !q.hurt)!;
  }
  /** Check both pursuit and a potential passing partner arriving alongside. */
  private alone(p: Skater, d: number, t: Team, foe: Team) {
    const behind = (q: Skater) => {
      const lead = (p.x - q.x) * d;
      return lead > 5 && lead + (p.vx - q.vx) * d * AHEAD > 5;
    };
    return foe.ice.every(behind) && t.ice.every((q) => q === p || behind(q));
  }

  /** Check the next second of the rush, including a checker cutting across the lane. */
  private openEntry(p: Skater, t: Team, x: number, press: number) {
    const d = this.dir(p.i),
      speed = d * p.vx;
    if (x < 0 || x > 38 || speed < 12 || press > 0.22 || t.pulled) return false;
    if (x <= 25 && t.ice.some((q) => q !== p && q.x * d > 25.5)) return false;
    return this.teams[1 - p.i].ice.every((q) => {
      const dx = q.x - p.x,
        dy = q.y - p.y,
        vx = q.vx - p.vx,
        vy = q.vy - p.vy;
      const time = clamp(-(dx * vx + dy * vy) / (vx * vx + vy * vy || 1), 0, 1);
      return length(dx + vx * time, dy + vy * time) > 9;
    });
  }
  private choose(p: Skater, t: Team, x: number) {
    const rng = this.rng,
      d = this.dir(p.i),
      foe = this.teams[1 - p.i];
    const [, near] = this.nearest(1 - p.i, p);
    const press = clamp((13 - near) / 9, 0, 1);
    this.decide = this.tick + 7 + Math.floor(rng() * 9);
    // The clock is nearly out and the puck will not get anywhere.
    if (this.clock < 8) return;
    if (this.set && this.tick > this.set.until) this.set = null;
    if (this.set && this.runPlay(p, t, x, press)) return;
    const killing = t.count < foe.count && !t.pulled && !foe.pulled && !this.threes;
    const slip = 0.004 + (78 - p.r("puck")) * 0.0004 + (p.orders.risk === "Take risks" ? 0.01 : 0);
    if (press < 0.2 && rng() < slip) return this.fumble(p);
    if (x > 25) {
      if (x < 88.5 && this.look(p, t, press)) return;
      // With no clean rush left, use the boards to burn time. Reassess on the next decision.
      if (
        killing &&
        (p.back || press > 0.25 || Math.abs(p.y) > 18) &&
        rng() < (t.tactics.penaltyKill === "Aggressive" ? 0.3 : 0.65)
      ) {
        this.aim = [90, p.y * d > 0 ? 36 : -36];
        return;
      }
      const keep = p.back ? 0.24 : 0.34;
      if (rng() > keep || press > 0.6) if (this.pass(p, t, press)) return;
      this.plot(p, t);
      return;
    }
    const s = p.y * d >= 0 ? 1 : -1;
    const shorthanded = t.count < foe.count;
    if (x < -25) {
      const clear = shorthanded
        ? 0.28
        : 0.075 + (t.plan === "protect" ? 0.12 : 0) + (p.orders.risk === "Safe plays" ? 0.06 : 0);
      if (press > 0.45 && rng() < clear + press * 0.08) return this.clearPuck(p, d, s, shorthanded);
      if (rng() < 0.42 + press * 0.3) if (this.pass(p, t, press)) return;
      this.plot(p, t);
      return;
    }
    // Neutral zone
    const block = foe.ice.filter(
      (q) => (q.x - p.x) * d > 0 && (q.x - p.x) * d < 26 && Math.abs(q.y - p.y) < 16,
    ).length;
    const entry = t.tactics.entry;
    if (
      killing &&
      foe.ice.some((q) => q.x * d > x + 4 && Math.abs(q.y - p.y) < 22) &&
      rng() < (t.tactics.penaltyKill === "Aggressive" ? 0.18 : 0.48)
    )
      return this.clearPuck(p, d, s, true);
    if (x > 1) {
      const base =
        entry === "Dump and chase"
          ? block || press > 0.3
            ? 0.47
            : 0.11
          : entry === "Carry in"
            ? 0.07
            : entry === "Drop pass"
              ? 0.13
              : 0.22;
      const early = t.ice.some((q) => q !== p && q.x * d > 27);
      const three = t.count === 3 && foe.count === 3 && !t.pulled && !foe.pulled;
      const free = this.openEntry(p, t, x, press);
      // Three skaters have more room to regroup. A tired unit facing a closed lane
      // can buy time for a line change once the carrier has crossed centre.
      const change =
        three &&
        !free &&
        (block > 0 || press > 0.32) &&
        t.ice.some((q) => this.tick - q.shiftStart >= this.shiftLimit(t, q));
      const dumpChance =
        base * (0.35 + block * 0.4) +
        (early ? 0.45 : 0) +
        (t.plan === "protect" ? 0.15 : 0) -
        (t.special === "pp" ? 0.12 : 0);
      const chance = !three
        ? dumpChance
        : free
          ? 0
          : change
            ? Math.min(0.85, dumpChance + 0.22)
            : early
              ? dumpChance
              : dumpChance * 0.5;
      if (rng() < chance) return this.dump(p, t, d, s);
      if (entry === "Drop pass" && x > 8 && (block > 0 || press > 0.2) && rng() < 0.42) {
        const back = t.ice
          .filter((q) => q !== p && q.down <= this.tick && (q.x - p.x) * d < -5 && gap(q, p) <= 23)
          .sort((a, b) => gap(a, p) - gap(b, p))[0];
        if (back && !free) return this.send(p, back, t, press);
      }
    }
    // No way through: turn it back to a defenseman and come again.
    if (block > 1 && x > -22 && t.plan !== "protect" && rng() < 0.35) {
      const out = t.ice.find(
        (q) =>
          q !== p &&
          q.back &&
          q.down <= this.tick &&
          (p.x - q.x) * d > 6 &&
          gap(p, q) < 45 &&
          this.freedom(p, q) > 6,
      );
      if (out && !this.openEntry(p, t, x, press)) return this.send(p, out, t, press);
    }
    if (rng() < 0.25 + press * 0.3) if (this.pass(p, t, press)) return;
    this.plot(p, t);
  }
  private launch(p: Skater, to: XY, speed: number) {
    const g = gap(this.puck, to) || 1;
    this.release = { by: p, at: this.tick };
    this.puck.vx = ((to.x - this.puck.x) / g) * speed;
    this.puck.vy = ((to.y - this.puck.y) / g) * speed;
  }
  private clearPuck(p: Skater, d: number, s: number, shorthanded: boolean, planned = false) {
    const rng = this.rng;
    if (rng() < 0.006) {
      this.foul(p, undefined, "Delay of game");
      if (this.phase !== "play") return;
    }
    const long = rng() < (shorthanded ? 0.75 : planned ? 0.05 : 0.14);
    this.loose(0, 0, "clear");
    this.launch(
      p,
      { x: this.puck.x + 90 * d, y: s * d * 41 },
      long ? 104 + rng() * 14 : 48 + rng() * 26,
    );
    if (!shorthanded) this.icing = p.i ? "away" : "home";
  }
  private dump(p: Skater, t: Team, d: number, s: number) {
    const cross = this.rng() < 0.35 ? -s : s;
    this.loose(0, 0, "dump");
    this.launch(p, { x: 91 * d, y: cross * d * (26 + this.rng() * 12) }, 58 + this.rng() * 14);
    t.t.entries++;
    this.emit("entry", p, `${this.name(p)} dumps the puck in.`, {
      x: p.x,
      y: p.y,
      outcome: "dumped",
    });
  }
  private chem(p: Skater) {
    const t = this.teams[p.i];
    if (t.special || t.reduced || this.threes) return 0;
    const v = p.slot < 3 ? t.chemistry.forwards[t.line] : t.chemistry.defence[t.pair];
    // Linemates of a leader play a little better together.
    let lead = 0;
    for (const q of t.ice) if (q !== p) lead = Math.max(lead, q.a("leader"));
    return ((v ?? 50) - 50) / 50 + lead * 0.02;
  }
  /** Picks a teammate by how open they are, how clear the lane is and what it gains. */
  private pass(p: Skater, t: Team, press: number): boolean {
    const d = this.dir(p.i),
      foe = this.teams[1 - p.i],
      inZone = p.x * d > 25;
    // Assistants run the power play, so their units read it better.
    const vision =
      1.25 -
      (p.r("passing") + p.a("tape")) / 160 -
      this.chem(p) * 0.25 -
      (t.count > foe.count ? (t.staff.assistants - 60) * 0.012 : 0);
    // Nobody can go in while a teammate is still in the zone.
    const early = !inZone && t.ice.some((q) => q !== p && q.x * d > 25.5);
    const pp = (t.special === "pp" || t.pulled) && inZone;
    let best: { player: Skater; at: XY } | null = null,
      top = -0.2;
    for (const q of t.ice) {
      if (q === p || q.down > this.tick) continue;
      const g = gap(p, q);
      if (g < 9 || g > 115) continue;
      const time = g / 62;
      const at = { x: q.x + q.vx * time, y: q.y + q.vy * time };
      if (early && at.x * d > 23 && this.rng() < 0.94) continue;
      let open = 30,
        clear = 20;
      for (const o of foe.ice) {
        open = Math.min(open, gap(o, at));
        const [far, u] = lane(o, p, at);
        if (u > 0.08) clear = Math.min(clear, far);
      }
      const gain = ((at.x - p.x) * d) / 60;
      let v =
        (0.85 * Math.min(open, 14)) / 14 +
        ((pp ? 2.4 : 1.15) * Math.min(clear, 7)) / 7 +
        gain * (inZone ? 0.12 : 0.62) -
        g / 170;
      if (inZone && at.x * d < 88) {
        const c = netView(at, d);
        v += goalChance({ ...c, pressure: open < 5 ? 1 : 0 }) * (pp ? 8 : 5);
        if (at.x * d < 27.5) continue;
      }
      if (p.orders.risk === "Take risks") v += gain * 0.35 + (inZone ? 0.1 : 0);
      if (p.orders.risk === "Safe plays") v += Math.min(clear, 7) * 0.07 - gain * 0.2;
      if (t.tactics.breakout === "Stretch pass" && !inZone && gain > 0.7) v += 0.1;
      if (inZone && !t.special) {
        // Overload keeps the puck on one side. Behind the net looks for the slot from below.
        if (t.tactics.offence === "Overload" && at.y * p.y > 0 && g < 32) v += 0.3;
        if (t.tactics.offence === "Behind the net" && p.x * d > 86 && at.x * d < 82 && !q.back)
          v += 0.25;
      }
      if (pp) {
        // The umbrella works from the point, the overload along one side.
        if (t.tactics.powerPlay === "Umbrella" && at.x * d < 58) v += 0.3;
        if (t.tactics.powerPlay === "Overload" && at.y * p.y > 0 && g < 34) v += 0.3;
      }
      if (inZone && q.back) {
        const usePoint = t.tactics.offence === "Point shots" && !t.special && clear > 5 && open > 9;
        v += usePoint ? -0.12 : -0.45;
      }
      v += (this.rng() - 0.5) * (pp ? 0.6 : 1.1) * vision;
      if (v > top) {
        top = v;
        best = { player: q, at };
      }
    }
    if (!best || top < 0.45 - press * 0.5) return false;
    // A free teammate well behind the rush is not a reason to surrender a
    // clear entry. Still allow lateral support and a faster skater arriving.
    if ((p.x - best.at.x) * d > 3 && this.openEntry(p, t, p.x * d, press)) {
      this.aim = [p.x * d + 32, clamp((p.y + p.vy * AHEAD) * d, -34, 34)];
      return true;
    }
    // A trailing outlet can be wide open without offering a better chance.
    // Compare the projected catch with a solo drive, after normal shot selection.
    const x = p.x * d,
      speed = p.vx * d;
    const finish = x >= NET - 20 && Math.abs(p.y) < 10;
    // In three-on-three OT a regroup is still useful under pressure or
    // before reaching the slot. A skater already there can finish at low speed.
    const otFinish =
      this.threes && t.count === 3 && foe.count === 3 && finish && speed > 0 && press === 0;
    if (
      ((t.count === 5 && foe.count === 5 && speed >= 15) || otFinish) &&
      !t.pulled &&
      !foe.pulled &&
      x > NET - 35 &&
      x < NET - 8 &&
      Math.abs(p.y + p.vy * AHEAD) <= 12 &&
      Math.abs(p.y) <= Math.min(12, NET - x) &&
      this.alone(p, d, t, foe)
    ) {
      if (
        best.at.x * d < x - 4 &&
        goalChance(netView(best.at, d)) <
          goalChance({ ...netView(p, d), breakaway: true, pressure: press })
      ) {
        if (finish) this.shoot(p, t, press, false);
        else {
          // Leave a stopping distance in front of the keeper. The steering
          // controller slows on approach and the skater still carries momentum.
          const stop = (speed * speed) / (2 * SKATER_GRIP);
          const slot = clamp(foe.goalie.x * d - stop, NET - 18, NET - 10);
          this.aim = [slot, p.y * d * 0.35];
          // Already too close to slow down? Read the angle and pursuit again
          // before the puck reaches the crease, without forcing a shot.
          if (x + stop >= NET - 8) {
            const ticks = Math.floor(((NET - 8 - x) / speed) * TICKS);
            this.decide = Math.min(this.decide, this.tick + Math.max(1, ticks));
          }
        }
        return true;
      }
    }

    this.send(p, best.player, t, press);
    return true;
  }
  private send(p: Skater, q: Skater, t: Team, press: number) {
    const g = gap(this.puck, q),
      speed = clamp(46 + g * 0.35, 48, 76);
    const time = g / speed;
    const wild =
      (0.045 + press * 0.05) * (1.75 - (this.skillBlend(p.r("passing"),this.labDelta(p,"passing")) + p.a("tape")) / 100 - this.chem(p) * 0.35);
    const off = (this.rng() + this.rng() + this.rng() - 1.5) * wild * g;
    const at = { x: q.x + q.vx * time * 0.9, y: q.y + q.vy * time * 0.9, vx: 0, vy: 0 };
    const dx = at.x - this.puck.x,
      dy = at.y - this.puck.y,
      n = length(dx, dy) || 1;
    at.x -= (dy / n) * off;
    at.y += (dx / n) * off;
    board(at, 1.5, 0);
    p.stat.passes++;
    t.t.passes++;
    this.holder = null;
    this.flight = {
      kind: "pass",
      from: p,
      to: q,
      at,
      until: this.tick + Math.ceil((gap(this.puck, at) / speed) * TICKS) + 5,
      start: { x: this.puck.x, y: this.puck.y },
      forced: press > 0.45,
      tried: new Set(),
    };
    this.launch(p, at, speed);
    if (
      p.x * this.dir(p.i) < 0 &&
      at.x * this.dir(p.i) > 30 &&
      t.count >= this.teams[1 - p.i].count
    )
      this.icing = p.i ? "away" : "home";
  }
  private passed(f: Pass, receiver: Skater | null, at: XY) {
    if (f.free) return;
    const t = this.teams[f.from.i];
    if (receiver) {
      f.from.stat.passesCompleted++;
      t.t.passesCompleted++;
    }
    // Another teammate can reach the pass first. Only failures name the intended target.
    const target = receiver ?? f.to;
    this.emit("pass", f.from, `${this.name(f.from)} to ${this.name(target)}.`, {
      other: target.id,
      x: f.start.x,
      y: f.start.y,
      to: { x: at.x, y: at.y },
      outcome: receiver ? "complete" : "failed",
    });
  }
  private flyPass(f: Pass) {
    const rng = this.rng,
      foe = this.teams[1 - f.from.i],
      t = this.teams[f.from.i];
    const d = this.dir(f.from.i),
      read = f.free ? 0 : readPass(foe.tactics, this.puck.x * d, this.puck.y * d > 0),
      inside = this.puck.x * d > 25;
    if (!f.free)
      for (const q of foe.ice) {
        if (q.down > this.tick || f.tried.has(q)) continue;
        const g = gap(q, this.puck);
        if (g > 3.4) continue;
        f.tried.add(q);
        const sharp =
          (this.upBy(t) > 0 ? 0.175 : 0.225) +
          (t.count === foe.count ? read + (inside ? crowded(t.tactics) : 0) : 0) +
          (t.count > foe.count
            ? readPowerPlay(foe.tactics, this.puck.x * d) +
              // Everyone on one side is easy to read.
              (inside && t.tactics.powerPlay === "Overload" ? 0.04 : 0)
            : 0) +
          (this.skillBlend(q.r("defence"),this.labDelta(q,"interception")) + q.a("stick") - 72) * 0.004 +
          (foe.staff.coach - 60) * 0.0006 +
          (t.count > foe.count ? (foe.staff.assistants - 60) * 0.0025 : 0) +
          // A stretch pass goes through more bodies and gives them time to read it.
          (t.tactics.breakout === "Stretch pass" && gap(f.start, this.puck) > 25 ? 0.4 : 0);
        if (rng() > sharp) continue;
        this.passed(f, null, this.puck);
        this.flight = null;
        if (rng() < 0.17) {
          // A read pass is taken away. One thrown to a waiting defender without pressure is given.
          if (f.forced || length(q.vx, q.vy) > 11) this.takeaway(q, f.from);
          else this.loss = { by: f.from, until: this.tick + 1 };
          this.control(q, "interception");
        } else
          this.loose(
            this.puck.vx * 0.25 + (rng() - 0.5) * 26,
            this.puck.vy * 0.25 + (rng() - 0.5) * 26,
            "loose puck",
          );
        return;
      }
    for (const q of t.ice) {
      if (q === f.from || q.down > this.tick) continue;
      const g = gap(q, this.puck);
      if (g > (q === f.to ? 4 : 2.4)) continue;
      if (rng() < (q === f.to ? 0.5 + q.r("puck") * 0.0035 + this.chem(q) * 0.09 : 0.3)) {
        this.passed(f, q, this.puck);
        this.caught = this.tick;
        const across = Math.abs(f.start.y - this.puck.y) > 13 && !f.free;
        const x = q.x * this.dir(q.i);
        this.control(q, this.cause);
        if (this.phase === "play" && x > 45 && x < 86) this.quick(q, t, across);
        return;
      }
    }
    if (this.tick >= f.until) {
      this.passed(f, null, this.puck);
      this.flight = null;
      if (!f.forced) this.loss = { by: f.from, until: this.tick + 20 };
      this.loose(this.puck.vx * 0.8, this.puck.vy * 0.8, "loose puck");
    }
  }

  // Shooting
  private freedom(p: Skater, to: XY) {
    let d = 30;
    for (const q of this.teams[1 - p.i].ice) {
      const [far, u] = lane(q, p, to);
      if (u > 0.05 && u < 0.92) d = Math.min(d, far);
    }
    return d;
  }
  private lift(p: Skater) {
    const t = this.teams[p.i],
      foe = this.teams[1 - p.i];
    return (
      (t.count === foe.count ? 0.18 : 0.62) +
      (this.upBy(t) > 0 ? 0.02 : t.count < foe.count ? -0.1 : 0) +
      (p.i === 0 ? 0.035 : -0.035) -
      (foe.staff.goalies - 60) * 0.0035
    );
  }
  /** One look at the net. True when the puck was shot. */
  private look(p: Skater, t: Team, press: number): boolean {
    const d = this.dir(p.i),
      foe = this.teams[1 - p.i],
      view = netView(p, d);
    if (view.distance > 68 && !foe.pulled) return false;
    // From the far half a miss is icing, so a club brings the puck out first.
    const value = foe.pulled
      ? view.distance > 88
        ? 0
        : openNet(view) * 0.2
      : goalChance({ ...view, pressure: press });
    let want =
      -0.028 +
      value * 2.1 +
      shotPreference(t.tactics.shooting, value) +
      (p.orders.shooting === "Shoot more" ? 0.05 : p.orders.shooting === "Shoot less" ? -0.07 : 0) +
      (p.r("shooting") - 75 + 5 * this.labDelta(p,"shotVolume")) * 0.0025;
    if (t.tactics.offence === "Point shots" && p.back && !t.special) {
      const screened = t.ice.some(
        (q) => q !== p && q.down <= this.tick && q.x * d < NET && netView(q, d).distance < 14,
      );
      want += screened ? 0.08 : -0.08;
    }
    if (t.plan === "press") want += 0.05;
    if (t.plan === "protect") want -= 0.05;
    if (p.back) want += 0.17;
    // A power play has time to wait for a good look.
    if (t.special === "pp") want += value * 0.8;
    if (t.special === "pp" && t.tactics.powerPlay === "Umbrella" && view.distance > 32) want += 0.1;
    if (t.special === "pk") want *= 0.6;
    if (this.threes) want += 0.08;
    if (view.angle > 62) want *= 0.35;
    if (this.freedom(p, { x: NET * d, y: 0 }) < 2.2) want *= 0.62;
    if (this.tick < this.rebound) want += 0.35;
    if (this.clock < 40) want += 0.3;
    if (this.rng() >= want) return false;
    this.shoot(p, t, press, false);
    return this.phase !== "play" || !this.holder;
  }
  /** The pass came from below the goal line. */
  private low(p: Skater) {
    const from = this.touches.at(-2);
    return !!from && from.i === p.i && from.x * this.dir(p.i) > 84;
  }
  /** A shot straight off a pass. */
  private quick(p: Skater, t: Team, across: boolean) {
    const view = netView(p, this.dir(p.i));
    const [, near] = this.nearest(1 - p.i, p);
    if (view.angle > 58 || view.distance > 55) return;
    const chance =
      0.13 +
      (across ? 0.2 : 0) +
      (view.distance < 30 ? 0.1 : 0) +
      (t.special === "pp" || t.pulled ? 0.09 : 0) +
      (t.special === "pp" && t.tactics.powerPlay === "Umbrella" && view.distance > 32 ? 0.24 : 0) +
      (t.special === "pp" && t.tactics.powerPlay === "Overload" && view.distance < 25 ? 0.3 : 0) +
      (!t.special && t.tactics.offence === "Overload" && view.distance < 28 ? 0.05 : 0) +
      (!t.special && t.tactics.offence === "Behind the net" && this.low(p) ? 0.04 : 0) +
      (t.tactics.shooting === "Work for the best chance" ? 0.03 : 0);
    if (this.rng() < chance) this.shoot(p, t, clamp((13 - near) / 9, 0, 1) * 0.8, across);
  }

  private tipCandidate(t:Team,p:Skater,d:number){
    let best:Skater|undefined,bestGap=REACH;
    for(const q of t.ice){
      if(q===p||q.goalie||q.down>this.tick||q.x*d>=88||netView(q,d).distance>=14)continue;
      const [r,u]=lane(q,this.puck,{x:d*NET,y:0});
      if(u<=0||u>=1||r>bestGap)continue;
      if(r===bestGap&&best&&best.id<q.id)continue;
      best=q;bestGap=r;
    }
    return best;
  }
  private insideShare(p:Skater,q:Skater){
    if(p.i===q.i||p.goalie||q.goalie||this.phase!=="play"||this.clock<0||
       p.down>this.tick||q.down>this.tick||!this.holder||this.holder===p||this.holder===q)return 0;
    const i=this.holder.i,a=p.i===i?p:q,d=this.dir(i);
    if(a.x*d>=88||netView(a,d).distance>=14||this.holder.x*d<25)return 0;
    return (a===p?1:-1)*.25*this.labDelta(a,"netFront");
  }
  private shoot(p: Skater, t: Team, press: number, oneTimer: boolean) {
    const rng = this.rng,
      d = this.dir(p.i),
      foe = this.teams[1 - p.i],
      view = netView(p, d);
    // Someone in front may get a stick on a long one.
    if (view.distance > 32 && !oneTimer && !foe.pulled) {
      const screen = t.ice.find(
        (q) => q !== p && q.down <= this.tick && netView(q, d).distance < 14 && q.x * d < 88,
      );
      if (screen && rng() < 0.04 + (t.tactics.offence === "Net-front" ? 0.02 : 0)) {
        const g = gap(this.puck, screen);
        this.holder = null;
        this.flight = {
          kind: "pass",
          from: p,
          to: screen,
          at: { x: screen.x, y: screen.y },
          until: this.tick + Math.max(2, Math.ceil((g / 95) * TICKS)),
          start: { x: this.puck.x, y: this.puck.y },
          forced: true,
          tried: new Set(),
          free: true,
          tip: true,
        };
        this.launch(p, screen, 95);
        return;
      }
    }
    // The stick is on the side a player shoots from. The other side in close is a backhand.
    const hand = p.sheet.shoots === "L" ? -1 : 1;
    const off = p.y * d * hand > 3 && p.vy * d * hand < -4;
    const type: ShotType = oneTimer
      ? "One-timer"
      : off && view.distance < 30 && rng() < 0.6
        ? "Backhand"
        : view.distance > 42
          ? rng() < 0.45 && press < 0.7
            ? "Slap shot"
            : "Wrist shot"
          : rng() < (press > 0.5 ? 0.5 : 0.26)
            ? "Snap shot"
            : "Wrist shot";
    const open = !foe.ice.some((q) => (q.x - p.x) * d > -2);
    this.fire(
      p,
      t,
      type,
      press,
      view,
      open && press < 0.7 && view.distance > 8 && view.distance < 40,
    );
  }
  /** The shooting ability that fits this shot */
  private gift(p: Skater, type: ShotType, rebound: boolean) {
    return type === "Tip" || rebound
      ? p.a("net") * 2
      : type === "Slap shot" || type === "One-timer"
        ? p.a("cannon") * 1.6
        : type === "Backhand"
          ? p.a("hands")
          : p.a("release") * 1.6;
  }
  private fire(
    p: Skater,
    t: Team,
    type: ShotType,
    press: number,
    view: { distance: number; angle: number },
    breakaway: boolean,
  ) {
    const rng = this.rng,
      d = this.dir(p.i),
      foe = this.teams[1 - p.i],
      keeper = foe.pulled ? undefined : foe.goalie;
    const rebound = this.tick < this.rebound;
    const from = { x: this.puck.x, y: this.puck.y };
    const goal = { x: NET * d, y: 0 };
    const chance = {
      ...view,
      type,
      rebound,
      breakaway,
      pressure: press * (1 - p.a("power") * 0.03),
      lift: this.lift(p),
    };
    // What the chance is worth to an average shooter against an average goalie. Statistics keep this
    // one, so goals above it are finishing and goals below it are goaltending.
    const open = openNet(view);
    const xg = keeper ? goalChance({ ...chance, edge: -5.5 }) : open;
    let blocker: Skater | undefined;
    if (type !== "Tip")
      for (const q of foe.ice) {
        if (q.down > this.tick) continue;
        const [far, u] = lane(q, p, goal);
        if (u < 0.06 || u > 0.93 || far > 3.4) continue;
        const brave =
          0.445 +
          (q.r("defence") + 5 * this.labDelta(q,"blocking") + q.a("block") * 1.5 - 75) * 0.004 +
          (foe.tactics.coverage === "Collapse" ? 0.07 : 0) +
          (foe.tactics.penaltyKill === "Wedge" && foe.count < t.count ? 0.09 : 0) +
          expected(t.tactics.shooting, p.orders.shooting) +
          (foe.plan === "protect" ? 0.06 : 0);
        if (rng() < brave * (far < 1.8 ? 1.25 : 0.7) * (type === "One-timer" ? 0.8 : 1)) {
          blocker = q;
          break;
        }
      }
    const wide = clamp(
      0.285 +
        view.distance * 0.0022 +
        press * 0.09 - (press > 0 ? 0.01 * Math.min(1,press) * this.labDelta(p,"composure") : 0) -
        (p.r("shooting") - 75 + 5 * (type === "Wrist shot" ? this.labDelta(p,"wristAccuracy") : type === "Snap shot" ? this.labDelta(p,"snapAccuracy") : type === "Slap shot" ? this.labDelta(p,"slapAccuracy") : 0)) * 0.003 +
        (type === "Tip" ? 0.12 : 0),
      0.12,
      0.55,
    );

    const outcome = blocker ? "blocked" : !keeper ? (rng()<open?"goal":"missed")
      : from.x*d>=NET || rng()<wide*(1-goalChance({distance:view.distance,angle:view.angle})) ? "missed" : "pending";
    const post = outcome === "missed" && rng() < 0.075;
    const to: XY = blocker
      ? { x: blocker.x, y: blocker.y }
      : outcome === "goal"
        ? { x: (NET + 1.5) * d, y: (rng() - 0.5) * 5.2 }
        : outcome === "pending" ? { x:goal.x, y:(rng()-.5)*5.7*(type==="One-timer"||type==="Tip" ? .72+.28*rng() : 1) }
          : post
            ? { x: NET * d, y: rng() < 0.5 ? 3 : -3 }
            : { x: (NET + 7) * d, y: (rng() < 0.5 ? -1 : 1) * (4.5 + rng() * 9) };
    let rise: number | undefined;
    if (outcome==="pending" && type!=="One-timer" && type!=="Tip" && !rebound) {
      const g=keeper!, far=Math.hypot(goal.x-from.x,from.y), toward=(goal.x-from.x)/(g.x-from.x||1);
      const between=toward>0 ? clamp(from.y+(g.y-from.y)*toward,-2.6,2.6) : 0;
      let most=-Infinity, spot={y:0,z:2};
      for (const s of [{y:-2.5,z:.3},{y:2.5,z:.3},{y:-2.5,z:3.5},{y:2.5,z:3.5},{y:between,z:.2}]) {
        const h=this.plane({from,to:{x:goal.x,y:s.y},rise:s.z,start:0,end:Math.max(1,Math.round(far/9.8))} as Attempt,g,false);
        if (h.separation-h.reach>most) { most=h.separation-h.reach; spot=s; }
      }
      const sd=far*0.577350*(1+press)*(1+Math.max(0,...[...foe.ice,...t.ice].map(q=>{
        const [r,u]=lane(q,p,goal);return q!==p && u>.45 && u<.98 ? clamp((3-r)/2,0,1) : 0;
      })));
      // Misses are drawn above, so only errors that stay inside the net count here.
      for (let n=0;n<40;n++) {
        // Three draws are near enough to normal, and the same on every machine.
        const y=spot.y+(rng()+rng()+rng()-1.5)*2*sd, z=spot.z+(rng()+rng()+rng()-1.5)*2*sd;
        if (Math.abs(y)<=2.85 && z>=.1 && z<=3.9) { to.y=y; rise=z; break; }
      }
    }
    const speed =
      type === "Slap shot"
        ? 128
        : type === "One-timer"
          ? 118
          : type === "Tip"
            ? 72
            : type === "Backhand"
              ? 76
              : 98;
    const ticks = Math.max(1, Math.round((gap(from, to) / (speed + 3 * (type === "Wrist shot" ? this.labDelta(p,"wristPower") : type === "Snap shot" ? this.labDelta(p,"snapPower") : type === "Slap shot" ? this.labDelta(p,"slapPower") : 0))) * TICKS));
    if (ticks >= this.clock) {
      // It would not beat the buzzer.
      this.loose(0, 0, "loose puck");
      return this.launch(p, to, 60);
    }
    this.holder = null;
    this.release = { by: p, at: this.tick };
    this.flight = {
      kind: "shot",
      by: p,
      type,
      xg,

      outcome,

      previous: keeper ? {x:keeper.x,y:keeper.y} : undefined,      seconds: gap(from,to)/speed,
      read: outcome==="pending" ? (rng()+rng()+rng()-1.5)*2 : 0,
      cover: outcome==="pending" ? Math.max(0,...[...foe.ice,...t.ice].map(q=>{
        const [r,u]=lane(q,p,to);return q!==p && u>.45 && u<.98 ? clamp((3-r)/2,0,1) : 0;
      })) : 0,
      screened: outcome==="pending" && [...foe.ice,...t.ice].some(q=>{
        const [r,u]=lane(q,p,to);return q!==p && u>.45 && u<.98 && r<2;
      }),
      post,
      blocker,
      keeper,
      from,
      to,
      start: this.tick,
      end: this.tick + ticks,
      rise: rise !== undefined ? rise : rng() < 0.5 ? 0.1 + rng() : 1.1 + rng() * 2.8,
      rebound,
      breakaway,
    };
    this.puck.vx = ((to.x - from.x) / ticks) * TICKS;
    this.puck.vy = ((to.y - from.y) / ticks) * TICKS;
    if(keeper&&!blocker)this.observe238(this.flight as Attempt,keeper);
    this.rebound = 0;
    this.touches = this.touches.filter((q) => q !== p);
    this.touches.push(p);
    p.stat.attempts++;
    t.t.attempts++;
    if (!blocker) {
      p.stat.xg! += xg;
      t.t.xg! += xg;
    }
    if (t.box.short === foe.box.short)
      for (const u of this.teams)
        for (const q of u.ice)
          if (u === t) {
            q.stat.onFor++;
            if (!blocker) q.stat.onXgFor! += xg;
          } else {
            q.stat.onAgainst++;
            if (!blocker) q.stat.onXgAgainst! += xg;
          }
  }
  private rate(a: Attempt): 0 | 1 | 2 | 3 {
    const margin = Math.abs(this.teams[0].score - this.teams[1].score);
    const late = this.period >= 3 && margin <= 1 && (this.period > 3 || this.clock < 300 * TICKS);
    if (a.outcome === "blocked") return 0;
    let n = a.breakaway || a.xg >= 0.24 ? 3 : a.post || a.xg >= 0.14 ? 2 : a.xg >= 0.075 ? 1 : 0;
    if (late && a.xg >= 0.06) n = Math.min(3, n + 1);
    if (a.outcome === "missed" && !a.post && n) n--;
    return n as 0 | 1 | 2 | 3;
  }

  private fallen?: { keeper: Skater; at: number };
  /** 1 just after a save that left a rebound, 0 when he is up again */
  private low238(g: Skater) {
    const f=this.fallen;
    if (f?.keeper!==g || this.phase!=="play") return 0;
    return clamp(1-(this.tick-f.at)/TICKS/(5*(1-.4*this.labDelta(g,"recovery"))),0,1);
  }

  // The puck and its velocity are observable only with a clear sightline.
  private observe238(a:Attempt,g:Skater) {
    if(a.sight?.cue)return;
    let cover=0;
    for(const t of this.teams)for(const q of t.ice){
      if(q===a.by||q===g)continue;
      const [r,u]=lane(q,this.puck,g);
      if(u>0 && u<1)cover=Math.max(cover,clamp((3-r)/2,0,1));
    }
    const sight=a.sight??={cover,distance:gap(a.from,g)};
    if(cover<1){
      const {x,y,vx,vy}=this.puck;
      sight.cue={at:(this.tick-a.start)/TICKS,x,y,vx,vy,cover};
    }
  }
  private delay(a: Attempt,g: Skater){
    if(a.sight){
     const cue=a.sight.cue;
     return cue?cue.at+(.08+.09*cue.cover)*(1-.4*this.labDelta(g,"tracking")):Infinity;
    }
    return (.08+.09*(a.cover ?? (a.screened?1:0))) * (1-.4*this.labDelta(g,"tracking"));
  }
  private plane(a: Attempt,g: Skater,known=true){

    const dx=a.to.x-a.from.x,dy=a.to.y-a.from.y,n=a.end-a.start;
    const step=a.previous ? this.tick-1-a.start : 0;
    const prev=a.previous??g;
    const vx=dx-(g.x-prev.x)*n,vy=dy-(g.y-prev.y)*n;
    const rx=a.from.x+dx*step/n-prev.x,ry=a.from.y+dy*step/n-prev.y;
    const speed2=vx*vx+vy*vy;
    const raw=speed2 ? -(rx*vx+ry*vy)/speed2:0;
    const u=clamp(step/n+Math.max(0,raw),0,a.previous?(step+1)/n:1);
    const alpha=clamp(n*u-step,0,1);
    const gx=prev.x+alpha*(g.x-prev.x),gy=prev.y+alpha*(g.y-prev.y);
    const x=a.from.x+u*dx,y=a.from.y+u*dy;
    const z=u*a.rise;
    const side=dy*(x-gx)-dx*(y-gy);
    const separation=Math.hypot(x-gx,y-gy);
    const key=z<1.1?"lowCoverage":side>=0?"glove":"blocker";
    const hidden=known ? a.sight?.cover ?? a.cover ?? (a.screened?1:0) : 0;
    const time=(a.seconds ?? n/TICKS)*u;
    // The share of a full stretch he will not have time for, at an ordinary 98 ft/s.
    const ready=(a.sight?.distance??Math.hypot(dx,dy)*u)/98-(.08+.09*hidden);

    const available=a.sight ? Math.max(0,time-this.delay(a,g)) : Infinity;
    const block=1-clamp(Math.min(ready,available)*9,0,1);
    const grade=known ? this.labDelta(g,key)*.30 : 0;
    // He commits one full stretch before arrival. What he misread then, the limb falls short.
    const wrong=known ? Math.abs(a.read??0)*Math.min(Math.hypot(dx,dy)*u, 0.1111111111111111*Math.hypot(dx,dy)*u/(time||1))*0.031426*(1-.4*this.labDelta(g,"tracking")) : 0;
    const move=Math.max(0,Math.min(1,(time-(known?this.delay(a,g):.08))*9)-Math.max(0,wrong-(a.sight?Math.min(.31*wrong,Math.max(0,available*9-1)):0)));
    const drop=known ? .6*this.low238(g) : 0;
    let gap=separation, reach=1.68+Math.min(1,block+move)+grade;
    if(key==="lowCoverage"){
      const hole=.3*(1-block)-move-grade;
      if(separation<hole){gap=hole-separation;reach=0;}
    } else if(separation<=.85 && z<=4.2-.7*block-.4*separation-drop || separation<=.85+.5*block && z<=2.6-drop || separation<=.45 && z<=4.2-drop){ gap=0; reach=1; }
    else {
      gap=Math.hypot(separation-1.35-.25*block,z-2.6+0.9*block);
      reach=.6+move+grade;
    }
    const saved=gap<=reach;
    return {saved,key,u,x,y,z,reach,separation:gap};
  }
  private flyShot(a: Attempt) {
    const u = (this.tick - a.start) / (a.end - a.start);
    this.puck.x = a.from.x + (a.to.x - a.from.x) * u;
    this.puck.y = a.from.y + (a.to.y - a.from.y) * u;
    this.puck.z = Math.min(1, u) * a.rise;

    if(a.keeper&&!a.blocker)this.observe238(a,a.keeper);
    if(a.outcome==="pending"){
      const hit=this.plane(a,a.keeper!);
      if(!hit.saved && this.tick<a.end){a.previous={x:a.keeper!.x,y:a.keeper!.y};return;}

      a.outcome=hit.saved?"saved":"goal";
      if(hit.saved){
        a.to={x:hit.x,y:hit.y};
        Object.assign(this.puck,{...a.to,z:hit.z});
        a.end=this.tick;
      }
    }
    if (this.tick < a.end) return;
    const rng = this.rng,
      p = a.by,
      t = this.teams[p.i],
      foe = this.teams[1 - p.i],
      d = this.dir(p.i);
    const { keeper } = a;
    const facts: Partial<MatchEvent> = {
      other: a.blocker?.id ?? keeper?.id,
      x: a.from.x,
      y: a.from.y,
      to: { ...a.to },
      shotType: a.type,
      xg: a.blocker ? null : a.xg,
      outcome: a.outcome,
      importance: this.rate(a),
      from: this.from(),
    };
    const what =
      (a.rebound ? "rebound, " : a.breakaway ? "breakaway, " : "") + a.type.toLowerCase();
    if (a.outcome === "goal" || a.outcome === "saved") {
      p.stat.sog++;
      t.t.shots++;
      if (keeper) {
        const g = keeper.stat;
        g.sa++;
        g.xga! += a.xg;
        const high = Number(a.xg >= 0.12);
        g.hdsa += high;
        if (a.outcome === "goal") {
          g.ga++;
          g.hdga += high;
        }
      }
    } else if (keeper && a.outcome === "missed") keeper.stat.xga! += a.xg;
    if (a.outcome === "goal") return this.score(a, what, facts);
    this.puck.z = 0;
    if (a.blocker) {
      a.blocker.stat.blocks++;
      foe.t.blocks++;
      this.emit("shot", p, `${this.name(a.blocker)} blocks ${this.name(p)}, ${what}.`, facts);
      this.maybeHurt(a.blocker, a.type === "Slap shot" ? 0.0022 : 0.0006);
      this.loose((rng() - 0.5) * 34 - d * 5, (rng() - 0.5) * 34, "loose puck");
      return;
    }
    if (a.outcome === "missed") {
      this.emit(
        "shot",
        p,
        a.post
          ? `${this.name(p)} hits the post, ${what}.`
          : `${this.name(p)} shoots wide, ${what}.`,
        facts,
      );
      if (!a.post && rng() < 0.27)
        return this.whistle("Puck out of play.", null, this.dot(69 * d, this.puck.y));
      this.loose(
        a.post ? -d * (12 + rng() * 25) : -d * rng() * 14,
        a.post ? (rng() - 0.5) * 60 : Math.sign(this.puck.y) * (22 + rng() * 26),
        "rebound",
      );
      if (a.post) this.rebound = this.tick + 15;
      return;
    }
    this.emit("shot", p, `${this.name(keeper!)} stops ${this.name(p)}, ${what}.`, facts);
    this.maybeHurt(keeper!, 0.00035);
    // Synthetic stance: goalie-relative positive lateral is glove side (left catch).
    // 'shoots' describes the player's stick and is not a recorded catching hand.
    const [, near] = this.nearest(p.i, keeper!);
    if (
      rng() <
      0.31 +
        (near < 14 ? 0.11 : 0) +
        (75 + keeper!.a("smother") * 1.3 - 75) * 0.003
    ) {
      // Sometimes the crowd in front keeps going after the whistle.
      if (rng() < 0.028) this.scrum(p, foe);
      if (this.phase === "play")
        this.whistle(`${this.name(keeper!)} covers the puck.`, keeper!, this.dot(69 * d, a.from.y));
      return;
    }
    this.cause = "rebound";
    const juicy =
      rng() < 0.42 - (75 + keeper!.a("smother") * 1.3 - 75) * 0.006 - this.labDelta(keeper!, "reboundControl") * 0.055;
    if (juicy) {
      this.rebound = this.tick + 20;
      this.loose(-d * (8 + rng() * 20), (rng() - 0.5) * 30, "rebound");
    } else
      this.loose(
        -d * rng() * 10,
        (a.from.y >= 0 ? 1 : -1) * (rng() < 0.7 ? 1 : -1) * (26 + rng() * 22),
        "rebound",
      );
    this.puck.x = 85.5 * d;
    this.labSaveRebound = { keeper: keeper!, until: this.tick + 20 };
    this.fallen = { keeper: keeper!, at: this.tick };
  }
  private scrum(p: Skater, foe: Team) {
    const q = this.nearest(foe.i, p)[0];
    this.dead.spot = this.dot(69 * this.dir(p.i), this.puck.y);
    if (this.rng() < 0.6) {
      this.penalise(p, q, "Roughing", 2, false);
      this.penalise(q, p, "Roughing", 2, false);
    } else this.penalise(this.rng() < 0.5 ? p : q, undefined, "Cross-checking", 2, false);
    this.whistle("Play stops after a scrum.", null, this.dead.spot, 8);
  }
  private score(a: Attempt, what: string, facts: Partial<MatchEvent>) {
    const p = a.by,
      t = this.teams[p.i],
      foe = this.teams[1 - p.i],
      d = this.dir(p.i);
    const helpers = this.touches
      .filter((q) => q !== p && q.i === p.i)
      .slice(-2)
      .reverse();
    p.stat.g++;
    t.score++;
    t.t.score++;
    this.byPeriod[p.i][this.period - 1]++;
    for (const q of helpers) q.stat.a++;
    const advantage = foe.box.short - t.box.short;
    if (advantage > 0) {
      t.t.ppGoals++;
      // The rest of a double minor is a new chance. The rest of a major is not.
      if (foe.box.goal()) this.edge[p.i]--;
    } else for (const u of this.teams) for (const q of u.ice) q.stat.plusMinus += u === t ? 1 : -1;
    // A minor waiting to be called is wiped out by the goal. A major is not.
    if (this.called && this.called.by.i !== p.i && this.called.minutes < 5) this.called = null;
    this.emit(
      "goal",
      p,
      `${this.name(p)} scores, ${what}.${helpers.length ? " From " + helpers.map((q) => this.name(q)).join(" and ") + "." : ""}`,
      {
        ...facts,
        assists: helpers.map((q) => q.id),
        importance: 4,
      },
    );
    if (this.period > 3) return this.end();
    this.stop({ x: 0, y: 0 }, 11, {
      side: t.side,
      until: this.tick + 45,
      at: { x: 72 * d, y: 32 * (a.from.y >= 0 ? 1 : -1) },
    });
  }
  // Loose pucks
  private slide() {
    const { puck, rng } = this;
    const before = puck.x;
    puck.x += puck.vx * DT;
    puck.y += puck.vy * DT;
    puck.vx *= 0.955;
    puck.vy *= 0.955;
    board(puck, 0.4, 0.55);
    this.lines(before);
    if (this.phase !== "play") return;
    const speed = length(puck.vx, puck.vy);
    if (speed > 60 && Math.abs(puck.y) > 41 && rng() < 0.012)
      return this.whistle(
        "Puck out of play.",
        null,
        this.dot(Math.sign(puck.x) * (Math.abs(puck.x) > 25 ? 69 : 20), puck.y),
      );
    let a: Skater | null = null,
      b: Skater | null = null;
    for (const t of this.teams) {
      let d = 3.3;
      for (const p of t.ice) {
        if (p.down > this.tick) continue;
        if (this.release?.by === p && this.tick - this.release.at < 5) continue;
        const g = gap(p, puck);
        if (g < d) {
          d = g;
          if (t.i) b = p;
          else a = p;
        }
      }
    }
    if (!a && !b) return this.goalieHandles(speed);
    const slow = speed > 70 ? 0.08 : speed > 45 ? 0.22 : 0.55;
    if (!a || !b) {
      const p = (a ?? b)!;
      if (rng() < slow * (0.6 + p.r("puck") / 200)) {
        const live = this.tick < this.rebound && this.with === (p.i ? "away" : "home");
        this.control(p);
        if (live && this.holder === p) {
          const x = p.x * this.dir(p.i);
          if (x > 60 && x < 88 && rng() < 0.55) this.shoot(p, this.teams[p.i], 0.5, false);
        }
      }
      return;
    }
    // Both clubs have a stick in.
    this.battle++;
    puck.vx *= 0.8;
    puck.vy *= 0.8;
    const wall = Math.abs(puck.y) > 36 || Math.abs(puck.x) > 92;
    if (rng() < 0.0027) {
      const [q, p] = rng() < 0.5 ? [a, b] : [b, a];
      const k = rng();
      this.foul(
        q,
        p,
        k < 0.38 ? "Interference" : k < 0.7 ? "Holding" : k < 0.88 ? "Cross-checking" : "Roughing",
      );
      if (this.phase !== "play") return;
    }
    if (this.battle > 20 && wall && rng() < 0.07)
      return this.whistle(
        "Puck frozen on the boards.",
        null,
        this.dot(Math.sign(puck.x) * (Math.abs(puck.x) > 25 ? 69 : 20), puck.y),
      );
    if (wall && a.busy <= this.tick && b.busy <= this.tick && rng() < 0.0165) {
      const q =
        rng() * (a.r("physical") + a.a("power") + b.r("physical") + b.a("power")) <
        a.r("physical") + a.a("power")
          ? a
          : b;
      if (q.orders.physical !== "Avoid contact") this.hit(q, q === a ? b : a, 9, wall);
      if (this.phase !== "play") return;
    }
    if (rng() < 0.1) {
      // The club with an extra skater usually has the second man there first.
      const drawWall = rng();
      const s = (p: Skater) => {
        const physical = p.r("physical");
        return (p.r("puck") + physical + p.a("power") * 1.5) ** 2 *
          (this.teams[p.i].count > this.teams[1 - p.i].count ? 2.4 : 1);
      };
      const firstWeight = s(a);
      this.control(drawWall * (firstWeight + s(b)) < firstWeight ? a : b);
    }
  }
  private goalieHandles(speed: number) {
    const { puck, rng } = this;
    for (const t of this.teams) {
      if (t.pulled) continue;
      const d = this.dir(t.i),
        x = puck.x * d;
      if (x > -76 || gap(t.goalie, puck) > (x < -89 ? 14 : 6)) continue;
      if (this.icing && this.icing !== t.side) continue;
      if (rng() > (speed < 30 ? 0.12 : 0.03) * (1 + this.labDelta(t.goalie, "puckHandling") * 0.24)) continue;
      const [, near] = this.nearest(1 - t.i, puck);
      const calmPressure = x > -89 && near >= 14 && near < 18 && this.period >= 3 &&
        (this.period > 3 || this.clock < 300 * TICKS) &&
        Math.abs(this.teams[0].score - this.teams[1].score) <= 1
          ? this.labDelta(t.goalie, "composure") * 1.8 : 0;
      if (near < 16 + calmPressure && x > -89)
        return this.whistle(
          `${this.name(t.goalie)} covers the puck.`,
          t.goalie,
          this.dot(-69 * d, puck.y),
        );
      const mate = this.nearest(t.i, puck)[0];
      const g = gap(mate, puck) || 1;
      this.flip(t.i, this.cause);
      this.touches = [];
      this.since = this.tick;
      this.tagUp = null;
      const lead = (g>=6&&g<52&&mate.down<=this.tick&&length(mate.vx,mate.vy)>1)
        ? this.labDelta(t.goalie,"outlet")*Math.min(.45,g/34)*.65 : 0;
      const dx=mate.x-puck.x+mate.vx*lead,dy=mate.y-puck.y+mate.vy*lead;
      const distance=lead ? length(dx,dy)||1 : g;
      puck.vx = (dx/distance)*34;
      puck.vy = (dy/distance)*34;
      return;
    }
  }
  /** Blue lines and icing, for a puck nobody is carrying or one being carried. */
  private outside = [true, true];
  private lines(before: number) {
    const { puck } = this;
    for (const t of this.teams) {
      const d = this.dir(t.i),
        x = puck.x * d,
        was = before * d;
      // A puck held at the point can touch the line without having left the zone.
      if (x < 22.5) this.outside[t.i] = true;
      if (x > 25 && this.outside[t.i]) {
        this.outside[t.i] = false;
        const mine = this.with === t.side;
        const early = t.ice.some(
          (p) =>
            p !== this.holder &&
            p.x * d > 26.2 &&
            !(this.flight?.kind === "pass" && this.flight.from === p && p.x * d < 27),
        );
        if (this.holder && this.holder.i === t.i) {
          if (early) return this.whistle("Offside.", this.holder, this.dot(20 * d, puck.y));
          t.t.entries++;
          t.t.entriesCarried++;
          this.emit("entry", this.holder, `${this.name(this.holder)} carries it in.`, {
            x: puck.x,
            y: puck.y,
            outcome: "carried",
          });
        } else if (mine && this.flight?.kind === "pass") {
          if (early) return this.whistle("Offside.", this.flight.to, this.dot(20 * d, puck.y));
          t.t.entries++;
          t.t.entriesCarried++;
        } else if (mine && early) this.tagUp = t.side;
      }
      if (was > 25 && x <= 25 && this.tagUp === t.side) this.tagUp = null;
      if (this.icing === t.side && was <= NET && x > NET) {
        this.icing = null;
        // The race is judged at the dots.
        const dot = { x: 69 * d, y: Math.sign(puck.y || 1) * 22 };
        if (this.nearest(1 - t.i, dot)[1] < this.nearest(t.i, dot)[1] + 4) {
          t.noChange = true;
          return this.whistle("Icing.", this.release?.by ?? null, this.dot(-69 * d, puck.y), 7);
        }
      }
    }
    if (this.tagUp) {
      const t = this.teams[sideIndex(this.tagUp)],
        d = this.dir(t.i);
      if (!t.ice.some((p) => p.x * d > 25)) this.tagUp = null;
    }
  }

  // Skating

  // Modify the desired spot, not the accumulated target. The regular
  // smoothing, teammate spacing and skating limits still apply.

  private skillBlend(old:number,d:number){
    if(!d) return old;
    return old - Math.abs(d)*clamp(old-75,-15,15) + 16*d;
  }
  private findSpace(p:Skater,spot:Spot,d:number,foe:Team){
    const at={x:spot[0]*d,y:spot[1]*d};
    let closest: Skater|undefined,dist=12;
    for(const q of foe.ice){
      if(q.down>this.tick)continue;
      const r=gap(at,q);
      if(r<dist){closest=q;dist=r}
    }
    if(!closest||dist<.01)return;
    const shift=this.labDelta(p,"offensiveAwareness")*Math.min(3,dist*.7);
    if(!shift)return;
    const x=at.x+(at.x-closest.x)*shift/dist,y=at.y+(at.y-closest.y)*shift/dist;
    if(x*d<28||x*d>86||Math.abs(y)>38)return;
    if(shift>0 && foe.ice.some(q=>q.down<=this.tick && gap(q,{x,y})<=dist))return;
    spot[0]=x*d;spot[1]=y*d;
  }
  private coverWeak(p:Skater,spot:Spot,d:number,target:Skater,py:number){
    if(Math.abs(py)<6||target.y*d*Math.sign(py)>-5||target.x*d>-30||target.down>this.tick)return;
    const dx=target.x*d-spot[0],dy=target.y*d-spot[1],r=length(dx,dy);
    if(r<2||r>24)return;
    const amount=this.labDelta(p,"defensiveAwareness")*Math.min(.4,3/r);
    if(!amount)return;
    const x=spot[0]+amount*dx,y=spot[1]+amount*dy;
    if(x>=-88&&x<=-30&&Math.abs(y)<=38){spot[0]=x;spot[1]=y}
  }
  private rushGap(p:Skater,h:Skater,d:number){
    if(!p.back||Math.abs(h.x)>25||h.vx*d>=-3||(h.x-p.x)*d<3)return 4;
    return 4-1.6*this.labDelta(p,"gapControl");
  }
  private think() {
    const { puck, teams } = this;
    const at = { x: puck.x + puck.vx * 0.45, y: puck.y + puck.vy * 0.45, vx: 0, vy: 0 };
    board(at, 1, 0);
    for (const t of teams) {
      const d = this.dir(t.i),
        foe = teams[1 - t.i];
      const mine = this.with === t.side;
      const read: Read = {
        px: puck.x * d,
        py: puck.y * d,
        side: (t.play = puck.y * d * t.play < -ACROSS ? -t.play : t.play),
        zone: (t.zone =
          puck.x * d > (t.zone > 0 ? 22.5 : 25)
            ? 1
            : puck.x * d < (t.zone < 0 ? -21 : -25)
              ? -1
              : 0),
        tactics: t.tactics,
        plan: t.plan,
        // Six attackers set up like a power play. Without the puck they defend as five.
        edge: mine && t.pulled ? this.upBy(t) : t.count - foe.count,
        count: t.count,
      };
      const inZone = read.zone > 0;
      // The shape turns around once the puck has really changed hands.
      if (mine === t.attacking) t.turn = this.tick;
      else if (this.tick - t.turn >= TURN_AFTER) t.attacking = mine;
      const settled = t.attacking;
      // Who goes to a loose puck, or at the man who has it
      let first: Skater | null = null,
        second: Skater | null = null;
      const chase =
        !this.holder &&
        !(this.flight?.kind === "shot") &&
        this.flight?.kind !== "pass" &&
        this.tagUp !== t.side;
      // While a pass is on its way, the checker already goes to the one who gets it.
      const pass = this.flight?.kind === "pass" && !mine ? this.flight : null,
        prey = this.holder ? (this.holder.i !== t.i ? this.holder : null) : pass && pass.to;
      const hunt = !!prey;
      if (chase || hunt) {
        const target = pass ? pass.at : (prey ?? at);
        let d1 = Infinity,
          d2 = Infinity;
        for (const p of t.ice) {
          if (p.down > this.tick) continue;
          // Defenders do not chase deep, and forwards leave the slot to them.
          // Skating the right way already counts for more than being a stride closer.
          let g = length(p.x + p.vx * AHEAD - target.x, p.y + p.vy * AHEAD - target.y);
          // The one on the job keeps it unless someone is clearly closer.
          if (p === t.first) g -= Math.min(6, g * 0.4);
          else if (p === t.second) g -= Math.min(3, g * 0.2);
          // Keep the lock winger and the last defender in position unless they can
          // challenge immediately or the forwards are too far away.
          if (hunt && read.count === 5 && read.edge === 0 && Math.abs(read.px) <= 25 && g > 9) {
            if (t.tactics.neutralZone === "Left wing lock" && (p.slot === 0 || p.back)) g += 24;
            if (t.tactics.neutralZone === "1-3-1" && p.back) g += 12;
          }
          if (hunt && p.back && read.px > 5) g += t.tactics.forecheck === "2-3" ? 18 : 45;
          if (chase && p.back && read.px > 40 && read.edge <= 0) g += 22;
          if (chase && read.edge > 0 && inZone && p.slot !== 3) g *= 0.8;
          if (g < d1) {
            second = first;
            d2 = d1;
            first = p;
            d1 = g;
          } else if (g < d2) {
            second = p;
            d2 = g;
          }
        }
        const two = chase
          ? d2 < (read.edge > 0 && inZone ? 45 : mine ? (inZone ? 20 : 0) : read.edge < 0 ? 12 : 30)
          : (read.px > 25 &&
              (t.plan === "press" ||
                t.tactics.forecheck === "2-1-2" ||
                t.tactics.forecheck === "2-3")) ||
            (read.px < -60 && Math.abs(read.py) > 20 && read.edge >= 0);
        if (!two) second = null;
        // Penalty killers hold their shape until the puck comes near.
        if (
          hunt &&
          read.edge < 0 &&
          read.px < -25 &&
          d1 > (t.tactics.penaltyKill === "Aggressive" ? 24 : 12)
        )
          first = second = null;
        // A trap leaves the puck alone until it moves up.
        if (
          hunt &&
          read.px > 60 &&
          t.tactics.forecheck === "1-1-3" &&
          t.plan !== "press" &&
          d1 > 16
        )
          first = null;
      }
      t.first = first;
      t.second = second;
      read.chaser = hunt ? first?.slot : undefined;
      read.second = hunt ? second?.slot : undefined;
      const shape = this.shape;
      let n = 0;
      for (const p of t.ice) {
        const held = p.held;
        p.held = false;
        p.effort = CRUISE;
        if (p === this.holder) {
          this.steer(p, d);
          continue;
        }
        const f = this.flight;
        if (f?.kind === "pass" && f.to === p) {
          // Meet the puck where it is going.
          this.go(p, f.at.x, f.at.y, 1);
          continue;
        }
        if (p === first || p === second) {
          const off = p === second ? 5 : 0;
          if (hunt) {
            const h = pass ? { ...pass.at, vx: 0, vy: 0 } : prey!;
            const lead = clamp(gap(p, h) / 30, 0, 0.6);
            // Here the second checker has a real target. Without press the
            // two-checker branch above would be false for these systems.
            if (
              p === second &&
              first &&
              this.holder &&
              t.plan === "press" &&
              this.period === 3 &&
              t.score < foe.score &&
              read.px > 25 &&
              t.count === 5 &&
              foe.count === 5 &&
              !t.pulled &&
              !foe.pulled &&
              this.routes.get(t)?.[0]?.off !== p &&
              this.routes.get(t)?.[0]?.off !== first &&
              t.tactics.forecheck !== "2-1-2" &&
              t.tactics.forecheck !== "2-3" &&
              !this.extraChecks.some((c) => c.side === t.side)
            ) {
              this.extraChecks.push({
                side: t.side,
                t: this.time,
                period: 3,
                clock: this.clock / TICKS,
                score: [this.teams[0].score, this.teams[1].score],
                requested: t.own.forecheck,
                system: t.tactics.forecheck,
                reason: "trailing-late",
                checker: p.id,
                carrier: this.holder.id,
              });
            }
            // Stay between the carrier and the net.
            this.go(p, h.x + h.vx * lead - d * (p.back ? (first===p && this.holder ? this.rushGap(p,this.holder,d) : 4) : 1) - off * d, h.y + h.vy * lead, 1);
          } else this.go(p, at.x, at.y + (off ? (at.y > 0 ? -off : off) : 0), 1);
          continue;
        }
        let spot: Spot;
        if (settled) {
          const set = this.set?.i === t.i && this.tick <= this.set.until ? this.set : null;
          const own = set && playSpot(set.play, p.slot, set.s);
          spot = [...(own ?? attackSpot(p.slot, read, inZone))];
          // Keep out of the zone until the puck is in.
          if (!inZone && spot[0] > 17) spot = [17, spot[1]];
          if (!inZone && p.x * d > 24) p.effort = 1;
          if (this.tagUp === t.side) spot = [Math.min(spot[0], 21), spot[1]];
          else if (own) p.effort = 0.95;
          else if (inZone && !p.back) {
            spot[0] += sine(this.tick * 0.021 + p.phase) * 6;
            spot[1] += cosine(this.tick * 0.017 + p.phase) * 6;
            if(mine && this.holder?.i===p.i && p.down<=this.tick && read.edge===0)
              this.findSpace(p,spot,d,foe);
          } else spot[1] += sine(this.tick * 0.013 + p.phase) * 4;
        } else {
          spot = [...defendSpot(p.slot, read)];
          const deep = read.px < -25;
          const man =
            t.tactics.coverage === "Man-to-man" || (t.tactics.coverage === "Hybrid" && !p.back);
          if (deep && read.edge >= 0) {
            let mark = marks[p.slot];
            // The skater already on the carrier has left a man. Whoever had the carrier takes him.
            if (man && first && this.holder?.i === foe.i && this.holder.slot === mark)
              mark = marks[first.slot];
            const target = foe.ice.find((q) => q.slot === mark);
            if (target && (man || gap(target, { x: spot[0] * d, y: spot[1] * d }) < 13)) {
              const mx = target.x * d,
                my = target.y * d;
              if (man) {
                // Tight in front of the net, and looser the farther out the man is.
                const sag = clamp((length(mx + NET, my) - 10) / 55, 0.15, 0.5);
                spot = [clamp(mx + (-NET - mx) * sag - 2, -88, -30), my * (1 - sag)];
              } else {
                const pull = leash(spot);
                spot = [
                  spot[0] * (1 - pull) + (mx - 3) * pull,
                  spot[1] * (1 - pull) + my * pull * 0.9,
                ];
              }
              if(read.edge===0&&this.holder?.i===foe.i&&target!==this.holder&&p.down<=this.tick)
                this.coverWeak(p,spot,d,target,read.py);
            }
          }
          spot[1] += sine(this.tick * 0.019 + p.phase) * 2;
          // Backcheck hard when the play is going the other way.
          if (p.x * d > spot[0] + 12) p.effort = 1;
        }
        // A new idea takes a moment, so nobody turns on the spot when the puck changes hands.
        p.held = true;
        const nx = held ? p.tx : p.x + p.vx * GLIDE,
          ny = held ? p.ty : p.y + p.vy * GLIDE,
          far = held ? length(spot[0] * d - nx, spot[1] * d - ny) : 99,
          // Small corrections are not worth a stride.
          slow =
            far < (settled || read.zone >= 0 ? SMALL : SMALL_OWN)
              ? 0
              : settled || read.zone >= 0
                ? FOLLOW
                : FOLLOW_OWN;
        // Somebody well out of place hurries back to it.
        const off = length(spot[0] * d - p.x, spot[1] * d - p.y);
        // Out of the zone at once when the puck has left it.
        const clear = !inZone && p.x * d > 20;
        p.calm = off < FAR && !clear;
        if (off > FAR + 5) p.effort = Math.max(p.effort, HURRY);
        const k = clear ? 1 : p.calm ? slow : FOLLOW_FAR;
        this.go(p, nx + (spot[0] * d - nx) * k, ny + (spot[1] * d - ny) * k, p.effort);
        shape[n++] = p;
      }
      this.spread(t, n, settled && !inZone ? 19 * d : null);
      if (!t.pulled) this.tend(t, d);
    }
  }
  private shape: Skater[] = [];
  /** Keeps the skaters who hold a place off each other, and out of a battle that has enough. */
  private spread(t: Team, n: number, line: number | null) {
    const { shape } = this;
    for (let i = 0; i < n; i++) {
      const p = shape[i];
      for (const q of t.ice) {
        if (q === p || (q.held && q.slot > p.slot)) continue;
        // Someone with a job on the puck does not move over.
        const dx = p.tx - (q.held ? q.tx : q.x);
        if (dx > 13 || dx < -13) continue;
        const room = q.held ? 13 : 12,
          dy = p.ty - (q.held ? q.ty : q.y);
        if (dy > room || dy < -room) continue;
        const g = length(dx, dy);
        if (g >= room) continue;
        const push = ((room - g) * (q.held ? 0.5 : 0.9)) / (g || 1),
          x = g ? dx * push : 0,
          y = g ? dy * push : room / 2;
        p.tx += x;
        p.ty += y;
        if (q.held) {
          q.tx -= x;
          q.ty -= y;
        }
      }
    }
    if (line !== null)
      for (let i = 0; i < n; i++) {
        const p = shape[i];
        if (p.tx * Math.sign(line) > Math.abs(line)) p.tx = line;
      }
  }
  private go(p: Skater, x: number, y: number, effort: number) {
    p.tx = x;
    p.ty = y;
    p.effort = effort;
  }
  /** The carrier heads for the plotted spot and bends away from checkers. */
  private steer(p: Skater, d: number) {
    let x = this.aim[0] * d,
      y = this.aim[1] * d;
    const [q, near] = this.nearest(1 - p.i, p);
    if (near < 14) {
      const s = (p.y - q.y || 0.1) > 0 ? 1 : -1;
      y += s * (15 - near) * 0.9;
      if ((q.x - p.x) * d < 0) x += 6 * d;
    }
    // Hold up at the line for teammates who are still in the zone.
    const fx = p.x * d;
    if (fx > 4 && fx < 25 && this.teams[p.i].ice.some((m) => m !== p && m.x * d > 25.5)) {
      x = Math.min(fx + 2, 15) * d;
      y += (p.y > 0 ? -1 : 1) * 20;
    } else if (fx > 25 && fx < 33) x = Math.max(x * d, 34) * d;
    this.go(p, clamp(x, -97, 97), clamp(y, -39, 39), near < 20 || fx > -20 ? 0.94 : 0.8);
  }
  private tend(t: Team, d: number) {
    const g = t.goalie,
      { puck } = this,
      netX = -NET * d;
    const f = this.flight;

    if (f?.kind==="shot" && f.by.i!==t.i && !f.blocker) {
      if((this.tick-f.start)/TICKS<this.delay(f,g))return;
      const cue=f.sight?.cue;
      if(!cue||!cue.vx)return;
      const offset=cue.y+Math.max(0,(g.x-cue.x)/cue.vx)*cue.vy-g.y;
      return this.go(g,netX+d*3,clamp(g.y+.4*clamp((Math.abs(offset)-1.85)/1.5,0,1)*offset,-3.2,3.2),1);
    }

    const lead=f?.kind==="pass" ? .21 : 0;
    const readY=puck.y+puck.vy*lead;
    const dx=(puck.x+puck.vx*lead-netX)*d, dist=length(dx,readY)||1;
    if (dx < 1) return this.go(g, netX + d * 1.2, Math.sign(puck.y) * 2.6, 1);
    const out = clamp(1.6 + dist * 0.05, 1.6, 5.2);
    this.go(g, netX + (d * dx * out) / dist, clamp((readY * out) / dist*(.96+.06*this.labDelta(g,"positioning")), -3.4, 3.4), 1);
  }

  private keeperWork=new Map<Skater,{reference:number;cost:number}>();
  private loadResponse(g:Skater,moving:boolean){
    if(this.phase!=="play"||this.clock<0)return 0;
    const state=this.keeperWork.get(g)??{reference:0,cost:0};
    const response=clamp((state.reference-state.cost)/12,-.5,.5);
    const speed=Math.abs(g.vy);
    if(speed>1){
      const work=DT*Math.min(speed,13)*.02;
      state.reference=state.reference*.999+work;
      state.cost=state.cost*.999+work*(1-.2*this.labDelta(g,"endurance"));
    }else{
      state.reference*=.999;state.cost*=.999;
    }
    this.keeperWork.set(g,state);
    return moving?response:0;
  }
  private skate() {
    const { crowd } = this;
    let n = 0;
    for (const t of this.teams) {
      const route = this.routes.get(t)?.[0];
      for (const p of t.ice) {
        if (route?.off === p && !this.involved(p)) this.go(p, gate(p.i, p.slot), BENCH_Y, 0.95);
        this.push(
          p,
          p.speed * (0.84 + p.energy * 0.0016) * (p === this.holder ? 0.95 : 1),
          p.held && p.calm
            ? t.attacking || t.zone >= 0
              ? EASE
              : EASE_OWN
            : p.held
              ? HURRY_GRIP
              : SKATER_GRIP,
        );
        crowd[n++] = p;
      }
      if (!t.pulled) {
        const g = t.goalie;
        const recovery =
          this.phase === "play" && this.labSaveRebound?.keeper === g &&
          this.tick < this.labSaveRebound.until && !this.holder && !this.flight &&
          length(g.tx - g.x, g.ty - g.y) >= 0.4
            ? this.labDelta(g, "recovery")
            : 0;
        const movingLaterally = Math.abs(g.ty - g.y) > 0.4;
        const lateral = movingLaterally ? this.labDelta(g, "lateralSpeed") : 0;
        const endurance=this.loadResponse(g,movingLaterally);
        const up = 1 - .7 * this.low238(g);
        this.push(g, 13 * up, (34 + (this.holder && !this.flight ? endurance*5 : 0)) * up, lateral, recovery);
      }
    }
    // Nobody skates through anybody.
    for (let i = 1; i < n; i++) {
      const p = crowd[i];
      for (let k = 0; k < i; k++) {
        const q = crowd[k],
          dx = q.x - p.x;
        if (dx > NEAR || dx < -NEAR) continue;
        const dy = q.y - p.y;
        if (dy > NEAR || dy < -NEAR) continue;
        const g = dx * dx + dy * dy;
        if (g > NEAR * NEAR || g < 1e-6) continue;
        const d = Math.sqrt(g),
          // Skaters without a job on the puck go around the others.
          turn = ((NEAR - d) * ASIDE) / d;
        if (p.held) {
          p.vx -= dx * turn;
          p.vy -= dy * turn;
        }
        if (q.held) {
          q.vx += dx * turn;
          q.vy += dy * turn;
        }
        if (d > BODY) continue;
        const shove = ((BODY - d) * 0.25) / d;
        const px = p.x,
          py = p.y,
          qx = q.x,
          qy = q.y;
        const share=this.insideShare(p,q);
        p.x -= dx * shove*(1-share);
        p.y -= dy * shove*(1-share);
        q.x += dx * shove*(1+share);
        q.y += dy * shove*(1+share);
        slideAtGoal(p, px, py);
        slideAtGoal(q, qx, qy);
      }
    }
    if (this.leaving.size)
      for (const [p, until] of this.leaving) {
        const x = p.goalie ? (p.i ? 18 : -18) : gate(p.i, p.slot);
        p.tx = x;
        p.ty = BENCH_Y;
        p.effort = 0.9;
        this.push(p, p.speed, 19);
        if (until <= this.tick || (Math.abs(p.x - x) < 6 && p.y < BENCH_Y + 3))
          this.leaving.delete(p);
      }
  }
  private crowd: Skater[] = [];
  private push(p: Skater, top: number, grip: number, lateral = 0, recovery = 0) {
    const x = p.x,
      y = p.y;
    const corner = !p.goalie && Math.abs(x) > 70 ? aroundGoal(p, p.tx, p.ty) : undefined;
    let dx = (corner?.x ?? p.tx) - x,
      dy = (corner?.y ?? p.ty) - y;
    const far = length(dx, dy);
    if (p.down > this.tick) dx = dy = 0;
    let labTurn = 0;
    if (this.phase === "play" && this.clock >= 0 && !p.goalie && !this.leaving.has(p)
        && p.down <= this.tick && Math.abs(x) <= 60 && Math.abs(y) <= 30
        && top > 0 && top <= 40 && grip > 0 && grip <= 40 && p.effort > 0 && p.effort <= 1) {
      const speed = Math.hypot(p.vx, p.vy), distance = Math.hypot(dx, dy), cap = top * p.effort;
      if (speed <= 40 && distance >= 0.4 && distance * 1.9 >= cap * 1.05) {
        const cross = Math.abs(p.vx * dy - p.vy * dx);
        if (speed === 0 || (p.vx * dx + p.vy * dy > 0 && cross <= 1e-10 * speed * distance)) {
          if (speed < 0.85 * cap) grip *= 1 + 0.1 * this.labDelta(p, "acceleration");
          else if (speed <= 1.05 * cap) top *= 1 + 0.05 * this.labDelta(p, "speed");
        } else if (speed >= 6 && cross >= 0.25 * speed * distance) {
          labTurn = this.labDelta(p, "agility");
        }
      }
    }
    const pace = far < 0.4 ? 0 : Math.min(top * p.effort, far * 1.9) * (1 + recovery * 0.2);
    const n = far || 1;
    let ax = (dx / n) * pace - p.vx,
      ay = (dy / n) * pace * (1 + lateral * 0.12) - p.vy;
    const a = length(ax, ay),
      max = grip * DT;
    let trialX = 0, trialY = 0;
    if (labTurn) {
      const limit = grip * (1 + 0.1 * labTurn) * DT;
      const fraction = a > limit ? limit / a : 1;
      trialX = p.vx + ax * fraction;
      trialY = p.vy + ay * fraction;
    }
    if (a > max) {
      ax *= max / a;
      ay *= max / a;
    }
    p.vx += ax;
    p.vy += ay;
    if (labTurn && (trialX !== p.vx || trialY !== p.vy)) {
      const trialSpeed = Math.hypot(trialX, trialY);
      if (trialSpeed > 0) {
        const ratio = Math.hypot(p.vx, p.vy) / trialSpeed;
        p.vx = trialX * ratio;
        p.vy = trialY * ratio;
      }
    }
    p.x += p.vx * DT;
    p.y += p.vy * DT;
    if (Math.abs(p.x) > 70 || Math.abs(p.y) > 38) board(p, 1.5, 0);
    if (!p.goalie) slideAtGoal(p, x, y);
  }

  // Time
  step() {
    this.tick++;
    if (this.phase === "play") this.play();
    else if (this.phase === "dead") this.wait();
    else this.attempt();
  }
  private wait() {
    const { dead } = this;
    const aim = this.tick % 4 === 0 || dead.left < 2;
    const party = dead.party && this.tick < dead.party.until ? dead.party : null;
    let set = true;
    for (const t of this.teams) {
      for (const p of !aim ? [] : t.pulled ? t.ice : [...t.ice, t.goalie]) {
        if (party && party.side === t.side && !p.goalie)
          this.go(
            p,
            party.at.x + ((p.slot % 3) - 1) * 4,
            party.at.y - Math.sign(party.at.y) * (p.slot % 2) * 4,
            0.7,
          );
        else {
          const [x, y] = this.lineup(t, p, dead.spot);
          this.go(p, x, y, 0.72);
          if (Math.abs(p.x - x) + Math.abs(p.y - y) > 5) set = false;
        }
        p.down = 0;
      }
      if (this.tick % TICKS === 0) this.rest(t, 0.45);
    }
    if (dead.left < 45 || !party) {
      // An official brings it to the dot.
      const far = gap(this.puck, dead.spot);
      if (far > 0 && dead.left < 45) {
        const step = Math.min(1, 5 / far);
        this.puck.x += (dead.spot.x - this.puck.x) * step;
        this.puck.y += (dead.spot.y - this.puck.y) * step;
      }
      this.puck.z = 0;
    }
    this.skate();
    if (--dead.left <= 0 && (set || dead.left < -40)) this.drop();
  }
  private rest(t: Team, by: number) {
    for (const p of t.roster) if (!p.on && !p.goalie) p.energy = Math.min(p.top, p.energy + by);
  }
  /** Skaters each club was up by. A power play is counted when that grows. */
  private edge = [0, 0];
  private play() {
    this.clock--;
    for (const t of this.teams) {
      const up = Math.max(0, this.teams[1 - t.i].box.short - t.box.short);
      if (up > this.edge[t.i]) t.t.ppChances += up - this.edge[t.i];
      this.edge[t.i] = up;
    }
    if (this.tick % (this.holder ? 3 : 2) === 0) this.think();
    this.skate();
    for (const t of this.teams) {
      const more = t.count - this.teams[1 - t.i].count,
        pp = more > 0,
        pk = more < 0;
      const strength = pp ? "pp" : pk ? "pk" : "even";
      const tire = legs(t.tactics);
      for (const p of t.ice) {
        p.stat.toi += DT;
        p.slotTicks[strength][p.slot]++;
        if (pp) p.stat.ppToi += DT;
        if (pk) p.stat.pkToi += DT;
        const hard = p.effort > 0.9 ? 1.18 : 0.92;
        p.energy = Math.max(
          5,
          p.energy -
            0.066 * (this.clock >= 0 && !p.goalie ? 1 - 0.05 * this.labDelta(p, "endurance") : 1) *
              hard *
              (t.plan === "press" ? 1.06 : 1) *
              (p.back ? 1 : tire) *
              (this.threes ? 1.15 : 1),
        );
        p.top = Math.max(40, p.top - 0.0014);
      }
      if (!t.pulled) {
        t.goalie.stat.toi += DT;
        t.goalie.slotTicks[strength][6]++;
      }
      if (!t.special) t.lineTime[t.line] += DT;
      else if (t.special === "pp") t.unitTime[t.unit] += DT;
      if (this.tick % TICKS === 0) this.rest(t, 0.5 * (0.84 + t.staff.trainer / 375));
      const shortBefore = t.box.short;
      const over = t.box.run(DT);
      if (over.length) {
        // A second minor or a waiting penalty can start on this same tick.
        // Only a net reduction in penalties being served frees a skater.
        let returns = Math.min(shortBefore - t.box.short, 5 - t.count);
        for (const s of over) {
          if (returns <= 0) break;
          if (!s.short || t.box.list.some((q) => q.short && q.player === s.player)) continue;
          returns--;
          // A live OT return adds a skater until the next whistle.
          this.routes.clear();
          t.count++;
          this.join(t, t.byId.get(s.player));
          for (const u of this.teams) {
            u.sending = undefined;
            u.reduced = undefined;
          }
          for (const u of this.teams) if (t.count === this.teams[1 - t.i].count) u.special = null;
        }
        this.dirty = true;
      }
    }
    const before = this.puck.x;
    if (this.holder) {
      this.carry(this.holder);
      if (this.phase === "play" && this.holder) this.lines(before);
    } else if (this.flight?.kind === "pass") {
      const f = this.flight;
      this.puck.x += this.puck.vx * DT;
      this.puck.y += this.puck.vy * DT;
      board(this.puck, 0.4, 0.5);
      if (f.tip && this.tick >= f.until) {
        this.touches = this.touches.filter((q) => q !== f.from);
        this.touches.push(f.from);
        this.fire(f.to, this.teams[f.to.i], "Tip", 0.4, netView(f.to, this.dir(f.to.i)), false);
      } else {
        this.lines(before);
        if (this.phase === "play" && this.flight === f && !f.tip) this.flyPass(f);
      }
    } else if (this.flight) this.flyShot(this.flight as Attempt);
    else this.slide();
    if (this.phase !== "play" || this.done) return;
    this.finishCheck();
    if (this.phase !== "play") return;
    if (this.routes.size) this.exchange();
    if (this.tick % 5 === 0) this.changeOnTheFly();
    if (this.tick % 300 === 0) this.bench();
    if (this.clock <= 0) this.buzzer();
  }
  /** One more skater, from the penalty box or else over the boards. */
  private join(
    t: Team,
    p?: Skater,
    slot = [1, 3, 0, 4, 2].find((s) => !t.ice.some((q) => q.slot === s)) ?? 2,
    bench = false,
  ) {
    const named = !!p && this.ready(t, p) && !p.on,
      boxed = named && !bench;
    if (!named) {
      const free = t.roster.filter((q) => this.ready(t, q) && !q.on);
      if (!free.length) return;
      const score = (q: Skater) =>
        q.energy +
        q.sheet.ratings[slot === 5 ? "shooting" : "puck"] +
        (q.back === (slot === 3 || slot === 4) ? 40 : 0);
      p = free.reduce((a, b) => (score(b) > score(a) ? b : a));
    }
    Object.assign(p!, { on: true, slot, shiftStart: this.tick, down: 0, busy: 0 });
    if (!this.leaving.delete(p!))
      Object.assign(
        p!,
        boxed
          ? { x: t.i ? 6 : -6, y: 41, vx: 0, vy: -8 }
          : { x: gate(t.i, slot), y: BENCH_Y, vx: 0, vy: 8 },
      );
    // Whoever joins is an extra skater or fills in for a moment.
    p!.assign(-1);
    t.ice.push(p!);
    t.ice.sort((a, b) => a.slot - b.slot);
  }
  /** A check on someone who has just moved the puck. Later than that is interference. */
  private finishCheck() {
    const r = this.release;
    if (!r || this.tick - r.at > 9) return;
    const p = r.by;
    if (!p.on || p.down > this.tick) return;
    for (const q of this.teams[1 - p.i].ice) {
      if (q.busy > this.tick || q.down > this.tick || gap(p, q) > REACH - 0.2) continue;
      const closing =
        ((p.x - q.x) * (q.vx - p.vx) + (p.y - q.y) * (q.vy - p.vy)) / (gap(p, q) || 1);
      if (closing < 6) continue;
      const phys =
        q.orders.physical === "Finish checks" ? 2 : q.orders.physical === "Avoid contact" ? 0.2 : 1;
      if (this.rng() < 0.055 * phys * (0.5 + (q.r("physical") + 3 * q.a("hitter")) / 150))
        this.hit(q, p, closing, Math.abs(p.y) > 33 || Math.abs(p.x) > 88, this.tick - r.at > 7);
      return;
    }
  }
  private canExchange() {
    return this.teams.every(
      (t) => !t.pulled && t.ice.length === t.count && t.ice.every((p) => this.ready(t, p)),
    );
  }
  private involved(p: Skater) {
    return this.holder === p || (this.flight?.kind === "pass" && this.flight.to === p);
  }
  private safeChange(t: Team) {
    const foe = this.teams[1 - t.i];
    if (t.count === 5 && foe.count === 5) return true;
    // Keep a reduced unit organized if the other club has started its breakout.
    // Use the normal clearance thresholds even for an overdue shift.
    return this.puck.x * this.dir(t.i) > (this.with === t.side ? -10 : 45);
  }
  private exchange() {
    if (!this.canExchange()) {
      for (const t of this.routes.keys()) t.sending = undefined;
      return this.routes.clear();
    }
    for (const [t, queue] of this.routes) {
      const { off, on, start } = queue[0];
      // Recheck the clearance between successive routes. Never force a swap at a timeout.
      if (
        !this.safeChange(t) ||
        !this.ready(t, on) ||
        on.on ||
        !this.ready(t, off) ||
        this.involved(off) ||
        this.tick - start > 8 * TICKS
      ) {
        this.routes.delete(t);
        t.sending = undefined;
        continue;
      }
      const x = gate(t.i, off.slot);
      if (
        // A fresh skater crossing the gate on the way out must turn back first.
        off.vy > 0 ||
        length(off.x - x, off.y + 42.5) > 5 ||
        off.busy > this.tick ||
        off.down > this.tick ||
        gap(off, this.puck) < REACH ||
        this.leaving.has(on)
      )
        continue;
      off.on = false;
      this.leaving.set(off, this.tick + 60);
      Object.assign(on, {
        on: true,
        shiftStart: this.tick,
        down: 0,
        busy: 0,
        x,
        y: BENCH_Y,
        vx: 0,
        vy: 8,
        tx: x,
        ty: BENCH_Y + 8,
      });
      t.ice[t.ice.indexOf(off)] = on;
      queue.shift();
      if (queue.length) queue[0].start = this.tick;
      else {
        this.routes.delete(t);
        this.confirmUnit(t);
        if (t.fresh && !t.special) {
          t.fresh = false;
          this.emit("coaching", null, "New lines are out.", { side: t.side });
        }
      }
    }
  }
  private changeOnTheFly() {
    for (const t of this.teams) {
      this.maybePull(t);
      if (this.phase !== "play") return;
      if (t.ice.some((p) => p.hurt)) this.deploy(t, false);
      if (this.routes.has(t) || (!t.pulled && !this.teams[1 - t.i].pulled && !this.safeChange(t)))
        continue;
      const x = this.puck.x * this.dir(t.i),
        mine = this.with === t.side;
      // Safe with the puck out of our end, or cleared down the ice.
      if (
        mine
          ? x > -10 && !(x > 25 && t.special !== "pk" && this.holder && !this.holder.back)
          : x > 45
      ) {
        if (t.queued && this.sendQueued(t, false, !!this.holder && !mine)) continue;
        const tired = t.ice.some((p) => this.tick - p.shiftStart > this.shiftLimit(t, p));
        // While they have the puck the defensemen stay. A pair that leaves then opens the way.
        if (tired && this.holder?.i !== t.i) this.rotate(t, false, !!this.holder);
        else if (tired && this.holder && x < 25 && x > 0 && !t.special)
          this.rotateAround(t, this.holder);
      } else if (
        x > -30 &&
        t.ice.some((p) => this.tick - p.shiftStart > this.shiftLimit(t, p) * 1.9)
      )
        this.rotate(t, false);
    }
  }
  /** Changes the group that does not have the puck. */
  private rotateAround(t: Team, holder: Skater) {
    if (t.six || t.reduced) return;
    const group = holder.slot < 3 ? "defence" : "forwards";
    const own = t.ice.filter((p) =>
      group === "forwards" ? p.slot < 3 : p.slot === 3 || p.slot === 4,
    );
    if (!own.length || own.some((p) => this.tick - p.shiftStart < this.shiftLimit(t, p))) return;
    if (group === "forwards") t.line = this.threes ? (t.line + 1) % 3 : this.nextLine(t);
    else t.pair = this.nextPair(t);
    this.deploy(t, false, group);
  }
  private buzzer() {
    this.routes.clear();
    const { playoff } = this.setup.rules;
    const level = this.teams[0].score === this.teams[1].score;
    this.clock = 0;
    this.holder = null;
    this.flight = null;
    const label = this.period <= 3 ? `End of period ${this.period}.` : "End of overtime.";
    if (this.period >= 3 && !level) return this.end();
    const { overtime } = this.setup.rules;
    if (!playoff && overtime && !overtime.shootout && this.period >= (overtime.skaters ? 4 : 3)) {
      this.finish = "TIE";
      return this.end();
    }
    this.phase = "dead";
    this.emit("period-end", null, label);
    // The finished period stays on the board until the next step opens another.
    if (this.tracking) this.snap();
    this.mark();
    this.pending = true;
  }
  private pending = false;
  private openPeriod() {
    this.keeperWork.clear();
    for (const t of this.teams) t.robbed = 0;
    const { playoff } = this.setup.rules;
    if (this.period >= 4 && !playoff) {
      this.openShootout();
      return this.emit("period-start", null, "Shootout.");
    }
    this.period++;
    if (this.period > 3) this.finish = "OT";
    this.clock = this.period > 3 && !playoff ? OVERTIME : PERIOD;
    for (const row of this.byPeriod) row.push(0);
    for (const t of this.teams) {
      t.pulled = t.pulled && t.manualNet;
      t.plan = "normal";
      for (const p of t.roster) p.energy = Math.min(p.top, p.energy + 60);
    }
    this.stop({ x: 0, y: 0 }, 1.2);
    this.leaving.clear();
    Object.assign(this.puck, { x: 0, y: 0, z: 0 });
    for (const t of this.teams)
      for (const p of [...t.ice, t.goalie]) {
        const [x, y] = this.lineup(t, p, this.dead.spot);
        Object.assign(p, { x, y, vx: 0, vy: 0, tx: x, ty: y });
      }
    this.emit("period-start", null, this.period > 3 ? "Overtime." : `Period ${this.period}.`);
  }
  private end() {
    this.done = true;
    this.holder = null;
    this.flight = null;
    this.emit("final", null, "Final.", { importance: 3 });
  }

  // Shootout
  private openShootout() {
    this.phase = "shootout";
    this.period = 5;
    this.clock = 0;
    this.finish = "SO";
    for (const row of this.byPeriod) row.push(0);
    this.leaving.clear();
    for (const t of this.teams) {
      t.pulled = false;
      t.box.list = [];
      for (const p of t.ice) p.on = false;
      t.ice = [];
      this.so.order[t.i] = t.roster
        .filter((p) => !p.goalie && !p.hurt && !p.ejected)
        .sort(
          (a, b) =>
            b.sheet.ratings.shooting +
            b.sheet.ratings.puck -
            a.sheet.ratings.shooting -
            a.sheet.ratings.puck,
        );
      const d = this.dir(t.i);
      Object.assign(t.goalie, { x: -86 * d, y: 0, vx: 0, vy: 0 });
    }
    this.nextShooter();
  }
  private nextShooter() {
    const { so } = this,
      i = so.round % 2,
      t = this.teams[i],
      d = this.dir(i);
    const list = so.order[i];
    const p = list[Math.floor(so.round / 2) % list.length];
    for (const u of this.teams) u.ice = [];
    t.ice = [p];
    this.with = t.side;
    Object.assign(p, { x: -14 * d, y: 0, vx: 0, vy: 0, down: 0 });
    p.energy = p.top;
    Object.assign(this.puck, { x: 0, y: 0, vx: 0, vy: 0, z: 0 });
    so.by = p;
    so.step = 0;
    so.until = this.tick + 16;
    so.at = { x: (70 + this.rng() * 11) * d, y: (this.rng() - 0.5) * 16 };
  }
  private attempt() {
    const { so, puck, rng } = this,
      p = so.by!,
      t = this.teams[p.i],
      foe = this.teams[1 - p.i],
      d = this.dir(p.i);
    const g = foe.goalie;
    if (so.step === 0) {
      this.go(p, -3 * d, 0, 0.5);
      if (this.tick >= so.until) {
        so.step = 1;
        this.holder = p;
      }
    } else if (so.step === 1) {
      // In on goal, with a weave
      const weave = sine(p.x * d * 0.09 + p.phase) * 7;
      this.go(p, so.at.x + 14 * d, so.at.y + weave, 0.86);
      const h = length(p.vx, p.vy) || 1;
      puck.x += (p.x + (p.vx / h) * 2.6 - puck.x) * 0.6;
      puck.y += (p.y + (p.vy / h) * 2.6 + sine(this.tick * 0.9) * 0.5 - puck.y) * 0.6;
      if (p.x * d >= so.at.x * d) {
        so.type =
          netView(p, d).distance < 13 && rng() < 0.45
            ? "Backhand"
            : rng() < 0.3
              ? "Snap shot"
              : "Wrist shot";
        so.goal =
          rng() <
          clamp(
            0.315 + (p.r("shooting") + p.r("puck") - 2 * g.r("goaltending")) * 0.003,
            0.12,
            0.55,
          );
        so.at = { x: puck.x, y: puck.y };
        so.to = so.goal
          ? { x: (NET + 1.5) * d, y: (rng() < 0.5 ? -1 : 1) * (1.2 + rng() * 1.4) }
          : { x: (NET - 3) * d, y: clamp(puck.y * 0.2 + (rng() - 0.5) * 3, -2.8, 2.8) };
        so.step = 2;
        so.until = this.tick + Math.max(2, Math.round((gap(puck, so.to) / 88) * TICKS));
        this.holder = null;
        puck.vx = ((so.to.x - puck.x) / (so.until - this.tick)) * TICKS;
        puck.vy = ((so.to.y - puck.y) / (so.until - this.tick)) * TICKS;
      }
    } else if (so.step === 2) {
      puck.x += puck.vx * DT;
      puck.y += puck.vy * DT;
      this.go(p, 80 * d, p.y, 0.4);
      if (this.tick >= so.until) {
        so.step = 3;
        so.until = this.tick + 14;
        if (so.goal) so.goals[p.i]++;
        so.round++;
        this.emit(
          "shootout",
          p,
          so.goal
            ? `${this.name(p)} scores in the shootout, ${so.type.toLowerCase()}.`
            : `${this.name(g)} stops ${this.name(p)}, ${so.type.toLowerCase()}.`,
          {
            other: g.id,
            x: so.at.x,
            y: so.at.y,
            to: { ...so.to },
            shotType: so.type,
            outcome: so.goal ? "goal" : "saved",
            importance: 3,
            strength: "Shootout",
            from: Math.max(0, this.time - 6),
          },
        );
        if (!so.goal) {
          puck.vx = -d * 9;
          puck.vy = (rng() - 0.5) * 20;
        } else puck.vx = puck.vy = 0;
      }
    } else {
      puck.x += puck.vx * DT;
      puck.y += puck.vy * DT;
      puck.vx *= 0.9;
      puck.vy *= 0.9;
      this.go(p, 76 * d, p.y > 0 ? 26 : -26, 0.6);
      if (this.tick >= so.until) {
        if (this.settled()) return;
        this.nextShooter();
      }
    }
    // The goalie comes out, then backs in with the shooter and moves across to the shot.
    if (so.step === 2 || (so.step === 3 && !so.goal))
      this.go(g, 87 * d, so.goal ? -so.to.y * 0.5 : so.to.y, 1);
    else this.go(g, clamp(p.x * d + 22, 80, 86.5) * d, clamp(p.y * 0.2, -3, 3), 0.8);
    this.push(p, p.speed, 19);
    this.push(g, 13, 34);
  }
  private settled() {
    const { so } = this,
      [h, a] = so.goals;
    const taken = [Math.ceil(so.round / 2), Math.floor(so.round / 2)];
    const left = taken.map((n) => Math.max(0, 3 - n));
    const over =
      so.round >= 6 ? taken[0] === taken[1] && h !== a : h > a + left[1] || a > h + left[0];
    if (!over) return false;
    // The winning club gets one goal. No player or goalie is charged with it.
    const t = this.teams[h > a ? 0 : 1];
    t.score++;
    t.t.score++;

    this.end();
    return true;
  }

  // Output
  private mark() {
    if (this.tracking) this.states.push(this.state());
    this.dirty = false;
    this.stateDue = this.tick + 5 * TICKS;
  }
  private snap() {
    const ids: string[] = [],
      list: Skater[] = [];
    for (const t of this.teams) {
      list.push(...t.ice);
      if (!t.pulled && (this.phase !== "shootout" || this.so.by?.i !== t.i)) list.push(t.goalie);
    }
    const activeCount = list.length;
    for (const p of this.leaving.keys()) if (!list.includes(p)) list.push(p);
    const motion = new Float32Array(list.length * 4);
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      ids.push(p.id);
      motion[k * 4] = p.x;
      motion[k * 4 + 1] = p.y;
      motion[k * 4 + 2] = p.vx;
      motion[k * 4 + 3] = p.vy;
    }
    this.frames.push({
      t: this.time,
      period: this.period,
      clock: this.clock / TICKS,
      running: this.phase === "play" && !this.done,
      onIce: ids,
      activeCount,
      motion,
      puck: { x: this.puck.x, y: this.puck.y, z: this.puck.z },
      carrier: this.holder?.id ?? null,
      possession: this.phase === "dead" || this.done ? null : this.with,
    });
  }
  /** Runs to a tick, or to the end. Anything new is left in events, frames and states. */
  run(until: number, before: (tick: number) => void) {
    if (!this.started) {
      this.started = true;
      before(this.tick);
      this.emit("period-start", null, "Period 1.");
      if (this.tracking) {
        this.snap();
        this.mark();
      }
    }
    while (!this.done && this.tick < until) {
      before(this.tick);
      if (this.pending) {
        this.pending = false;
        this.tick++;
        this.openPeriod();
      } else this.step();
      if (this.tracking && !this.pending) {
        this.snap();
        if (this.dirty || this.done || this.tick >= this.stateDue) this.mark();
      }
    }
  }
  take(): Batch {
    const b = { frames: this.frames, events: this.events, states: this.states, done: this.done };
    this.frames = [];
    this.events = [];
    this.states = [];
    return b;
  }
}
