import type { Coach } from "./coach.mts";
import type {
  Ability,
  EngineInfo,
  Finish,
  IceTime,
  Instruction,
  Lines,
  MatchRule,
  MatchSetup,
  SlotTime,
  PressureTrace,
  Position,
  Ratings,
  StatLine,
  Tactics,
  TimedCommand,
} from "../engine/contract.mts";
import type { Overtime } from "./eras.mts";
import type { Plan } from "./plans.mts";

export type { Position, Ratings, StatLine };
/** Consecutive appearances in this competition. Dates are games played, not contract dates. */
export type ClubStint = [
  club: string,
  first: string,
  last: string,
  games: number,
  seconds: number,
  goals: number,
  assists: number,
  faced: number,
  allowed: number,
];
export type SeasonLine = StatLine & {
  season: number;
  playoffs: boolean;
  clubId: string;
  stints?: ClubStint[];
  gp: number;
  w: number;
  l: number;
  otl: number;
  /** Only in leagues with ties */
  t?: number;
  so: number;
};
/** The sum of a retired player's season lines */
export type CareerTotal = Omit<SeasonLine, "season" | "playoffs" | "clubId" | "stints"> & {
  seasons: number;
  first: number;
  last: number;
  /** In the order the player joined them */
  clubs: string[];
};
/** A season outside the main league. sa, ga and w are for goalies. */
export type AppearanceTotals =
  | [goals: number, assists: number]
  | [goals: number, assists: number, shotsFaced: number, allowed: number, wins: number];
export type WorldLine = {
  season: number;
  team: string;
  gp: number;
  g: number;
  a: number;
  sa?: number;
  ga?: number;
  w?: number;
};
export type WorldRow = [w: number, l: number, otl: number, gf: number, ga: number];
export type ClauseKind = "NMC" | "NTC" | "M-NTC";
export type Clause = {
  kind: ClauseKind;
  /** M-NTC: the clubs it blocks. Left out when the source did not say, which is not the same as none. */
  clubs?: string[];
  /** M-NTC without a list: how many clubs it blocks, if known */
  size?: number;
  /** M-NTC that also stops waivers and the affiliate */
  noMove?: boolean;
  /** First season it counts. Left out means now. */
  from?: number;
};
export type PayTerms = { minorSalary?: number; oneWay?: true };
export type Contract = PayTerms & {
  salary: number;
  /** Published opening cap hit before simulation adjustments. Zero marks a simulated deal. */
  openingHit?: number;
  /** Seasons left, counting this one */
  years: number;
  clause?: Clause;
  entry: boolean;
  /** An extension that is signed and starts when this deal ends */
  next?: PayTerms & { salary: number; years: number; clause?: Clause; promise?: PromiseKind };
  /** Clubs that traded the player away and still pay part of the salary, for as long as it runs */
  retained?: { clubId: string; amount: number; years: number }[];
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
export type Mark = {
  date: string;
  at: string;
  gp: number;
  toi: number;
  /** Hardly played before this date */
  sits?: boolean;
};
export type PromiseKind = "line" | "minutes" | "powerPlay" | "penaltyKill" | "starts" | "playoffs";
/** A promise by the user's club, for one season. See promises.mts. */
export type Vow = {
  kind: PromiseKind;
  clubId: string;
  season: number;
  /** The last games: minutes played, or 1 where it was kept and 0 where not */
  log: number[];
  /** The day the player said it is not being kept */
  warned?: string;
  /** The warning cleared, but fewer than eight games remain in the new sample. */
  recovered?: true;
};
export type InjuryEpisode = {
  description: string;
  until: string;
  days?: number;
  slipped?: boolean;
};
export type Player = {
  id: string;
  name: string;
  number: number;
  position: Position;
  alternate?: Position;
  estimatedRating?: boolean;
  /** Came with the roster, so a drawn face would pretend to be a real person. Left out for the invented. */
  real?: true;
  /** Version of the face derived from the career seed and generated draft ID. */
  prospectFace?: 1;
  /** Import supplied no birthday. The estimate is only for age calculations. */
  estimatedBirth?: true;
  /** Season explicitly marked rookie-eligible by the imported NHL roster. */
  openingRookie?: number;
  height?: number;
  weight?: number;
  shoots: "L" | "R";
  birth: string;
  firstDeal?: { age: number; season: number; eleven?: number };
  nation: string;
  ratings: Ratings;
  /** The level growth heads for */
  potential: number;
  /** Left out until a player breaks out after 24. Before that it follows from the potential. See ceilingOf. */
  ceiling?: number;
  clubId: string | null;
  /** club plays, minors is the affiliate, rights is an unsigned draftee, pool is the coming draft */
  /** Modeled college entry, independent of draft ownership and source identities. */
  collegePath?: { school: number; entered: number; left?: string };
  worldOrigin?: import("./worldRecruit.mts").WorldOrigin;
  status: "club" | "minors" | "rights" | "free" | "pool" | "retired" | "affiliate";
  /** AHL employment only. No NHL rights or cap charge. Missing pay or term means undisclosed. */
  ahlDeal?: { clubId: string; salary?: number; through?: number };
  contract: Contract | null;
  /** `days` is what was expected at first. `slipped` is set when the date has moved once. */
  injury: (InjuryEpisode & { overlapping?: InjuryEpisode[] }) | null;
  /** The club following medical updates and the report it last reviewed. Never changes eligibility. */
  recoveryWatch?: { clubId: string; checked: string; window: [string, string] };
  /** Days of this regular season lost to injury, until the next camp */
  away?: number;
  /** Club games still to sit out */
  suspension: { reason: string; games: number } | null;
  focus: Focus;
  plan?: Plan;
  drafted: { year: number; round: number; overall: number; clubId: string } | null;
  /** Empty for a retired player once the season is filed. See totals.mts. */
  career: SeasonLine[];
  /** What the player did for each club, until retirement. From legacy.mts. */
  served?: Record<string, Served>;
  /** Seasons with the affiliate, kept apart from league totals */
  minors?: SeasonLine[];
  /** Retired players only */
  totals?: {
    regular?: CareerTotal;
    playoffs?: CareerTotal;
    affiliate?: CareerTotal;
    affiliatePlayoffs?: CareerTotal;
  };
  /** Seasons in the leagues prospects play in, oldest first */
  world?: WorldLine[];
  /** Simulated domestic club registration, independent of NHL rights. */
  domestic?: import("./domesticSelection.mts").DomesticSeason[];
  /** Forward-only appearances, one compact list of days since July 1 per stint. */
  appearances?: [
    season: number,
    competition: string,
    club: string,
    days: number[],
    totals?: AppearanceTotals,
  ][];
  abroad?: import("./abroad.mts").Placement;
  abilities?: Ability[];
  /** 0 to 100. Left out means 60. */
  morale?: number;
  usageTrust?: import("./roleTrust.mts").UsageTrust;
  /** Games and ice time at the start of the last two months, to judge a role by what happened since */
  marks?: Mark[];
  promise?: Vow;
  /** The last promise to this player that was broken */
  letDown?: { clubId: string; season: number };
  /** The player has asked for a trade */
  request?: { date: string; reason: string };
  /** The club from the area the player grew up in */
  home?: string;
  /** Overall at the start of each season, for the development chart */
  growth: { season: number; overall: number }[];
};
export type StaffRole = "Head coach" | "Assistant coach" | "Goalie coach" | "Scout" | "Trainer";
export type Confidence = "Low" | "Moderate" | "High";
export type ScoutView = [
  watched: string,
  counted: string,
  now: number,
  peak: number,
  learns: number,
  looks: number,
  rating: number,
  coverage: number,
];
/** What staff expected of a player at one camp, and what they saw in the season before. See peaks.mts. */
export type PeakView = [
  season: number,
  low: number,
  high: number,
  confidence: Confidence,
  notes: string[],
];
export type DraftView = [date: string, low: number, high: number, confidence: Confidence];
export type ScoutSecondOpinion = { date: string; scoutId: string; playerId: string };
export type Staff = {
  id: string;
  name: string;
  role: StaffRole;
  rating: number;
  salary: number;
  years: number;
  clubId: string | null;
  /** Offers made to them that were not enough, and until when they no longer listen */
  talks?: { tries: number; until?: string };
  /** Worked for the user until this summer */
  former?: boolean;
  /** The retired player they used to be, from secondCareers.mts */
  playerId?: string;
  /** Carries the name of a real coach */
  real?: true;
};
/** Starts asked of the first goalie in 82 games. With "own" the user's lines decide every game. */
export type Workload = 45 | 55 | 62 | "own";
export type Leaders = {
  /** Left out while nobody is named. Null when the user wants no captain. */
  captain?: string | null;
  alternates: string[];
  /** The day the captain was named */
  since?: string;
  /** Start of each current letter holder's continuous service. Null marks a departure awaiting weekly settlement. */
  tenure?: Record<string, string | null>;
  /** Players who had the C taken away, and when */
  lost?: Record<string, string>;
  /** The last captain who left during a season */
  left?: { id: string; date: string };
};
/** Why someone minds or likes a trade, and whose trade it was */
export type Feeling = { why: "friend" | "selling" | "buying" | "leaders"; id: string };
/** Zero-based even-strength slot. No locks means the existing lineup behavior. */
export type LineLock = {
  unit: "forwards" | "defence";
  row: number;
  slot: number;
  playerId: string;
};
export type Club = {
  id: string;
  /** Fixed first-season cap difference for the December 2026 start. No cash changes hands. */
  openingAdjustment?: number;
  city: string;
  nickname: string;
  short: string;
  field: string;
  trim: string;
  division: string;
  conference: string;
  lines: Lines | null;
  lineLocks?: LineLock[];
  /** The NHL assistant's late-season development suggestion was addressed. */
  prospectReviewSeason?: number;
  tactics: Tactics;
  matching: MatchRule[];
  instructions: Record<string, Instruction>;
  /** Left out means the usual split */
  iceTime?: IceTime;
  /** Seconds played in the last games by each skater of the user's club */
  recentIce?: Record<string, number[]>;
  /** Left out means the assistant decides */
  workload?: Workload;
  /** Explicit NHL goalie-coach permission for back-to-backs with the listed starter. */
  goalieRest?: true;
  /** The user's choice for one game */
  start?: { game: string; id: string };
  plan: "Contending" | "Building" | "Rebuilding";
  /** Who wears a letter. Left out until the first Monday. See leaders.mts. */
  leaders?: Leaders;
  /** Trades of the last two months and who minds them, by player id. See friends.mts. */
  trades?: { date: string; sent: string[]; by: Record<string, Feeling> }[];
  /** Recent games each line and pair has played together, by sorted player ids */
  together: Record<string, number>;
};
export type Pick = {
  id: string;
  year: number;
  round: number;
  original: string;
  owner: string;
  openingHold?: true;
};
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
    /** Identifies the expected recording even if its separate write fails. */
    replayDigest?: string;
    goals: { player: string; clubId: string; period: number; clock: number; assists: string[] }[];
    stars: string[];
    byPeriod: [number[], number[]];
    /** Verified senior first game, captured at filing before future trades. */
    debut?: { playerId: string; clubId: string; seconds: number; points: number };
    /** Goalies of record, home first */
    goalies?: [string, string];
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
  /** How far real players start from their ratings. Left out means not at all. */
  variation?: "Real" | "Slight" | "Large";
  /** When a regular-season game is level after 60 minutes. Left out means today's rule. */
  overtime?: Overtime;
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
  /** Percent the cap, floor and minimum salary rise after each season. Left out means none. */
  capGrowth?: number;
  /** Varied: `capGrowth` is the average, and each year differs. Left out means the same every year. */
  nhlRules?: boolean;
  clubIdentity?: boolean;
  draftHorizon?: 4;
  officeVersion?: 1 | 2 | 3;
  capPath?: "Steady" | "Varied";
  /** Lets the user change contracts directly */
  commissioner?: boolean;
  seed: number;
};
/** Something an insider heard. True on its day, and with an end once it is known what came of it. */
export type Rumor = {
  playerId: string;
  clubId: string;
  date: string;
  kind: "unhappy" | "shopped";
  why: string;
  end?: { date: string; how: "traded" | "asked" | "over"; to?: string };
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
  /** Share of a moving player's salary the sending club keeps paying, up to a half */
  retain?: Record<string, number>;
  /** Conditions on picks in this deal, by pick id */
  terms?: Record<string, PickTerms>;
  /** Recalls and assignments that happen together with the trade, by player id */
  moves?: Record<string, "club" | "minors">;
};
/** A player's answer about one club. It says nothing about any other club. */
export type Waive = { playerId: string; to: string; yes: boolean; date: string; until: string };
/** A name on a list of records. from and to are seasons. */
export type RecordMark = { id: string; name: string; value: number; from: number; to: number };
/** Seasons, goals, assists and goalie wins for one club, and the number worn there */
export type Served = { n: number; from: number; g: number; a: number; w: number; no: number };
export type Legacy = {
  records: Record<
    string,
    Record<"season" | "career", Partial<Record<"points" | "g" | "a" | "w", RecordMark[]>>>
  >;
  numbers: {
    clubId: string;
    number: number;
    id: string;
    name: string;
    from: number;
    to: number;
    /** The user has not decided yet */
    open?: true;
  }[];
};
export type Season = {
  year: number;
  /** Seasons from before 0.5.4 have neither */
  series?: { round: number; clubs: [string, string]; wins: [number, number] }[];
  leaders?: { id: string; name: string; clubId: string; g: number; a: number }[];
  champion: string;
  /** The champions' players, as engraved on the trophy. Older seasons have none. */
  names?: string[];
  runnerUp: string;
  best: { clubId: string; pts: number };
  awards: { name: string; playerId: string; name2: string; value: string }[];
  standings: {
    clubId: string;
    gp: number;
    w: number;
    l: number;
    otl: number;
    t?: number;
    pts: number;
    gf: number;
    ga: number;
  }[];
};
/** Another club's offer to a free agent, who decides on the day `until` */
export type Bid = {
  playerId: string;
  clubId: string;
  salary: number;
  years: number;
  clause?: ClauseKind;
  until: string;
};
/** A restricted free agent and the club, waiting for an arbitrator */
export type Hearing = {
  /** Missing on older hearings. Do not assume a player election. */
  filedBy?: "player" | "club";
  playerId: string;
  clubId: string;
  date: string;
  /** What each side asked for */
  club: number;
  player: number;
  award?: { salary: number; years: number };
};
/** A restricted free agent has signed with another club. The old club can match until the date. */
export type Sheet = {
  id: string;
  playerId: string;
  from: string;
  to: string;
  salary: number;
  years: number;
  until: string;
  /** Picks the old club gets if it lets the player go */
  picks: string[];
};
/** Part of a trade that is decided later: `pick` moves from `from` to `to` if it happens. */
export type PickTerms = {
  kind: "playoffs" | "games" | "points" | "lottery";
  /** Club or player it is about, and the number to reach. For lottery, the places protected. */
  subject: string;
  target: number;
};
export type Condition = PickTerms & {
  id: string;
  pick: string;
  from: string;
  to: string;
  season: number;
  /** Moves instead when the condition is not met */
  otherwise?: string;
};
/** How a club's affiliate plays. What is left out is as usual, and the tactics are the club's own. */
export type Bench = {
  [
    K in
      | "lines"
      | "lineLocks"
      | "tactics"
      | "matching"
      | "instructions"
      | "iceTime"
      | "recentIce"
      | "workload"
      | "start"
      | "together"
  ]?: Club[K];
};
/** A game of the world juniors, between nations */
export type CupGame = {
  replayDigest?: string;
  standout?: { playerId: string; goals: number; assists: number };
  id: string;
  date: string;
  home: string;
  away: string;
  stage: "Group" | "Semifinal" | "Bronze game" | "Final";
  score?: [number, number];
  finish?: Finish;
};
/** Money of one season. The order of the lines is the order on the page. */
export type Ledger = {
  season: number;
  /** Set when the books were opened during the season, which is then only partly in them */
  since?: string;
  /** In the bank when the season began */
  open: number;
  in: Record<"tickets" | "concessions" | "sponsors" | "league" | "owner", number>;
  out: Record<"players" | "buyouts" | "staff" | "operations" | "payout", number>;
  /** Home games and everyone who came to them */
  gates: number;
  crowd: number;
};
export type Goal = {
  kind:
    | "rounds"
    | "playoffs"
    | "place"
    | "result"
    | "crowd"
    | "young"
    | "centres"
    | "defencemen"
    | "usage"
    | "wins"
    | "offence"
    | "defence";
  baseline?: number;
  cohort?: string[];
  farmUsed?: number;
  used?: number;
  missed?: number;
  target: number;
  /** Trust won or lost */
  worth: number;
};
/** Money and owner of the user's club, from office.mts */
export type Office = {
  owner?: {
    patience: number;
    ambition: number;
    spending: number;
    involvement: number;
    priority: "Development" | "Attendance" | "Results";
  };
  mandate?: {
    start: number;
    years: number;
    plan: Club["plan"];
    choice: "Open" | "Accepted" | "Countered";
    cost: number;
  };
  updates?: {
    season: number;
    stage: "Game 20" | "Midseason" | "Trade deadline" | "Final";
    text: string;
  }[];
  sales?: {
    mode: "Delegated" | "Access" | "Renewals" | "Premium";
    sold: number;
    memberPrice: number;
    priceSum: number;
    dates: number;
    approved: number;
    protectedStaff: number;
  };
  youthGames?: number;
  /** Ticket price against the usual one */
  price: number;
  /** How much the town cares, 0 to 100 */
  interest: number;
  /** How much the owner trusts the user, 0 to 100 */
  trust: number;
  book: Ledger;
  past: Ledger[];
  goals: Goal[];
  reviews: {
    season: number;
    /** Staffing authority for the following season, in review goal order. */
    staffReward?: { amount: number; contributions: number[] };
    goals: (Goal & { met: boolean; text: string; change?: number })[];
    trust: number;
    champion: boolean;
  }[];
  /** This season's home games, newest first */
  home: { id: string; crowd: number; income: number }[];
};
/** The club the pick was issued to, who owned it then, the prospect, and 1 at a thin position */
export type MockPick = [original: string, owner: string, playerId: string, fits: 0 | 1];
export type Mock = {
  by: "Media" | "Staff";
  stage: "Midseason" | "Deadline" | "Draft";
  date: string;
  /** The first round, first pick first */
  picks: MockPick[];
};
/** Something the user's club did that a player's agent remembers. See agents.mts. */
export type AgentNote = {
  /** The club that negotiated or made the promise, even when the player has moved. */
  clubId: string;
  date: string;
  kind: "kept" | "deal" | "insult" | "failed" | "broken";
  playerId: string;
  /** For when the player is no longer in the career */
  name: string;
};
/** An offer by the user to a player, and the answer. See offers.mts. */
export type PastOffer = PayTerms & {
  date: string;
  salary: number;
  years: number;
  clause?: ClauseKind;
  promise?: PromiseKind;
  /** "ended": the agent ended negotiations */
  answer: "accept" | "counter" | "insult" | "ended";
  /** What the agent asked for in return */
  want?: { salary: number; years: number };
};
/** Regular season or playoffs with one club: games, goals, assists and goalie wins */
export type TradeSums = { gp: number; g: number; a: number; w: number };
export type TradedPlayer = {
  id: string;
  name: string;
  position: Position;
  /** What was known on the day. Never changed. */
  age: number;
  overall: number;
  salary?: number;
  years?: number;
  /** Share of the salary the old club keeps paying */
  kept?: number;
  /** The peak the user's staff expected, for players who were still growing */
  range?: [number, number];
  /** For the new club, regular season and playoffs */
  since: [TradeSums, TradeSums];
  /** The statistics at the last look, while the player is with the new club */
  seen?: { season: number; games: [TradeSums, TradeSums] };
  /** When the player left the new club */
  left?: string;
};
export type TradedPick = {
  id: string;
  label: string;
  terms?: string;
  /** The pick that moves instead when a protected one stays */
  instead?: { id: string; label: string };
  /** Who was drafted with it, and by whom */
  taken?: { id: string; name: string; overall: number; clubId: string };
};
/** A trade by the user, from pastTrades.mts. The user's club at the time and what it gave come first. */
export type PastTrade = {
  id: string;
  date: string;
  clubs: [string, string];
  /** Place of the user's club in the league that day */
  place?: number;
  players: [TradedPlayer[], TradedPlayer[]];
  picks: [TradedPick[], TradedPick[]];
  /** Why, in the user's words */
  note?: string;
};
export type League = {
  /** Explicit per-career opt-in only. Absent in normal careers. */
  previewEngine?: Archive["engine"];
  openingMarket?: {
    rows: number;
    held: { reason: string; name: string; source: string }[];
    assumed: string[];
    verified: string[];
  };
  schema: 18;
  /** Only in the view of the AHL that affiliate.mts makes. Never saved. */
  level?: "AHL";
  id: string;
  /** The user as a person, from coach.mts. Left out until they make one. */
  coach?: Coach;
  /** Local manager identity, independent of paid staff and simulation attributes. */
  gm?: { id: string; name: string; nation?: string; age: number; look: Coach["look"] };
  config: Config;
  /** Where the roster came from */
  source: { kind: "original" | "import"; label: string; statement?: string };
  engine: EngineInfo["id"];
  rng: number;
  employment?: import("./jobTransfer.mts").EmploymentFile;
  user: string;
  /** Starting year of the current season */
  season: number;
  date: string;
  phase: Phase;
  clubs: Club[];
  players: Record<string, Player>;
  staff: Staff[];
  schedule: Game[];
  preseason?: { games: Game[]; stats: Record<string, SeasonLine> };
  stats: Record<string, SeasonLine>;
  playoffStats: Record<string, SeasonLine>;
  lotteryWins?: { id: string; year: number }[];
  series: Series[];
  picks: Pick[];
  dead: { clubId: string; playerId: string; amount: number; years: number }[];
  hearings: Hearing[];
  sheets: Sheet[];
  conditions: Condition[];
  /** The AHL. Clubs' affiliates play each other under their club's id. See affiliate.mts. */
  affiliate: {
    benches: Record<string, Bench>;
    schedule: Game[];
    stats: Record<string, SeasonLine>;
    playoffStats: Record<string, SeasonLine>;
    series: Series[];
    /** Finished AHL seasons, newest first */
    past: Season[];
  };
  waivers: { playerId: string; clubId: string; date: string; claims: string[] }[];
  /** Offers waiting for the user */
  offers: Deal[];
  /** Declined, withdrawn or expired incoming offers, for short-lived club-specific contact limits. */
  closedOffers?: Deal[];
  waives: Waive[];
  /** The user's players other clubs know are available */
  block: string[];
  /** What the user told the assistant who looks after the roster. Careers without it use the usual way. */
  assistant?: {
    /** Never sent down by the assistant */
    keep: string[];
    /** Players the assistant called up or signed for a while */
    called: string[];
    /** The user wants the calendar to stop instead */
    off?: true;
  };
  talks: Record<
    string,
    {
      rounds: number;
      until: string;
      /** What the player asks for now, as a share of his price. See negotiate.mts. */
      at?: number;
      last?: number;
      patience?: number;
      heat?: number;
      /** How often negotiations have ended without a deal since camp */
      failed?: number;
      /** The user's last offer */
      on?: string;
    }
  >;
  /** Other clubs' offers to free agents the user is negotiating with. Left out means none. */
  bids?: Bid[];
  /** What insiders told, oldest first. Left out until the first one. See rumors.mts. */
  rumors?: Rumor[];
  /** What the agents remember about the user's club, oldest first */
  agents?: AgentNote[];
  /** The user's offers by player, oldest first */
  pastOffers?: Record<string, PastOffer[]>;
  /** The user's trades, oldest first */
  pastTrades?: PastTrade[];
  /** Frozen public production at the May review. Cleared at camp. */
  prospectSpotlight?: import("./prospectWatch.mts").ProspectSpotlight;
  /** Private draft observations by club. Absent on pre-coverage careers. */
  draftVisits?: {
    year: number;
    date: string;
    clubs: Record<string, { cursor: number; players: Record<string, ScoutView> }>;
  };
  /** Optional club-private pre-draft interview reports and delegation. */
  draftInterviewBook?: import("./draftInterviews.mts").InterviewBook;
  scouting: {
    knowledge: Record<string, number>;
    assigned: Record<string, string>;
    lastRouteDate?: string;
    list: string[];
    /** One named scout may use one daily visit to give a shortlisted prospect a second opinion. */
    secondOpinionScout?: { clubId: string; scoutId: string };
    /** At most seven days of delegated visits. Ordinary scouting is not recorded here. */
    secondOpinionActivity?: { clubId: string; visits: ScoutSecondOpinion[] };
    views?: Record<string, Record<string, ScoutView>>;
    /** Regular-season results at the last pro review, never private skill grades. */
    proSamples?: Record<
      string,
      {
        club: string;
        date: string;
        season: number;
        games: number;
        shots?: [number, number];
        draws?: [number, number];
        saves?: [number, number];
        repeated?: ("shots" | "draws" | "saves")[];
      }
    >;
    drafted?: Record<string, DraftView>;
    /** The user's players only, oldest first. Kept as they were written. */
    peaks?: Record<string, PeakView[]>;
    /** Mock drafts of the present class, oldest first. Kept as they were written. */
    mocks?: Mock[];
  };
  draft: {
    order: string[];
    made: { overall: number; pickId: string; clubId: string; playerId: string }[];
  } | null;
  news: News[];
  moves: {
    date: string;
    kind: string;
    text: string;
    clubs: string[];
    participants?: { id: string; name: string }[];
    asset?: import("./transactions.mts").ReceiptAsset;
  }[];
  /** Oldest first. Only populated when a new receipt displaces an existing one. */
  earlierMoves?: League["moves"];
  recordBook?: import("./recordBook.mts").RecordLedger;
  history: Season[];
  /** Records and retired numbers, from legacy.mts. Left out until a season has ended. */
  legacy?: Legacy;
  /** Careers from before 0.3.0 have none until their next day */
  office?: Office;
  /** The prospect leagues this season, played up to date. Careers from before 0.5.0 have none until their next day. */
  /** Only new verified 2026 starts. Absent on existing saves and custom worlds. */
  realCompetitions?: true;
  unofficialLeagues?: true;
  sportsEdition?: string;
  /** The outside leagues to load, from database.mts. Without it every league in the folder is loaded. */
  collegeOpening?: true;
  /** First depth cohort generated with regional imports. Older identities retain their names. */
  regionalDepthFrom?: number;
  worldWatch?: import("./worldWatch.mts").Watch[];
  database?: import("./database.mts").Database;
  /** Simulated ELJ first-phase top eight, by the season receiving extra home games. */
  eljHome?: Record<string, string[]>;
  world?: {
    season: number;
    date: string;
    stats: Record<string, WorldLine>;
    table: Record<string, WorldRow>;
  };
  /** The world juniors of this season, from cup.mts */
  cup?: {
    season: number;
    /** Overall of the camp players who fill up short teams */
    level: number;
    /** Players from the prospect leagues, by nation */
    teams: Record<string, string[]>;
    games: CupGame[];
    stats: Record<string, WorldLine>;
  };
  /** Earlier tournaments, newest first */
  cups?: {
    season: number;
    gold: string;
    silver: string;
    bronze: string;
    best?: { playerId: string; name: string; nation: string; g: number; a: number };
  }[];
  /** A start with a goal, from scenarios.mts. `until` is the last season to reach it. */
  scenario?: { id: string; until: number; result?: { season: number; met: boolean } };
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
  slotTime?: SlotTime;
  pressureTrace?: PressureTrace;
};
