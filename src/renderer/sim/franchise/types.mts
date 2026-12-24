import type {
  EngineInfo,
  Finish,
  Instruction,
  Lines,
  MatchRule,
  MatchSetup,
  Position,
  Ratings,
  StatLine,
  Tactics,
  TimedCommand,
} from "../engine/contract.mts";

export type { Position, Ratings, StatLine };
export type SeasonLine = StatLine & {
  season: number;
  playoffs: boolean;
  clubId: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  so: number;
};
export type Contract = {
  salary: number;
  /** Seasons left, counting this one */
  years: number;
  noTrade: boolean;
  entry: boolean;
};
export const focuses = [
  "Balanced",
  "Skating",
  "Shooting",
  "Playmaking",
  "Defence",
  "Strength",
  "Faceoffs",
  "Goaltending",
] as const;
export type Focus = (typeof focuses)[number];
export type Player = {
  id: string;
  name: string;
  number: number;
  position: Position;
  shoots: "L" | "R";
  birth: string;
  nation: string;
  ratings: Ratings;
  potential: number;
  clubId: string | null;
  /** club plays, minors is the affiliate, rights is an unsigned draftee, pool is the coming draft */
  status: "club" | "minors" | "rights" | "free" | "pool" | "retired";
  contract: Contract | null;
  injury: { description: string; until: string } | null;
  focus: Focus;
  drafted: { year: number; round: number; overall: number; clubId: string } | null;
  career: SeasonLine[];
  /** Overall at the start of each season, for the development chart */
  growth: { season: number; overall: number }[];
};
export type StaffRole = "Head coach" | "Assistant coach" | "Goalie coach" | "Scout" | "Trainer";
export type Staff = {
  id: string;
  name: string;
  role: StaffRole;
  rating: number;
  salary: number;
  years: number;
  clubId: string | null;
};
export type Club = {
  id: string;
  city: string;
  nickname: string;
  short: string;
  field: string;
  trim: string;
  division: string;
  conference: string;
  lines: Lines | null;
  tactics: Tactics;
  matching: MatchRule[];
  instructions: Record<string, Instruction>;
  plan: "Contending" | "Building" | "Rebuilding";
};
export type Pick = { id: string; year: number; round: number; original: string; owner: string };
export type Game = {
  id: string;
  date: string;
  home: string;
  away: string;
  series?: string;
  result?: {
    score: [number, number];
    finish: Finish;
    shots: [number, number];
    engine: string;
    preview: boolean;
    goals: { player: string; clubId: string; period: number; clock: number; assists: string[] }[];
    stars: string[];
    byPeriod: [number[], number[]];
  };
};
export type Series = {
  id: string;
  round: number;
  /** Better seed first */
  clubs: [string, string];
  wins: [number, number];
  winner?: string;
  conference: string;
};
export type Phase = "Regular season" | "Playoffs" | "Draft" | "Free agency" | "Training camp";
export type Config = {
  name: string;
  clubs: 8 | 16 | 24 | 32;
  games: number;
  cap: number;
  floor: number;
  minimum: number;
  roster: number;
  playoffClubs: number;
  bestOf: 3 | 5 | 7;
  draftRounds: number;
  injuries: boolean;
  tradeDeadline: boolean;
  startYear: number;
  seed: number;
};
export type News = {
  id: number;
  date: string;
  kind: "Club" | "League" | "Trade" | "Injury" | "Contract" | "Scouting";
  title: string;
  body: string;
  playerId?: string;
  read?: boolean;
};
export type Deal = {
  id: string;
  date: string;
  /** Offering club first */
  clubs: [string, string];
  players: [string[], string[]];
  picks: [string[], string[]];
};
export type Season = {
  year: number;
  champion: string;
  runnerUp: string;
  best: { clubId: string; pts: number };
  awards: { name: string; playerId: string; name2: string; value: string }[];
  standings: {
    clubId: string;
    gp: number;
    w: number;
    l: number;
    otl: number;
    pts: number;
    gf: number;
    ga: number;
  }[];
};
export type League = {
  schema: 1;
  id: string;
  config: Config;
  /** Where the roster came from */
  source: { kind: "original" | "import"; label: string; statement?: string };
  engine: EngineInfo["id"];
  rng: number;
  user: string;
  /** Starting year of the current season */
  season: number;
  date: string;
  phase: Phase;
  clubs: Club[];
  players: Record<string, Player>;
  staff: Staff[];
  schedule: Game[];
  stats: Record<string, SeasonLine>;
  playoffStats: Record<string, SeasonLine>;
  series: Series[];
  picks: Pick[];
  dead: { clubId: string; playerId: string; amount: number; years: number }[];
  waivers: { playerId: string; clubId: string; date: string; claims: string[] }[];
  /** Offers waiting for the user */
  offers: Deal[];
  talks: Record<string, { rounds: number; until: string }>;
  scouting: { knowledge: Record<string, number>; assigned: Record<string, string>; list: string[] };
  draft: {
    order: string[];
    made: { overall: number; pickId: string; clubId: string; playerId: string }[];
  } | null;
  news: News[];
  moves: { date: string; kind: string; text: string; clubs: string[] }[];
  history: Season[];
  serial: number;
};
/** What a watched game needs to be replayed. Kept outside the career file. */
export type Archive = {
  key: string;
  gameId: string;
  season: number;
  date: string;
  setup: MatchSetup;
  log: TimedCommand[];
  engine: { id: string; version: string };
  score: [number, number];
  /** Fingerprint of the whole game, from engine/digest.mts. Older recordings have none. */
  digest?: string;
};
