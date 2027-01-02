import { finnishU20, finnishFields } from "./finnishU20.mts";
import { secondPhase } from "./czechGroups.mts";
import { czechELJ, czechFields } from "./czechELJ.mts";
import { swedenField, swedenU20 } from "./swedenU20.mts";
import { recordedLine } from "./appearances.mts";
import { affiliateView } from "./affiliate.mts";
import { alpine } from "./abroad.mts";
import { artRows } from "./art.mts";
import {
  eligibleBackground,
  registry,
  type BackgroundLeague,
  type BackgroundSource,
} from "./backgroundIndex.mts";
import { backgroundCalendar, backgroundSeason } from "./backgroundRounds.mts";
import { ageOf, ageOn, clubName } from "./core.mts";
import { loaded } from "./database.mts";
import { cupNations, cupTable } from "./cup.mts";
import { markKey, missingLeagueId, missingLeagues, verifiedLeagues } from "./realLeagues.mts";
import { standings } from "./records.mts";
import type { League, Player, Position, WorldLine } from "./types.mts";
import { eventMark, kindOf, unofficialIndex } from "./unofficial.mts";
import {
  competitions,
  inWorld,
  leagueOfTeam,
  teamOf,
  worldGames,
  worldTable,
  type WorldStanding,
} from "./world.mts";
import type { WorldLeague } from "./worldClubs.mts";

/*
 * One shape for every league outside the career's own two: the invented prospect leagues, leagues from
 * the local folder and the world juniors. The main league and its affiliates are only listed, because
 * they have pages of their own. It only reads. Nothing here is saved or decides a result.
 */

/** The optional directory a career was started with. It has no players. */
export type Sports = {
  edition: string;
  fields: BackgroundLeague[];
  games: Record<string, number>;
  images: Record<string, string>;
};
import { eligibility } from "./worldEligibility.mts";
export type WorldData = { tables?: BackgroundSource; sports?: Sports };

export const groups = [
  "Professional",
  "Minor professional",
  "Other senior",
  "Junior",
  "College",
  "Women's",
  "International",
] as const;
export type Group = (typeof groups)[number];
export type Kind = "main" | "affiliate" | "generated" | "local" | "cup" | "missing";
export type WorldTeam = {
  id: string;
  name: string;
  /** What the local folder calls it, to find its logo */
  art: string;
  /** Career club behind it */
  clubId?: string;
  city?: string;
  /** Nation of a national team */
  nation?: string;
  /** Named players listed. Null when the league never lists any. */
  players: number | null;
};
export type Entry = {
  id: string;
  name: string;
  kind: Kind;
  group: Group;
  /** Nation code, or a region from `places` */
  country: string;
  /** Null when no source says */
  level: string | null;
  teams: WorldTeam[];
  /** Key of the league's logo in the local folder */
  mark: string;
  tournament: boolean;
  /** One short phrase on how complete the player lists are */
  coverage: string;
  field?: BackgroundLeague;
  /** Players are left out because the career only wants results */
  trimmed?: true;
  generated?: WorldLeague;
};

export const places: Record<string, string> = {
  NA: "North America",
  CAN: "Canada",
  USA: "United States",
  SWE: "Sweden",
  FIN: "Finland",
  CZE: "Czechia",
  SVK: "Slovakia",
  GER: "Germany",
  SUI: "Switzerland",
  AUT: "Austria",
  RUS: "Russia",
  BLR: "Belarus",
  DEN: "Denmark",
  EST: "Estonia",
  FRA: "France",
  HUN: "Hungary",
  ITA: "Italy",
  KAZ: "Kazakhstan",
  LAT: "Latvia",
  NOR: "Norway",
  POL: "Poland",
  ROU: "Romania",
  TUR: "Turkey",
  GBR: "United Kingdom",
  ASIA: "Asia",
  EUR: "Europe",
  INT: "International",
};
export const placeName = (code: string) => places[code] ?? code;
const spelled: Record<string, string> = { "Czech-Republic": "CZE", "United-Kingdom": "GBR" };
const placeCode = (name: string) =>
  spelled[name] ??
  Object.keys(places).find((k) => places[k] === name || k === name) ??
  (name || "INT");

type About = [group: Group, country: string, level: string | null];
/** What kind of league it is. Leagues that are not here say that their level is not listed. */
const about: Record<string, About> = {
  OHL: ["Junior", "CAN", "Major junior"],
  WHL: ["Junior", "CAN", "Major junior"],
  QMJHL: ["Junior", "CAN", "Major junior"],
  USHL: ["Junior", "USA", "Tier 1 junior"],
  NCAA: ["College", "USA", "Division I"],
  [finnishU20]: ["Junior", "FIN", "U20 SM-sarja"],
  [czechELJ]: ["Junior", "CZE", "Extraliga juniorů"],
  [swedenU20]: ["Junior", "SWE", "U20 Nationell"],
  SHL: ["Professional", "SWE", "Top division"],
  HockeyAllsvenskan: ["Professional", "SWE", "Second division"],
  Liiga: ["Professional", "FIN", "Top division"],
  Mestis: ["Professional", "FIN", "Second division"],
  DEL: ["Professional", "GER", "Top division"],
  "DEL 2 (Germany)": ["Professional", "GER", "Second division"],
  "Extraliga ledniho hokeje": ["Professional", "CZE", "Top division"],
  "Extraliga (Slovakia)": ["Professional", "SVK", "Top division"],
  "National League": ["Professional", "SUI", "Top division"],
  "Swiss League (Switzerland)": ["Professional", "SUI", "Second division"],
  "ICE Hockey League": ["Professional", "AUT", "Top division, several countries"],
  "KHL (Russia)": ["Professional", "RUS", "Top division, several countries"],
  "VHL (Russia)": ["Professional", "RUS", "Second division"],
  "MHL (Russia)": ["Junior", "RUS", "Junior"],
  "Ligue Magnus (France)": ["Professional", "FRA", "Top division"],
  "Elite League (United-Kingdom)": ["Professional", "GBR", "Top division"],
  "Metal Ligaen (Denmark)": ["Professional", "DEN", "Top division"],
  ECHL: ["Minor professional", "NA", "Below the AHL"],
  "SPHL (USA)": ["Minor professional", "USA", null],
  "FPHL (USA)": ["Minor professional", "USA", null],
  PWHL: ["Women's", "NA", "Top division"],
  njl: ["Junior", "CAN", "Junior"],
  uca: ["College", "USA", "College"],
  nju: ["Junior", "EUR", "Junior"],
  cju: ["Junior", "EUR", "Junior"],
  "alpine-pro": ["Professional", "EUR", "Senior"],
};
export function describe(name: string): About {
  if (about[name]) return about[name];
  if (eventMark(name)) return ["International", "INT", kindOf(name)];
  const country = placeCode(name.match(/\(([^)]+)\)$/)?.[1] ?? "");
  if (/\bwom[ae]n/i.test(name)) return ["Women's", country, null];
  if (/\bU\d\d\b/.test(name)) return ["Junior", country, name.match(/\bU\d\d\b/)![0]];
  return ["Other senior", country, null];
}

const career = (l: League, kind: "main" | "affiliate"): Entry => {
  const v = kind === "main" ? l : affiliateView(l);
  return {
    id: kind,
    name: v.config.name,
    kind,
    group: kind === "main" ? "Professional" : "Minor professional",
    country: "NA",
    level: kind === "main" ? "Main league" : "Affiliates",
    mark: v.config.name.toUpperCase(),
    tournament: false,
    coverage: "Full career rosters",
    teams: v.clubs.map((c) => ({
      id: c.id,
      name: clubName(c),
      art: clubName(c),
      clubId: c.id,
      city: c.city,
      players: null,
    })),
  };
};
const generated = (w: WorldLeague): Entry => {
  const [group, country, level] = describe(w.id);
  return {
    id: w.id,
    name: w.name,
    kind: "generated",
    group,
    country,
    level,
    mark: w.name.toUpperCase(),
    tournament: false,
    coverage: "Career prospects only",
    teams: w.clubs.map((name) => ({ id: name, name, art: name, players: null })),
    generated: w,
  };
};
const local = (w: BackgroundLeague, cities: Map<string, string>): Entry => {
  const [group, country, level] = describe(w.name);
  const count = w.clubs.reduce((n, c) => n + c.players.length, 0);
  return {
    id: w.id,
    name: w.name,
    kind: "local",
    group,
    country,
    level,
    mark: eventMark(w.name) ?? markKey(w.name),
    tournament: !!eventMark(w.name),
    coverage: count ? "Local roster snapshot, may be incomplete" : "Team directory, no rosters",
    teams: w.clubs.map((c) => ({
      id: c.id,
      name: c.name,
      art: c.localName ?? c.name,
      city: cities.get(c.localId ?? c.id),
      players: c.players.length,
    })),
    field: w,
  };
};
const cup = (l: League): Entry => ({
  id: "cup",
  name: l.realCompetitions ? "World juniors (simulation)" : "World juniors",
  kind: "cup",
  group: "International",
  country: "INT",
  level: "Under 20",
  mark: "TXT_WORLD_JUNIORS",
  tournament: true,
  coverage: "Career prospects and camp players",
  teams: Object.entries(cupNations).map(([id, n]) => ({
    id,
    name: n.name,
    art: n.name,
    nation: id,
    players: l.cup?.teams[id]?.length ?? null,
  })),
});
export const missing = (name: string): Entry => {
  const [group, country, level] = describe(name);
  return {
    id: missingLeagueId(name),
    name,
    kind: "missing",
    group,
    country,
    level,
    mark: markKey(name),
    tournament: false,
    coverage: "Not in this career's data",
    teams: [],
  };
};

/** The leagues from the local folder, by the same choice the career was started with */
export type Chooser = Pick<League, "realCompetitions" | "unofficialLeagues" | "sportsEdition">;
function fields(l: Chooser, { tables, sports }: WorldData): BackgroundLeague[] {
  if (!tables) return [];
  if (l.realCompetitions && l.unofficialLeagues) {
    const list = unofficialIndex(tables).leagues;
    return finnishFields(
      czechFields(
        sports && sports.edition === l.sportsEdition
          ? [...list, ...sports.fields.map(swedenField)]
          : list,
      ),
    );
  }
  const { leagues } = registry(tables, l.realCompetitions);
  return l.realCompetitions ? finnishFields(czechFields(verifiedLeagues(leagues))) : leagues;
}
/** Towns by the club ids of the index. Rows that only hold a text key say nothing. */
const towns = (tables: BackgroundSource) =>
  new Map(
    artRows(tables.teams)
      .filter((r) => r.city && !r.city.startsWith("TXT_"))
      .map((r) => ["team/" + r.team_id, r.city]),
  );
// The folder does not change from day to day, so its leagues are read once for each kind of career.
const read = new WeakMap<
  BackgroundSource,
  { cities: Map<string, string>; kinds: Map<string, BackgroundLeague[]> }
>();
const kindsOf = (l: Chooser, { tables, sports }: WorldData) => {
  if (!tables) return { found: [], cities: new Map<string, string>() };
  const saved = read.get(tables) ?? {
    cities: towns(tables),
    kinds: new Map<string, BackgroundLeague[]>(),
  };
  read.set(tables, saved);
  const key = [
    l.realCompetitions,
    l.unofficialLeagues,
    sports?.edition === l.sportsEdition && l.sportsEdition,
  ].join();
  const found = saved.kinds.get(key) ?? fields(l, { tables, sports });
  saved.kinds.set(key, found);
  return { found, cities: saved.cities };
};
/** The outside leagues the folder has for this kind of career, before anything is left out */
export function available(l: Chooser, data: WorldData = {}): Entry[] {
  const { found, cities } = kindsOf(l, data);
  return found.map((w) => local(w, cities));
}
/** Every league the career can show. Its seasons are worked out later, when one is opened. */
export function catalogue(l: League, data: WorldData = {}): Entry[] {
  const { found } = kindsOf(l, data);
  return [
    career(l, "main"),
    career(l, "affiliate"),
    ...competitions(l).map(generated),
    ...loaded(available(l, data), l),
    cup(l),
    // A league that was switched off is not missing.
    ...(l.realCompetitions ? missingLeagues(found).map(missing) : []),
  ];
}
export const findLeague = (list: Entry[], key: string | undefined) =>
  key ? (list.find((e) => e.id === key) ?? list.find((e) => e.name === key)) : undefined;
/** A team by its id or name, in the league that is open before any other */
export function findTeam(list: Entry[], key: string | undefined, league?: string) {
  if (!key) return;
  const first = findLeague(list, league);
  for (const entry of first ? [first, ...list] : list) {
    const team = entry.teams.find((t) => t.id === key || t.name === key);
    if (team) return { entry, team };
  }
}

export type Place = {
  threePoints?: true;
  id: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  pts: number;
  gf: number;
  ga: number;
};
export type Fixture = {
  id: string;
  date: string;
  home: string;
  away: string;
  /** Home first. Left out before the game, and where the career does not keep scores. */
  score?: [number, number];
  finish?: string;
  stage?: string;
};
export type Listed = {
  id: string;
  name: string;
  position: Position;
  age: number | null;
  birth: string;
  team: string;
  line?: WorldLine;
  /** Someone the career knows, with a page of his own */
  p?: Player;
};
export type SeasonView = {
  season: number;
  table: Place[];
  groups?: Place[][];
  /** Games each team plays */
  games: number | null;
  played: number;
  total: number;
  fixtures: Fixture[];
  /** Past games of this league have no saved scores */
  scoreless: boolean;
  /** Null when only the table of this season was kept */
  people: Listed[] | null;
  /** Local listings left out because the career has the same person */
  excluded: number;
  ageHolds?: number;
  rules: string;
};
const twoPoints = "2 points for a win, 1 for an overtime loss";

/**
 * The games behind a background table. The rules only return totals, so each round's scores are the
 * difference between two days. The pairs follow the same rotation, and every score is checked against
 * both clubs. When anything does not fit, there are no games to show instead of wrong ones.
 */
export function backgroundFixtures(
  l: Pick<League, "season" | "date" | "config" | "eljHome">,
  league: BackgroundLeague,
): Fixture[] | null {
  const bare = { ...league, clubs: league.clubs.map((c) => ({ ...c, players: [] })) };
  const { games, dates, draw } = backgroundCalendar(l.season, bare, l.eljHome);
  const ids = bare.clubs.map((c) => c.id).sort();
  if (!games || ids.length < 2) return [];
  const ring: (string | undefined)[] = [...ids];
  if (ring.length % 2) ring.push(undefined);
  const out: Fixture[] = [];
  let before = new Map<string, WorldStanding>(),
    last = "";
  for (const [round, date] of dates.entries()) {
    if (date === last) return null;
    last = date;
    const done = date <= l.date;
    const now = done
      ? new Map(backgroundSeason({ ...l, date }, bare).table.map((r) => [r.team, r]))
      : before;
    const gain = (id: string, k: "gp" | "gf" | "ga" | "otl") =>
      now.get(id)![k] - (before.get(id)?.[k] ?? 0);
    const pairs = draw?.pairs(round);
    for (let i = 0; i < (pairs?.length ?? ring.length / 2); i++) {
      const a = pairs ? ids[pairs[i][0]] : ring[i],
        b = pairs ? ids[pairs[i][1]] : ring[ring.length - 1 - i];
      if (!a || !b) continue;
      const [home, away] = pairs || round % 2 === 0 ? [a, b] : [b, a];
      const game: Fixture = { id: [league.id, round, i].join("/"), date, home, away };
      if (done) {
        const score: [number, number] = [gain(home, "gf"), gain(home, "ga")];
        if (
          gain(home, "gp") !== 1 ||
          gain(away, "gp") !== 1 ||
          score[0] !== gain(away, "ga") ||
          score[1] !== gain(away, "gf")
        )
          return null;
        game.score = score;
        game.finish = gain(home, "otl") || gain(away, "otl") ? "OT" : "REG";
      }
      out.push(game);
    }
    before = now;
    ring.splice(1, 0, ring.pop());
  }
  return out;
}

/** Seasons there is something to show from, newest first */
export const seasonsOf = (l: League, e: Entry): number[] =>
  e.field
    ? Array.from({ length: l.season - l.config.startYear + 1 }, (_, i) => l.season - i)
    : [l.season];

const place = ({ team, ...r }: WorldStanding): Place => ({ id: team, ...r });
function generatedView(l: League, w: WorldLeague): SeasonView {
  const table = worldTable(l, w).map(place);
  const fixtures = worldGames(l, w).map(({ id, date, home, away }) => ({ id, date, home, away }));
  return {
    season: l.season,
    table,
    games: w.games,
    played: table.reduce((n, r) => n + r.gp, 0) / 2,
    total: fixtures.length,
    fixtures,
    scoreless: true,
    excluded: 0,
    rules: twoPoints,
    people: Object.values(l.players)
      .filter((p) => inWorld(l, p) && leagueOfTeam(teamOf(p)) === w)
      .map((p) => ({
        id: p.id,
        name: p.name,
        position: p.position,
        age: ageOf(l, p),
        birth: p.birth,
        team: teamOf(p),
        line: l.world?.stats[p.id],
        p,
      })),
  };
}
function localView(l: League, field: BackgroundLeague, season: number): SeasonView {
  const now = season === l.season;
  const at = {
    season,
    config: l.config,
    eljHome: l.eljHome,
    date: now ? l.date : season + 1 + "-06-30",
  };
  const { clubs, excluded } = eligibleBackground(l, field);
  const first = backgroundSeason(at, { ...field, clubs });
  const { table, stats } = first;
  const czech = field.name === czechELJ;
  const later = czech
    ? secondPhase({ ...at, players: l.players }, { ...field, clubs }, first)
    : undefined;
  const rank = (r: WorldStanding): Place =>
    czech || field.name === finnishU20 ? { ...place(r), threePoints: true } : place(r);
  if (later)
    for (const [id, line] of later.stats) {
      const prior = stats.get(id);
      if (!prior) continue;
      for (const k of ["gp", "g", "a", "sa", "ga", "w"] as const)
        if (line[k] != null) prior[k] = (prior[k] ?? 0) + line[k]!;
    }
  const games = first.games + (czech && first.games === 45 ? 6 : 0);
  const total = (games * clubs.length) / 2,
    played = table.reduce((n, r) => n + r.gp, 0) / 2 + (later?.played ?? 0);
  return {
    season,
    table: table.map(rank),
    groups: later?.tables.map((rows) => rows.map(rank)),
    games,
    played,
    total,
    get fixtures() {
      const value = backgroundFixtures(at, field) ?? [];
      if (later)
        for (const game of backgroundFixtures(at, later.field) ?? []) {
          const i = later.tables.findIndex((t) => t.some((r) => r.team === game.home));
          value.push({
            ...game,
            id: "group/" + game.id,
            stage: ["Group A", "Group B", "Group C", "Bottom four"][i],
          });
        }
      Object.defineProperty(this, "fixtures", { value });
      return value;
    },
    scoreless: false,
    excluded,
    ageHolds: field.clubs.reduce(
      (n, c) => n + c.players.filter((p) => eligibility(field.name, p.birth, season).hold).length,
      0,
    ),
    rules:
      field.name === finnishU20
        ? "44 games per club. Home and away against all 17 opponents, plus two extra games against each of five regional rivals. Dates, groups and tiebreaks are simulated. Wins earn 3 in regulation or 2 after a tie. A loss after a tie earns 1. Standard junior depth only. No playoffs or senior moves"
        : field.name === czechELJ
          ? "45 games, then six in groups. A, B and C reset. The bottom four carry all points. Wins earn 3 in regulation or 2 in overtime. An overtime loss earns 1. Simulated dates and tiebreaks. Skaters need 23 first-phase games here. Special approvals are outside this model. First-phase top eight earn an extra home game next season. No playoffs or movement between divisions"
          : field.name === swedenU20
            ? "Simulated regular season, September 3 to February 27. Norra and Södra each have 12 clubs and 44 games per club. " +
              twoPoints +
              ". No postseason is modeled"
            : twoPoints,
    // The folder only knows today's rosters, so nobody is put on a team of an earlier season.
    people: now
      ? clubs.flatMap((c) =>
          c.players.map((r) => {
            const age = ageOn(r.birth, l.date);
            const candidate =
              l.realCompetitions && r.link?.career === l.id && r.link.season === String(season)
                ? l.players[r.link.player]
                : undefined;
            const p =
              candidate &&
              candidate.birth === r.birth &&
              candidate.name === r.name &&
              candidate.position === r.position
                ? candidate
                : undefined;
            return {
              id: r.id,
              name: r.name,
              position: r.position,
              birth: r.birth,
              age: age >= 0 ? age : null,
              team: c.id,
              line: p ? recordedLine(p, season, field.name, c.name, c.id) : stats.get(r.id),
              ...(p ? { p } : {}),
            };
          }),
        )
      : null,
  };
}
function cupView(l: League): SeasonView {
  const games = l.cup?.games ?? [];
  return {
    season: l.cup?.season ?? l.season,
    table: l.cup ? cupTable(l).map(({ nation, ...r }) => ({ id: nation, ...r })) : [],
    games: null,
    played: games.filter((g) => g.score).length,
    total: games.length,
    fixtures: games.map((g) => ({ ...g })),
    scoreless: false,
    excluded: 0,
    rules: twoPoints + ". The table counts the group stage",
    people: Object.entries(l.cup?.teams ?? {}).flatMap(([team, ids]) =>
      ids.flatMap((id) => {
        const p = l.players[id];
        return p
          ? [
              {
                id,
                name: p.name,
                position: p.position,
                age: ageOf(l, p),
                birth: p.birth,
                team,
                line: l.cup?.stats[id],
                p,
              },
            ]
          : [];
      }),
    ),
  };
}
const nothing = (l: League): SeasonView => ({
  season: l.season,
  table: [],
  games: null,
  played: 0,
  total: 0,
  fixtures: [],
  scoreless: false,
  people: null,
  excluded: 0,
  rules: "",
});
const views = new WeakMap<Entry, Map<number, SeasonView>>();
/** One league's season. Only what is opened is worked out, and only once a day. */
export function seasonView(l: League, e: Entry, season = l.season): SeasonView {
  // Entries are made again whenever the career changes, so an old view cannot be returned.
  const kept = views.get(e) ?? new Map<number, SeasonView>();
  views.set(e, kept);
  let view = kept.get(season);
  if (!view) {
    view = e.generated
      ? generatedView(l, e.generated)
      : e.field
        ? localView(l, e.field, season)
        : e.kind === "cup"
          ? cupView(l)
          : nothing(l);
    kept.set(season, view);
  }
  return view;
}
/** The team on top, for the directory. It leaves out the players, who do not change a result. */
export function leaderOf(l: League, e: Entry): WorldTeam | undefined {
  if (e.kind === "main" || e.kind === "affiliate") {
    const top = standings(e.kind === "main" ? l : affiliateView(l))[0];
    return top?.gp ? e.teams.find((t) => t.id === top.clubId) : undefined;
  }
  const top = e.field
    ? backgroundSeason(l, {
        ...e.field,
        clubs: e.field.clubs.map((c) => ({ ...c, players: [] })),
      }).table.map(place)[0]
    : seasonView(l, e).table[0];
  return top?.gp ? e.teams.find((t) => t.id === top.id) : undefined;
}
export const share = (r: Place) => (r.gp ? r.pts / ((r.threePoints ? 3 : 2) * r.gp) : null);
/** W, L or OT from a team's finished games, oldest first */
export function formOf(fixtures: Fixture[], team: string) {
  return fixtures
    .filter((g) => g.score && [g.home, g.away].includes(team))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((g) => {
      const [us, them] = g.home === team ? g.score! : [g.score![1], g.score![0]];
      return us > them ? "W" : g.finish === "REG" ? "L" : "OT";
    });
}

/** Where a player plays now, for a career that knows it. Drafted players keep it apart from the rights. */
export function currentTeam(l: League, p: Player): { team: string; league: WorldLeague } | null {
  if (l.realCompetitions || !inWorld(l, p)) return null;
  const team = teamOf(p);
  return { team, league: p.abroad ? alpine : leagueOfTeam(team)! };
}
