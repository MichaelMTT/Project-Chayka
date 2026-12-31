/**
 * The shared simulation API. Engines implement it and the interface consumes it.
 *
 * The engine owns every fact about a game: positions, clock, score, statistics, expected goals and
 * tactical effects. The interface only displays them and sends coaching commands back.
 * Change this file and CONTRACT_VERSION together, and record it in docs/ENGINE_API.md.
 */
export const CONTRACT_VERSION = 2;
/**
 * Contract 2 only adds optional fields: staff, chemistry, freshness, injuries on or off, suspensions,
 * infractions and highlight build-up. Contract 1 engines ignore them, so their games still replay.
 */
export const SUPPORTED_CONTRACTS = [1, 2];

/** Feet, origin at centre ice. +x is the end the home club attacks in period 1. */
export const RINK = { halfLength: 100, halfWidth: 42.5, goalLine: 89, blueLine: 25, corner: 28 };

export type Side = "home" | "away";
export type Position = "C" | "LW" | "RW" | "LD" | "RD" | "G";

/** Every rating runs 0 to 99. */
export type Ratings = {
  skating: number;
  shooting: number;
  passing: number;
  puck: number;
  defence: number;
  physical: number;
  faceoffs: number;
  goaltending: number;
};
export type PlayerSheet = {
  id: string;
  name: string;
  number: number;
  position: Position;
  alternate?: Position;
  /** Recorded at puck drop. Only the assigned even-strength role uses this credit. */
  familiarity?: { slot: Position; tier: 1 | 2 };
  shoots: "L" | "R";
  ratings: Ratings;
  /** 100 is fully rested. Recent games lower it. Left out means 100. */
  freshness?: number;
  /** Times the usual risk of an injury, since 0.16.0. Left out means 1. */
  fragility?: number;
  /** Special abilities. Left out means none, and the game plays exactly as without this field. */
  abilities?: Ability[];
};
export const abilityList = [
  "burst",
  "edges",
  "release",
  "cannon",
  "net",
  "tape",
  "hands",
  "power",
  "draws",
  "leader",
  "hitter",
  "stick",
  "block",
  "reflex",
  "cross",
  "smother",
] as const;
export type AbilityKey = (typeof abilityList)[number];
export type Ability = { key: AbilityKey; tier: 1 | 2 | 3 };
export type Lines = {
  /** LW, C, RW */
  forwards: [string, string, string][];
  /** LD, RD */
  defence: [string, string][];
  /** Point, left flank, bumper, right flank, net front */
  powerPlay: string[][];
  /** Two forwards then two defenders */
  penaltyKill: string[][];
  /** Two units apiece. Older sheets derive these groups from the regular lines. */
  threeOnThree?: string[][]; // C, W, D
  fourOnFour?: string[][]; // C, W, LD, RD
  powerPlayFour?: string[][]; // point, left flank, bumper, right flank
  penaltyKillThree?: string[][]; // C, LD, RD
  /**
   * LW, C, RW, point, net front and a sixth skater, for when the goalie is pulled. Left out means the bench
   * adds its best rested shooter to whoever is out.
   */
  extra?: string[];
  /** Starter, backup */
  goalies: [string, string];
};

export const tacticChoices = {
  forecheck: ["1-2-2", "2-1-2", "2-3", "1-1-3", "1-3-1"],
  neutralZone: ["1-2-2 trap", "1-3-1", "Left wing lock", "Aggressive gap"],
  coverage: ["Zone", "Man-to-man", "Hybrid", "Collapse"],
  offence: ["Cycle", "Overload", "Behind the net", "Net-front", "Point shots"],
  breakout: ["Controlled", "Up the boards", "Stretch pass", "Reverse"],
  entry: ["Balanced", "Carry in", "Dump and chase", "Drop pass"],
  shooting: ["Work for the best chance", "Selective", "Balanced", "Shoot more", "Shoot on sight"],
  powerPlay: ["1-3-1", "Umbrella", "Overload"],
  penaltyKill: ["Box", "Diamond", "Wedge", "Aggressive"],
  emptyNet: ["Assistant decides", "Only when I say"],
  drawAttack: [
    "Assistant decides",
    "Hold the puck",
    "Point shot",
    "Shot from the slot",
    "Across to the far point",
  ],
  drawNeutral: ["Assistant decides", "Hold the puck", "Quick up the wing", "Dump it in"],
  drawOwn: [
    "Assistant decides",
    "Hold the puck",
    "Up the boards",
    "Behind the net",
    "Clear the zone",
  ],
} as const;
type Choices = { [K in keyof typeof tacticChoices]: (typeof tacticChoices)[K][number] };
type Draws = "drawAttack" | "drawNeutral" | "drawOwn";
/** Plays after a won draw are optional. Leaving one out holds the puck, as before 0.13.0. */
export type Tactics = Omit<Choices, Draws> & Partial<Pick<Choices, Draws>>;
export const defaultTactics: Tactics = {
  forecheck: "1-2-2",
  neutralZone: "1-2-2 trap",
  coverage: "Zone",
  offence: "Cycle",
  breakout: "Controlled",
  entry: "Balanced",
  shooting: "Balanced",
  powerPlay: "1-3-1",
  penaltyKill: "Box",
  emptyNet: "Assistant decides",
  drawAttack: "Assistant decides",
  drawNeutral: "Assistant decides",
  drawOwn: "Assistant decides",
};

export const instructionChoices = {
  shooting: ["Shoot less", "Team default", "Shoot more"],
  risk: ["Safe plays", "Team default", "Take risks"],
  physical: ["Avoid contact", "Team default", "Finish checks"],
  shifts: ["Short shifts", "Team default", "Long shifts"],
  // Ice time, since 0.15.0
  evenStrength: ["Less", "Team default", "More"],
  powerPlay: ["Less", "Team default", "More"],
  penaltyKill: ["Less", "Team default", "More"],
} as const;
export type Instruction = {
  [K in keyof typeof instructionChoices]?: (typeof instructionChoices)[K][number];
};
/** Send our unit out when theirs is on the ice. Indices start at 0. */
export type MatchRule = { unit: "forwards" | "defence"; ours: number; theirs: number };

/** Shares of even-strength time for four lines and three pairs, and of power-play time for the first unit, in percent */
export type IceTime = { forwards: number[]; defence: number[]; powerPlay: number };
export type TeamSheet = {
  clubId: string;
  name: string;
  short: string;
  /** field carries white text, trim is the accent */
  colors: { field: string; trim: string };
  players: PlayerSheet[];
  lines: Lines;
  tactics: Tactics;
  matching: MatchRule[];
  instructions: Record<string, Instruction>;
  /** Since 0.17.0. The bench changes its system by itself during the game. Left out, it never does. */
  adapts?: boolean;
  /** Since 0.15.0. Left out, the bench shares the time as it always did. */
  iceTime?: IceTime;
  staff?: BenchStaff;
  /** How well each unit knows each other, 0 to 100. Left out means 50, which has no effect. */
  chemistry?: { forwards: number[]; defence: number[] };
};
/** Ratings 0 to 99 of the people behind the bench. Left out means neutralStaff, which has no effect. */
export type BenchStaff = { coach: number; assistants: number; goalies: number; trainer: number };
export const neutralStaff: BenchStaff = { coach: 60, assistants: 60, goalies: 60, trainer: 60 };
export type MatchSetup = {
  matchId: string;
  seed: number;
  teams: [home: TeamSheet, away: TeamSheet];
  /** Injuries happen unless this is false. */
  rules: {
    playoff: boolean;
    injuries?: boolean;
    /**
     * Regular-season games level after 60 minutes: skaters a side in five minutes of overtime, 0 for
     * none, and whether a shootout follows or the game is a tie. Left out means 3 and a shootout.
     */
    overtime?: { skaters: 0 | 3 | 4 | 5; shootout: boolean };
  };
};

/** A one-shot bench order. The next legal change at this strength consumes it. */
export const unitLabels = {
  forwards: "Line",
  defence: "Pair",
  powerPlay: "Power play",
  penaltyKill: "Penalty kill",
  threeOnThree: "3-on-3",
  fourOnFour: "4-on-4",
  powerPlayFour: "4-on-3",
  penaltyKillThree: "Three-man kill",
} as const;
export type UnitKey = keyof typeof unitLabels;
export type NextUnit = { unit: UnitKey; index: number };
export const unitLabel = (q: NextUnit) => unitLabels[q.unit] + " " + (q.index + 1);

export type Command =
  | { type: "next-unit"; request: NextUnit | null }
  | { type: "tactics"; tactics: Partial<Tactics> }
  | { type: "lines"; lines: Lines }
  | { type: "matching"; rules: MatchRule[] }
  | { type: "instruction"; playerId: string; instruction: Instruction }
  | { type: "goalie"; playerId: string }
  | { type: "empty-net"; pulled: boolean }
  | { type: "timeout" };
export type TimedCommand = { at: number; side: Side; command: Command };
export type Receipt = {
  /** Engine time the command was received. Replaying the log at these times reproduces the game. */
  at: number;
  side: Side;
  command: Command;
  status: "accepted" | "rejected";
  applies: "immediately" | "next change" | "next whistle";
  /** recorded means the engine stores the command but does not model its effect yet. */
  effect: "modelled" | "recorded";
  reason?: string;
  period: number;
  clock: number;
};

/** One tracking sample. Ten or more per second of game time. */
export type Frame = {
  t: number;
  period: number;
  /** Seconds left in the period */
  clock: number;
  running: boolean;
  /** Everyone on the ice, including players still leaving on a change */
  onIce: string[];
  /** First N entries are active across both teams. Remaining bodies are skating off.
   * Older engines omit the boundary. Motion always covers the whole list. */
  activeCount?: number;
  /** x, y, vx, vy for each id in onIce. Feet and feet per second. */
  motion: Float32Array;
  puck: { x: number; y: number; z: number };
  carrier: string | null;
  possession: Side | null;
};

export type EventType =
  | "faceoff"
  | "pass"
  | "entry"
  | "shot"
  | "goal"
  | "hit"
  | "giveaway"
  | "takeaway"
  | "penalty"
  | "stoppage"
  | "goalie-change"
  | "timeout"
  | "injury"
  | "period-start"
  | "period-end"
  | "shootout"
  | "coaching"
  | "final";
export type MatchEvent = {
  id: number;
  t: number;
  period: number;
  clock: number;
  type: EventType;
  side: Side | null;
  /** Only emitted once all requested skaters have actually entered. */
  deployed?: NextUnit;
  /** Main player: shooter, passer, faceoff winner, penalised player */
  player?: string;
  /** Goalie, receiver, faceoff loser, fouled player */
  other?: string;
  assists?: string[];
  /** Where it happened. to is the end of a pass or shot. */
  x?: number;
  y?: number;
  to?: { x: number; y: number };
  outcome?: "goal" | "saved" | "missed" | "blocked" | "complete" | "failed" | "carried" | "dumped";
  shotType?: string;
  /** Scoring probability from the engine. null when it has no model. */
  xg?: number | null;
  strength?: string;
  minutes?: number;
  infraction?: string;
  /** The set play a clean faceoff win started */
  play?: string;
  /** Games suspended, on the penalty that caused it */
  games?: number;
  days?: number;
  /** When the play leading here began, so a highlight can start there */
  from?: number;
  score: [home: number, away: number];
  /** 0 routine, 1 comprehensive, 2 extended, 3 key, 4 goal. Drives the highlight modes. */
  importance: 0 | 1 | 2 | 3 | 4;
  text: string;
};

export type StatLine = {
  g: number;
  a: number;
  sog: number;
  attempts: number;
  xg: number | null;
  /** Seconds */
  toi: number;
  ppToi: number;
  pkToi: number;
  plusMinus: number;
  hits: number;
  blocks: number;
  pim: number;
  /** Penalty minutes other clubs took on this player. Engines before 0.6.0 do not count them. */
  drawn?: number;
  fow: number;
  fol: number;
  passes: number;
  passesCompleted: number;
  giveaways: number;
  takeaways: number;
  /** On-ice shot attempts and expected goals at even strength */
  onFor: number;
  onAgainst: number;
  onXgFor: number | null;
  onXgAgainst: number | null;
  /** Goalies */
  sa: number;
  ga: number;
  xga: number | null;
  /** Shots and goals against from the engine's high-danger class */
  hdsa: number;
  hdga: number;
};
export type TeamStat = {
  score: number;
  shots: number;
  attempts: number;
  xg: number | null;
  hits: number;
  blocks: number;
  fow: number;
  pim: number;
  ppGoals: number;
  ppChances: number;
  /** Seconds of puck possession, and of possession in the attacking zone */
  possession: number;
  zone: number;
  passes: number;
  passesCompleted: number;
  giveaways: number;
  takeaways: number;
  entries: number;
  entriesCarried: number;
};
export type Penalty = {
  player: string;
  side: Side;
  infraction: string;
  minutes: number;
  remaining: number;
};
/** Complete at time t. Sent at least every five seconds of play and with every score, shot or penalty. */
export type GameState = {
  t: number;
  period: number;
  clock: number;
  strength: string;
  penalties: Penalty[];
  goalies: [string, string];
  netEmpty: [boolean, boolean];
  timeouts: [number, number];
  /** Units on the ice, as indices into Lines. special replaces them on a power play. */
  units: { forwards: number; defence: number; special: "pp" | "pk" | null; reduced?: UnitKey }[];
  /** 0 spent to 100 fresh. null when the engine does not model it. */
  energy: Record<string, number> | null;
  players: Record<string, StatLine>;
  teams: [TeamStat, TeamStat];
  byPeriod: [number[], number[]];
};
export type Batch = { frames: Frame[]; events: MatchEvent[]; states: GameState[]; done: boolean };
/** TIE only when the setup allows it */
export type Finish = "REG" | "OT" | "SO" | "TIE";
/** Seconds in active engine slots 0..5 and goal, by the same strength as skater TOI.
 * Regular lines use LW, C, RW, LD, RD, extra. PP uses left flank, bumper, right
 * flank, point, net front. PK uses F2, F1, vacant, D1, D2. These are assignments,
 * not coordinates or training credit. Temporary substitutions retain their actual slot. */
export type SlotSeconds = [number, number, number, number, number, number, number];
export type SlotTime = {
  version: 1;
  players: Record<string, { even: SlotSeconds; pp: SlotSeconds; pk: SlotSeconds }>;
};

/** First extra checker actually directed at a carrier per side at five on five.
 * The forecheck order itself stays in force. Absence on older reports is unknown. */
export type PressureTrace = {
  adjustments?: {
    side: Side;
    t: number;
    period: number;
    clock: number;
    score: number[];
    reverse?: { opponent: Tactics["forecheck"]; takeaways: number };
    forecheck?: Tactics["forecheck"];
    shooting?: Tactics["shooting"];
  }[];
  version: 1;
  assignments: {
    side: Side;
    t: number;
    period: 3;
    clock: number;
    score: [home: number, away: number];
    requested: Tactics["forecheck"];
    system: Tactics["forecheck"];
    reason: "trailing-late";
    checker: string;
    carrier: string;
  }[];
};

export type MatchReport = {
  pressureTrace?: PressureTrace;
  slotTime?: SlotTime;
  matchId: string;
  engine: EngineInfo;
  finish: Finish;
  score: [number, number];
  final: GameState;
  /** Without routine passes when the game ran without tracking */
  events: MatchEvent[];
  injuries: { player: string; description: string; days: number }[];
  /** Games each player must sit out afterwards */
  suspensions?: { player: string; reason: string; games: number }[];
  /** Why the puck changed clubs, by cause. Most changes earn nobody a giveaway or takeaway. */
  changes?: Record<string, number>;
  stars: string[];
};

export type EngineInfo = {
  id: string;
  name: string;
  version: string;
  contract: number;
  /** true labels every screen and saved result as preview data */
  preview: boolean;
  /** Commands whose effects the engine models. The rest are recorded. */
  models: Command["type"][];
};
export interface MatchSession {
  readonly setup: MatchSetup;
  readonly time: number;
  /** Runs until engine time reaches t or the game ends. Returns only what is new. */
  advance(t: number): Promise<Batch>;
  send(side: Side, command: Command): Promise<Receipt>;
  /** Available once the game is over. */
  report(): MatchReport;
  close(): void;
}
export interface SimulationEngine {
  readonly info: EngineInfo;
  /** The same setup and command log must always produce the same game. */
  open(setup: MatchSetup, log?: TimedCommand[]): Promise<MatchSession>;
  /** Result only, for games nobody watches. Same score and statistics as open would give. */
  result(setup: MatchSetup, log?: TimedCommand[]): Promise<MatchReport>;
}

export const other = (side: Side): Side => (side === "home" ? "away" : "home");
export const sideIndex = (side: Side) => (side === "home" ? 0 : 1);
export const emptyStats = (): StatLine => ({
  g: 0,
  a: 0,
  sog: 0,
  attempts: 0,
  xg: 0,
  toi: 0,
  ppToi: 0,
  pkToi: 0,
  plusMinus: 0,
  hits: 0,
  blocks: 0,
  pim: 0,
  fow: 0,
  fol: 0,
  passes: 0,
  passesCompleted: 0,
  giveaways: 0,
  takeaways: 0,
  onFor: 0,
  onAgainst: 0,
  onXgFor: 0,
  onXgAgainst: 0,
  sa: 0,
  ga: 0,
  xga: 0,
  hdsa: 0,
  hdga: 0,
});

/** Problems that would stop an engine from starting. Empty when the sheet is playable. */
export function checkSheet(sheet: TeamSheet): string[] {
  const known = new Map(sheet.players.map((p) => [p.id, p]));
  return checkLines(sheet.lines, known);
}
export function checkLines(l: Lines, known: Map<string, { position: Position }>): string[] {
  const out: string[] = [];
  if (l.forwards.length !== 4 || l.forwards.some((x) => x.length !== 3))
    out.push("Four forward lines of three are needed.");
  if (l.defence.length !== 3 || l.defence.some((x) => x.length !== 2))
    out.push("Three defence pairs are needed.");
  if (l.powerPlay.length !== 2 || l.powerPlay.some((x) => x.length !== 5))
    out.push("Two power-play units of five are needed.");
  if (l.penaltyKill.length !== 2 || l.penaltyKill.some((x) => x.length !== 4))
    out.push("Two penalty-kill units of four are needed.");
  const even = [...l.forwards.flat(), ...l.defence.flat()];
  if (new Set(even).size !== even.length) out.push("A skater is in two even-strength spots.");
  for (const unit of [...l.powerPlay, ...l.penaltyKill])
    if (new Set(unit).size !== unit.length)
      out.push("A skater is twice in one special-teams unit.");
  if (l.extra && (l.extra.length !== 6 || new Set(l.extra).size !== 6))
    out.push("The extra-attacker unit needs six different skaters.");
  const skaters = [...even, ...(l.extra ?? []), ...l.powerPlay.flat(), ...l.penaltyKill.flat()];
  for (const [rows, size, label] of [
    [l.threeOnThree, 3, "3-on-3"],
    [l.fourOnFour, 4, "4-on-4"],
    [l.powerPlayFour, 4, "4-on-3"],
    [l.penaltyKillThree, 3, "Three-man penalty kill"],
  ] as const) {
    if (rows === undefined) continue;
    if (
      !Array.isArray(rows) ||
      rows.length !== 2 ||
      rows.some((r) => !Array.isArray(r) || r.length !== size || new Set(r).size !== size)
    )
      out.push(`${label} needs two units of ${size} different skaters.`);
    else skaters.push(...rows.flat());
  }
  if (skaters.some((id) => !known.has(id))) out.push("A line includes someone who is not dressed.");
  if (skaters.some((id) => known.get(id)?.position === "G"))
    out.push("A goalie is in a skater spot.");
  if (l.goalies[0] === l.goalies[1] || l.goalies.some((id) => known.get(id)?.position !== "G"))
    out.push("Two different goalies are needed.");
  return [...new Set(out)];
}
