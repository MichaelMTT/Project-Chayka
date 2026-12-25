export type Stat = {
  year: number;
  league: number;
  team: number;
  game_type: number;
  goalie: boolean;
  values: Record<string, number | null>;
};

/** One club's line in a box score. Goals leave out a shootout award. */
export type BoxSide = {
  goals: [number, number, number];
  overtime: number;
  shots: number;
  shotPeriods: [number, number, number] | null;
  faceoffs: number;
  ppGoals: number;
  ppChances: number;
  shGoals: number;
  emptyNet: number;
  pim: number;
  shootout: number;
  goalie: number | null;
};

export type Box = {
  home: BoxSide;
  away: BoxSide;
  attempts: number;
  /** Player who scored the winning goal, or the shootout decider. */
  winner: number | null;
  stars: number[];
};

export type Bio = {
  birth: string | null;
  nationality: string | null;
  style: string | null;
  hand: string | null;
  height: string | null;
  weight: string | null;
  secondary: string | null;
  potential: string | null;
  overall: number | null;
  number: number | null;
  draft: string | null;
  attributes: Record<string, number>;
};

export type Props = { d: League; open: (p: Player) => void };

export type Card = {
  slot: string;
  modified: number;
  team?: string;
  record?: string;
  year?: number;
  date?: string;
  games?: number;
  points?: number;
  art?: number;
  state: string;
};

export type Player = {
  prospectYear: number | null;
  portraitId: number;
  portraitEnabled: boolean;
  bio: Bio;
  owner: number;
  playerId: number;
  injury: {
    kind: number;
    severity: number;
    start: string | null;
    back: string | null;
    days: number;
  } | null;
  offset: number;
  name: string;
  city: string;
  team: number;
  position: string;
  salary: number;
  term: number;
  statusCode: number;
  typeCode: number;
  stats: Stat[];
  file: Dossier;
};

/** Record details read by python/front_office.py. */
export type Dossier = {
  abilities: { id: number; name: string; tier: number }[] | null;
  clauses: number[];
  clauseTeams: number[];
  extension: { salary: number; term: number } | null;
  extensionClauses: number[];
  ask: { salary: number; term: number } | null;
  talksLeft: number;
  morale: Record<"overall" | "team" | "individual" | "teammates" | "management", number> | null;
  acquired: number | null;
};

export type Office = {
  picks: { row: number; year: number; round: number; original: number; owner: number; overall: number }[];
  block: {
    team: number;
    kind: "wants" | "shopping" | "offers";
    value: number;
    role: number | null;
    position: string | null;
    ages: [number, number] | null;
    rounds: [number, number] | null;
    draft: number | null;
    playerId: number | null;
    pick: [number, number, number] | null;
  }[];
  lines: { playerId: number; team: number; number: number; letter: number; slots: string[] }[];
};

export type League = {
  isTestCopy?: boolean;
  office: Office;
  version: string;
  activity:
    | {
        name: string;
        kind: string;
        source: number;
        destination: number;
        day: string;
      }[]
    | null;
  moves: { name: string; before: string; after: string; observed: string }[];
  baseline: string | null;
  observedChanges?: {
    playerId: number;
    name: string;
    oldTeam: number;
    newTeam: number;
    field: string;
    before: string;
    after: string;
  }[] | null;
  progression?: {
    compared: number;
    unmatched: number;
    deltas: { playerId: number; field: string; before: number; after: number }[];
  } | null;
  overview: {
    minimum: number | null;
    year: number | null;
    season: {
      records: {
        team: number;
        wins: number;
        losses: number;
        otl: number;
        points: number;
        gf: number;
        ga: number;
        rw: number;
        row: number;
      }[];
      games: {
        result: { home: number; away: number; finish: string; box?: Box | null } | null;
        day: string;
        teams: [number, number];
        preseason: boolean;
      }[];
      openingTeams: number[];
      regularStart: string | null;
    };
    simulationDate: string | null;
    affiliate: number | null;
    payroll: number | null;
    cap: number | null;
    floor: number | null;
    capEnabled: boolean | null;
  };
  slot: string;
  controlledTeam: number | null;
  artwork: Record<string, number>;
  teams: Record<string, string>;
  players: Player[];
  checksums: number;
  statsError: string | null;
};

declare global {
  interface Window {
    ice: {
      page: (name: "franchise" | "saves") => Promise<void>;
      lineupReview: (version: string, raw: string) => Promise<{
        name: string;
        career: string;
        issues: Record<"NHL" | "AHL", string[]>;
      }>;
      edit: (action: string, payload: unknown) => Promise<unknown>;
      updates: (key: string) => Promise<{
        current: string;
        available?: string;
        info: string;
        notes?: string;
        ready?: boolean;
        percent: number;
      }>;
      slots: (key?: string) => Promise<Card[]>;
      slot: (action: string, version: string, job?: string) => Promise<any>;
      locations: (
        key?: string,
      ) => Promise<{ saves: string; game: string; faceoff: string }>;
      gallery: (id?: string) => Promise<unknown>;
      crest: (id: number) => Promise<string | null>;
      trial: (action: string, request?: unknown) => Promise<string>;
      photos: (
        action: string,
        offset?: number,
        upload?: { playerId: number; version: string; png: string },
      ) => Promise<string | null>;
      status: () => Promise<string>;
      history(): Promise<Checkpoint[]>;
      open(refresh: boolean | string): Promise<League | undefined>;
      save(): Promise<string | undefined>;
    };
  }
}

export type Checkpoint = {
  id: string;
  score: string;
  parent: string | null;
  line: string;
  date: string;
  club: string;
  slot: string;
  created: string;
};
