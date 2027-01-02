import { knownAffiliates } from "./affiliateClubs.mts";
import { openingCaptains } from "./openingCaptains.mts";
import { ratingSummary } from "./localRatings.mts";
import { shape } from "./ratingShape.mts";
import { firstDealAt, payroll } from "./market.mts";
import { additionsDec30, openingRefreshDate } from "./openingRefresh2026.mts";
import { plain } from "./art.mts";
import { openingPoints } from "./opening2026.mts";
import { seedOpeningPicks } from "./openingPicks2026.mts";
import type { FreeAgentIdentity, Identity, LocalTeam, OpeningPlayer } from "./art.mts";
import { defaultTactics, tacticChoices, type Position } from "../engine/contract.mts";
import { noAffiliate, scheduleAffiliates } from "./affiliate.mts";
import {
  activeRosters,
  addDays,
  ageOn,
  bell,
  between,
  clamp,
  group,
  overall,
  overallAs,
  pick,
  roll,
  quality,
} from "./core.mts";
import { starting } from "./abilities.mts";
import { makeClause, usualClause } from "./clauses.mts";
import { trait } from "./form.mts";
import { autoLines } from "./lines.mts";
import { clubSeeds, conferences, divisions, person } from "./names.mts";
import { openOffice } from "./office.mts";
import { keepPeaks } from "./peaks.mts";
import { varied, variedCeiling, variations } from "./variation.mts";
import { overtimes } from "./eras.mts";
import type {
  Club,
  Config,
  Contract,
  Game,
  League,
  Pick,
  Player,
  Ratings,
  Staff,
  StaffRole,
} from "./types.mts";
import { depth, draft, growth, rated, lineup, pay, classMix } from "./scale.mts";
import { qualityOf, ratingFor } from "../../engine/curve.mts";

export const defaultConfig = (): Config => ({
  name: "Chayka League",
  clubs: 32,
  games: 84,
  nhlRules: true,
  clubIdentity: true,
  officeVersion: 3,
  draftHorizon: 4,
  cap: 104_000_000,
  floor: 76_900_000,
  minimum: 850_000,
  roster: 23,
  playoffClubs: 16,
  bestOf: 7,
  draftRounds: 7,
  injuries: true,
  tradeDeadline: true,
  startYear: 2026,
  capGrowth: 4,
  capPath: "Varied",
  seed: (Date.now() ^ (Math.random() * 2 ** 32)) >>> 0,
});
/** Preset challenges have three drafts worth of assets at creation. */
export const challengeConfig = (): Config => ({ ...defaultConfig(), draftHorizon: undefined });
/** Shared with the league setup controls so presets and steps respect the same limits. */
export const salaryLimits = (cap: number) => ({
  cap: { min: 20_000_000, max: 400_000_000 },
  floor: { min: 0, max: cap },
  minimum: { min: 100_000, max: 5_000_000 },
});
export function checkConfig(c: Config): string[] {
  const out: string[] = [];
  const whole = (v: number, a: number, b: number, name: string) => {
    if (!Number.isInteger(v) || v < a || v > b)
      out.push(`${name} must be from ${a.toLocaleString()} to ${b.toLocaleString()}.`);
  };
  if (!c.name.trim()) out.push("Give the league a name.");
  if (![8, 16, 24, 32].includes(c.clubs)) out.push("Choose 8, 16, 24 or 32 clubs.");
  whole(c.games, 10, 84, "Games per club");
  const { cap, floor, minimum } = salaryLimits(c.cap);
  whole(c.cap, cap.min, cap.max, "Salary cap");
  whole(c.floor, floor.min, floor.max, "Cap floor");
  whole(c.minimum, minimum.min, minimum.max, "Minimum salary");
  whole(c.roster, 20, 26, "Roster size");
  if (![4, 8, 16].includes(c.playoffClubs) || c.playoffClubs > c.clubs)
    out.push("Playoff places must be 4, 8 or 16, and no more than the number of clubs.");
  if (![3, 5, 7].includes(c.bestOf)) out.push("A series is best of 3, 5 or 7.");
  whole(c.draftRounds, 1, 7, "Draft rounds");
  whole(c.capGrowth ?? 0, 0, 10, "Yearly cap growth");
  if (c.capPath !== undefined && !["Steady", "Varied"].includes(c.capPath))
    out.push("Choose how the salary cap grows.");
  whole(c.startYear, 1950, 2200, "First season");
  if (c.variation !== undefined && !Object.hasOwn(variations, c.variation))
    out.push("Choose how much the players differ from their real ratings.");
  if (c.overtime !== undefined && !Object.hasOwn(overtimes, c.overtime))
    out.push("Choose what happens when a game is tied after 60 minutes.");
  return out;
}
export const seasonDates = (year: number) => ({
  open: `${year}-10-07`,
  deadline: `${year + 1}-03-06`,
  close: `${year + 1}-04-14`,
  playoffs: `${year + 1}-04-18`,
  draft: `${year + 1}-06-26`,
  market: `${year + 1}-07-01`,
  camp: `${year + 1}-09-20`,
});

/** Repeated round robin. Every club plays the full number of games and never twice in a day. */
export function makeSchedule(
  l: { rng: number },
  ids: string[],
  games: number,
  year: number,
): Game[] {
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(roll(l) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const { open } = seasonDates(year);
  const n = order.length,
    span = 188,
    out: Game[] = [];
  for (let r = 0; r < games; r++) {
    const k = r % (n - 1),
      lap = Math.floor(r / (n - 1));
    const ring = [order[0], ...order.slice(1).map((_, i, rest) => rest[(i + k) % (n - 1)])];
    const day = Math.floor((r * span) / games);
    const first = addDays(open, day);
    const second = span / games >= 2 ? addDays(open, day + 1) : first;
    for (let i = 0; i < n / 2; i++) {
      const a = ring[i],
        b = ring[n - 1 - i];
      const flip = (i === 0 ? k : i) % 2 === lap % 2;
      const [home, away] = flip ? [b, a] : [a, b];
      // Half of each round is a day later so most days have games.
      const date = (i + r) % 2 ? second : first;
      out.push({ id: `${year}-${r + 1}-${home}-${away}`, date, home, away });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function makeRatings(l: { rng: number }, position: Position, target: number): Ratings {
  const g = group(position);
  const r = {} as Ratings;
  const keys: (keyof Ratings)[] = [
    "skating",
    "shooting",
    "passing",
    "puck",
    "defence",
    "physical",
    "faceoffs",
    "goaltending",
  ];
  for (const k of keys) {
    const goalie = g === "G";
    const mean = goalie
      ? k === "goaltending"
        ? target
        : 35
      : k === "goaltending"
        ? 12
        : target + (shape[g][k] ?? 0);
    r[k] = Math.round(clamp(mean + bell(l) * (goalie && k === "goaltending" ? 0.4 : 4.5), 5, 99));
  }
  // Settle on the target overall so clubs come out as intended.
  for (let i = 0; i < 12; i++) {
    const gap = target - overallAs(r, position);
    if (!gap) break;
    for (const k of keys)
      if (g === "G" ? k === "goaltending" : k !== "goaltending" && k !== "faceoffs")
        r[k] = clamp(r[k] + gap, 5, 99);
  }
  return r;
}
/** Yearly salary a player of this quality expects. Quality, not the rating people see. */
export function worth(good: number, c: Pick2) {
  const share = pay.base + pay.top * Math.max(0, (good - pay.from) / pay.span) ** pay.power;
  return Math.max(c.minimum, Math.round((c.cap * share) / 25000) * 25000);
}
type Pick2 = { cap: number; minimum: number };

export function makePlayer(
  l: { rng: number; serial: number },
  position: Position,
  target: number,
  age: number,
  date: string,
  imported?: Ratings,
): Player {
  const who = person(() => roll(l));
  const ratings = imported ? { ...imported } : makeRatings(l, position, target);
  const current = overallAs(ratings, position);
  const now = qualityOf(current);
  const youngStar = imported && age <= 23 && current >= 85 && now < growth.most;
  // Someone who is already a star at 22 has less left to gain than an average player.
  const room =
    age >= 27
      ? 0
      : (27 - age) * (0.6 + roll(l) * 1.3) * clamp((growth.full - now) / growth.span, 0.1, 1);
  return {
    id: "p" + ++l.serial,
    name: who.name,
    number: position === "G" ? pick(l, [1, 30, 31, 33, 35, 40, 41]) : between(l, 2, 97),
    position,
    shoots:
      position === "LW" || position === "LD"
        ? roll(l) < 0.85
          ? "L"
          : "R"
        : position === "RW" || position === "RD"
          ? roll(l) < 0.75
            ? "R"
            : "L"
          : roll(l) < 0.6
            ? "L"
            : "R",
    birth: addDays(`${+date.slice(0, 4) - age}-${date.slice(5)}`, -between(l, 1, 360)),
    nation: who.nation,
    ratings,
    potential: Math.max(
      Math.round(ratingFor(clamp(now + room, now, growth.most))),
      imported ? current + Number(youngStar) : 0,
    ),
    clubId: null,
    status: "free",
    contract: null,
    injury: null,
    suspension: null,
    focus: "Balanced",
    drafted: null,
    career: [],
    growth: [],
  };
}
export function makeContract(l: { rng: number }, p: Player, age: number, c: Pick2): Contract {
  if (age <= 21)
    return {
      salary: Math.max(c.minimum, Math.round((c.cap * 0.0095) / 25000) * 25000),
      years: between(l, 1, 3),
      entry: true,
    };
  const ovr = quality(p);
  return {
    salary: Math.max(
      c.minimum,
      Math.round((worth(ovr, c) * (0.85 + roll(l) * 0.25)) / 25000) * 25000,
    ),
    years: between(l, 1, age > 33 ? 2 : ovr > 80 ? 6 : 3),
    entry: false,
  };
}
/** Score each player once. Ties keep the incoming order, including for jersey numbers. */
function byRating<T>(players: T[], rate: (p: T) => number) {
  return players
    .map((p) => ({ p, score: rate(p) }))
    .sort((a, b) => b.score - a.score)
    .map(({ p }) => p);
}
/** Gives everyone in a club a different number. */
export function fixNumbers(l: { rng: number }, players: Player[], reserved: number[] = []) {
  const used = new Set(reserved);
  for (const p of byRating(players, overall)) {
    while (used.has(p.number) || p.number < 1 || p.number > 98) p.number = between(l, 2, 98);
    used.add(p.number);
  }
}
export function makeClass(l: League, year: number) {
  const date = `${year}-09-15`;
  const count = l.clubs.length * l.config.draftRounds + 24;
  // Some years are stronger at the top, others have more good players further down.
  const strength = bell(l) * draft.strength,
    deep = clamp(1 + bell(l) * 0.2, 0.6, 1.5);
  // And some have good centres while others have good defenders. It evens out over the positions,
  // so a class that is strong somewhere is weaker elsewhere.
  const lean = { C: bell(l), W: bell(l), D: bell(l), G: bell(l) };
  const usual =
    classMix.reduce((n, p) => n + lean[group(p) as keyof typeof lean], 0) / classMix.length;
  for (let i = 0; i < count; i++) {
    const position = pick(l, classMix);
    const rank = i / count;
    const now = Math.round(clamp(draft.now - rank * draft.drop + bell(l) * 2.5, 40, 76));
    const p = makePlayer(l, position, Math.round(ratingFor(now)), 18, date);
    // A few future stars, some regulars and a long tail. Ceilings still move after the draft, on
    // average down, so the top has to start high enough to replace the stars who retire.
    p.potential = Math.round(
      ratingFor(
        clamp(
          draft.base +
            draft.top * Math.exp((-draft.fall * rank) / deep) +
            strength +
            (lean[group(position) as keyof typeof lean] - usual) * draft.lean +
            bell(l) * draft.luck,
          now + 3,
          growth.most,
        ),
      ),
    );
    p.status = "pool";
    p.prospectFace = 1;
    p.abilities = [];
    p.home = hometown(l, p);
    l.players[p.id] = p;
  }
}
export function makeStaff(
  l: { rng: number; serial: number },
  role: StaffRole,
  clubId: string | null,
): Staff {
  const rating = Math.round(clamp(66 + bell(l) * 10, 40, 95));
  return {
    id: "s" + ++l.serial,
    name: person(() => roll(l)).name,
    role,
    rating,
    salary:
      Math.round((250 + ((rating - 40) / 55) ** 2 * (role === "Head coach" ? 4200 : 900)) / 25) *
      25000,
    years: between(l, 1, 4),
    clubId,
  };
}
export function makePicks(l: { clubs: { id: string }[]; config: Config }, year: number): Pick[] {
  return Array.from({ length: l.config.draftRounds }, (_, r) =>
    l.clubs.map((c) => ({
      id: `${year}-${r + 1}-${c.id}`,
      year,
      round: r + 1,
      original: c.id,
      owner: c.id,
    })),
  ).flat();
}
export function makeClub(
  l: { rng: number },
  id: string,
  seed: (typeof clubSeeds)[number],
  division: number,
): Club {
  const tactics = { ...defaultTactics };
  for (const k of [
    "forecheck",
    "neutralZone",
    "coverage",
    "offence",
    "breakout",
    "entry",
    "powerPlay",
    "penaltyKill",
  ] as const)
    (tactics as Record<string, string>)[k] = pick(l, tacticChoices[k]);
  return {
    id,
    city: seed[0],
    nickname: seed[1],
    short: seed[2],
    field: seed[3],
    trim: seed[4],
    division: divisions[division],
    conference: conferences[division],
    lines: null,
    tactics,
    matching: [],
    instructions: {},
    plan: "Building",
    together: {},
  };
}

export function emptyLeague(config: Config, clubs: Club[], rng: number): League {
  const wrong = checkConfig(config);
  if (wrong.length) throw Error(wrong[0]);
  return {
    schema: 18,
    id: "bl-" + config.seed.toString(36) + "-" + config.startYear,
    config: { ...config },
    source: { kind: "original", label: "Original Project Chayka players" },
    engine: "",
    rng,
    user: "",
    season: config.startYear,
    date: seasonDates(config.startYear).open,
    phase: "Regular season",
    clubs,
    players: {},
    staff: [],
    schedule: [],
    stats: {},
    playoffStats: {},
    series: [],
    picks: [],
    dead: [],
    hearings: [],
    sheets: [],
    conditions: [],
    affiliate: noAffiliate(),
    waivers: [],
    offers: [],
    waives: [],
    block: [],
    talks: {},
    scouting: { knowledge: {}, assigned: {}, list: [] },
    draft: null,
    news: [],
    moves: [],
    history: [],
    serial: 0,
  };
}
/** Prefer signed players. Leave room for the draft and keep enough depth at every position. */
function openingRoster(t: LocalTeam, config: Config): LocalTeam {
  const pool = [...t.current!].sort(
    (a, b) => a.depth - b.depth || Number(!!b.salary) - Number(!!a.salary) || b.salary - a.salary,
  );
  const chosen = new Set(pool.filter((p) => p.depth === 0 || p.salary));
  for (const [group, count] of [
    ["G", 4],
    ["D", 13],
    ["F", 26],
  ] as const) {
    const at = (p: OpeningPlayer) =>
      (p.position === "G" ? "G" : p.position.endsWith("D") ? "D" : "F") === group;
    for (const p of pool.filter(at)) {
      if ([...chosen].filter(at).length >= count || chosen.size >= 48) break;
      chosen.add(p);
    }
  }
  for (const p of pool) if (chosen.size < 45) chosen.add(p);
  const players = [...chosen].map((p) => {
    if (p.ratings) return p;
    const age = config.startYear - Number(p.birth.slice(0, 4));
    const target =
      p.depth === 0
        ? 73 + Math.min(5, p.salary / 1_500_000)
        : 69 + (p.salary ? 1 : -1) - (age < 21 ? 1 : 0);
    const rng = { rng: Math.floor(trait(p.name + p.birth, 412) * 0xffffffff) };
    return {
      ...p,
      estimatedRating: true,
      ratings: makeRatings(rng, p.position, Math.round(ratingFor(target + bell(rng) * 1.4))),
    };
  });
  return { ...t, players };
}
export function createLeague(
  config: Config,
  user = clubSeeds[0][2].toLowerCase(),
  real?: LocalTeam[],
  freeAgents: FreeAgentIdentity[] = [],
): League {
  const current =
    !!real?.length &&
    config.startYear === 2026 &&
    config.clubs === 32 &&
    config.nhlRules &&
    config.clubIdentity &&
    real.every((t) => t.current?.length);
  const originals = current ? real!.map((t) => openingRoster(t, config)) : real;
  const teams = originals && varied(config, originals);
  // What a player will reach follows from his real ratings, so it is not varied twice.
  const known = new Map(
    teams?.flatMap((t, i) =>
      t.players.map((p, k) => [p, originals![i].players[k].ratings] as const),
    ),
  );
  const box = { rng: config.seed >>> 0 };
  const per = config.clubs / 4;
  const clubs = clubSeeds
    .slice(0, config.clubs)
    .map((seed, i) => makeClub(box, seed[2].toLowerCase(), seed, Math.floor(i / per)));
  if (teams) clubs.forEach((club, i) => Object.assign(club, teams[i].look));
  const l = emptyLeague(config, clubs, box.rng);
  // A missing contract overlay does not make the 32 real clubs fictional.
  if (
    real?.length === 32 &&
    config.startYear === 2026 &&
    config.nhlRules &&
    knownAffiliates(clubs)
  ) {
    l.realCompetitions = true;
    if (l.config.name === defaultConfig().name) l.config.name = "NHL";
  }
  if (!clubs.some((c) => c.id === user)) throw Error("Choose a club in this league.");
  l.user = user;
  for (const [i, club] of clubs.entries()) {
    const local = teams?.[i];
    const organization: Player[] = [];
    const tilt = bell(l) * 1.1;
    club.plan = tilt > 1 ? "Contending" : tilt < -1.2 ? "Rebuilding" : "Building";
    if (current) {
      const pct = openingPoints[club.short];
      club.plan = pct >= 0.61 ? "Contending" : pct < 0.45 ? "Rebuilding" : "Building";
    }
    const add = (
      position: Position,
      target: number,
      age: number,
      status: "club" | "minors",
      identity?: Identity,
    ) => {
      const p = makePlayer(
        l,
        position,
        Math.round(ratingFor(clamp(target, 50, depth.best))),
        age,
        l.date,
        identity && known.get(identity),
      );
      if (identity) {
        const {
          ratings,
          depth: tier,
          assignment,
          minorSalary,
          entrySeason,
          salary,
          years,
          extension,
          openingShare,
          rookieEligible,
          ...bio
        } = identity as OpeningPlayer;
        Object.assign(p, bio, { real: true }, ratings && { ratings: { ...ratings } });
        if (rookieEligible) p.openingRookie = l.season;
        if (ratings)
          p.potential = clamp(p.potential + variedCeiling(config, p, l.date), overall(p), 99);
      }
      Object.assign(p, { clubId: club.id, status, contract: makeContract(l, p, age, config) });
      if (status === "minors" && !p.contract!.entry) p.contract!.salary = config.minimum;
      if (current && identity) {
        const { salary, years, extension, openingShare, minorSalary, entrySeason } =
          identity as OpeningPlayer;
        if (salary && years) {
          // A published entry deal can exceed the older salary threshold or start at 24.
          p.contract = {
            salary,
            years,
            entry: entrySeason !== undefined || (age <= 23 && salary <= 1_050_000 && years <= 3),
          };
          if (entrySeason !== undefined) p.firstDeal = firstDealAt(p, entrySeason);
          if (minorSalary) p.contract.minorSalary = minorSalary;
          if (openingShare) {
            const payer = clubs.find((c) => c.short === openingShare.club);
            if (payer && payer !== club) {
              const { amount } = openingShare;
              // Restore gross once. hit() deducts the share and payroll bills the payer.
              p.contract.salary += amount;
              p.contract.retained = [{ clubId: payer.id, amount, years }];
            }
          }
          // Only contiguous deals fit contract.next. Never shorten a running deal to fit one.
          if (extension && extension.startSeason === config.startYear + years)
            p.contract.next = { salary: extension.capHit, years: extension.years };
        }
        p.contract!.openingHit = salary;
      }
      l.players[p.id] = p;
      organization.push(p);
      return p;
    };
    if (local) {
      // Fill the 20 required positions first, then scratches. Keep each player's actual position.
      const rated = local.players.every((p) => p.ratings);
      const remaining = rated
        ? byRating(local.players, (p) => overallAs(p.ratings!, p.position))
        : [...local.players];
      const unit = (pos: Position) => (pos === "G" ? "G" : pos.endsWith("D") ? "D" : "F");
      // Honor confirmed moves within each position group. Preserve the rating
      // order of untracked players and enough depth to dress the affiliate.
      if (current) {
        const priority = (p: OpeningPlayer) =>
          p.assignment === "club" ? 0 : p.assignment === "minors" ? 2 : 1;
        remaining.sort((a, b) => priority(a as OpeningPlayer) - priority(b as OpeningPlayer));
      }
      let active = 0;
      for (const [[slot], list] of lineup)
        for (const [target, spread] of list) {
          if (active >= config.roster || !remaining.length) break;
          // Preserve a full affiliate lineup when choosing NHL scratches.
          const spare = (p: Identity) =>
            remaining.filter((q) => unit(q.position) === unit(p.position)).length >
            { G: 2, D: 6, F: 12 }[unit(p.position)];
          let index =
            current && active >= 20
              ? remaining.findIndex(spare)
              : rated
                ? active >= 20
                  ? 0
                  : remaining.findIndex((p) => unit(p.position) === unit(slot))
                : remaining.findIndex((p) => p.position === slot);
          if (index < 0) index = remaining.findIndex((p) => group(p.position) === group(slot));
          if (index < 0 && (slot === "C" || slot.endsWith("W")))
            index = remaining.findIndex((p) => p.position === "C" || p.position.endsWith("W"));
          if (index < 0 && active < 20) throw Error("Incomplete lineup for " + club.nickname);
          const [p] = remaining.splice(Math.max(0, index), 1);
          add(
            p.position,
            Math.min(depth.best, target + tilt + bell(l) * spread),
            ageOn(p.birth, l.date),
            "club",
            p,
          );
          active++;
        }
      for (const p of remaining)
        add(
          p.position,
          depth.minors[0] + bell(l) * depth.minors[1],
          ageOn(p.birth, l.date),
          "minors",
          p,
        );
    } else
      for (const [[position], list] of lineup)
        for (const [t, spread] of list)
          add(
            position,
            Math.min(depth.best, t + tilt + bell(l) * spread),
            clamp(Math.round(27 + bell(l) * 4), 20, 38),
            "club",
          );
    if (current) {
      fixNumbers(l, organization);
      continue;
    }
    const reserves: Player[] = [];
    for (const position of [
      "C",
      "C",
      "LW",
      "LW",
      "RW",
      "RW",
      "LD",
      "LD",
      "RD",
      "RD",
      "G",
      "G",
    ] as Position[])
      reserves.push(
        add(position, depth.minors[0] + bell(l) * depth.minors[1], between(l, 19, 25), "minors"),
      );
    if (local)
      fixNumbers(
        l,
        reserves,
        local.players.map((p) => p.number),
      );
    else fixNumbers(l, organization);
  }
  const register = current && real![0].marketRows;
  const imported = new Set(freeAgents.map((p) => plain(p.name) + p.birth));
  if (register && [...register.verified, ...register.assumed].every((id) => imported.has(id)))
    l.openingMarket = register;
  const coverage = l.openingMarket
    ? l.openingMarket.assumed.length + l.openingMarket.verified.length
    : 0;
  for (let i = 0; i < config.clubs * 3 - coverage; i++) {
    const p = makePlayer(
      l,
      pick(l, ["C", "LW", "RW", "LD", "RD", "G"] as Position[]),
      Math.round(ratingFor(depth.free[0] + bell(l) * depth.free[1])),
      between(l, 23, 36),
      l.date,
    );
    l.players[p.id] = p;
  }
  if (teams)
    for (const identity of freeAgents) {
      // A previously unsigned local row can now have an NHL contract.
      if (
        current &&
        additionsDec30.some(
          ({ player }) =>
            player.birth === identity.birth && plain(player.name) === plain(identity.name),
        )
      )
        continue;
      const { ratings, rookieEligible, openingOnly, openingAffiliate, ...bio } = identity;
      if (openingOnly && !current) continue;
      const parent =
        openingAffiliate && current
          ? clubs.find(
              (c) =>
                c.short === openingAffiliate && c.city === "Minnesota" && c.nickname === "Wild",
            )
          : undefined;
      if (openingAffiliate && !parent) continue;
      const age = ageOn(bio.birth, l.date);
      // Preserve supplied ratings. Otherwise estimate from the same pool as fictional depth.
      const p = makePlayer(
        l,
        bio.position,
        Math.round(ratingFor(depth.free[0])),
        age,
        l.date,
        ratings,
      );
      Object.assign(p, bio, { real: true }, !ratings && { estimatedRating: true });
      // AHL employment alone grants no NHL rights, cap hit or recall.
      if (parent) {
        p.status = "affiliate";
        p.ahlDeal = { clubId: parent.id };
      }
      if (rookieEligible) p.openingRookie = l.season;
      l.players[p.id] = p;
    }
  if (current)
    real!.forEach((t, i) => {
      for (const { ratings, rookieEligible, through, ...bio } of t.affiliateOnly ?? []) {
        const p = makePlayer(
          l,
          bio.position,
          Math.round(ratingFor(68)),
          ageOn(bio.birth, l.date),
          l.date,
          ratings,
        );
        Object.assign(
          p,
          bio,
          {
            real: true,
            status: "affiliate",
            ahlDeal: { clubId: clubs[i].id, ...(through && { through }) },
          },
          !ratings && { estimatedRating: true },
        );
        if (rookieEligible) p.openingRookie = l.season;
        l.players[p.id] = p;
      }
    });
  finishLeague(l, !!teams, !!current);
  if (teams) {
    l.source = {
      kind: "import",
      label: current
        ? `Dec 27 base, selected moves through ${openingRefreshDate} · Cap hits, estimates and club adjustments`
        : ratingSummary(teams) + " and simulated contracts",
    };
    openOffice(l);
    teams.forEach(({ coach }, i) => {
      const head = l.staff.find((s) => s.clubId === clubs[i].id && s.role === "Head coach");
      if (head && coach) Object.assign(head, { name: coach, real: true });
    });
  }
  return l;
}
/** One generated player in eight comes from the area of a club in the league. */
const hometown = (l: League, p: Player) =>
  l.source.kind === "original" && trait(p.id, 31) < 0.125
    ? l.clubs[Math.floor(trait(p.id, 32) * l.clubs.length)].id
    : undefined;
/** Everything a league needs besides clubs and players. Shared with roster imports. */
export function finishLeague(l: League, supplied = false, current = false) {
  const { config } = l;
  for (const p of Object.values(l.players)) {
    // Starting rosters lack first-contract dates. Estimate from remaining entry years.
    if (config.nhlRules && p.contract && !p.firstDeal) {
      const age = l.season - Number(p.birth.slice(0, 4));
      const elapsed = p.contract.entry ? Math.max(0, 3 - p.contract.years) : Math.max(3, age - 20);
      p.firstDeal = { age: Math.max(18, age - elapsed), season: l.season - elapsed };
    }
    p.home ??= hometown(l, p);
    p.abilities ??= starting(p);
    // Plans and home clubs have to be known before a player can say where he will not go.
    if (l.source.kind === "original" && p.contract && !p.contract.entry && p.status === "club")
      if (quality(p) >= rated.leading && ageOn(p.birth, l.date) >= 27 && trait(p.id, 53) < 0.5)
        p.contract.clause = makeClause(l, p, usualClause(p));
  }
  const teams = activeRosters(l);
  for (const club of l.clubs) {
    for (const role of [
      "Head coach",
      "Assistant coach",
      "Goalie coach",
      "Scout",
      "Scout",
      "Scout",
      "Trainer",
    ] as StaffRole[])
      l.staff.push(makeStaff(l, role, club.id));
    const own = teams.get(club.id)!.filter((p) => p.contract);
    if (current) {
      // Keep published hits intact. Balance only the unexplained gap at creation,
      // so later roster changes still cost their full amount.
      const { used } = payroll(l, club.id);
      const difference = clamp(used, config.floor, config.cap) - used;
      if (difference) club.openingAdjustment = difference;
      club.lines = autoLines(own);
      continue;
    }
    if (supplied) {
      // Keep entry deals fixed. Share any cap or floor adjustment across veteran deals.
      const veterans = own.filter((p) => !p.contract!.entry);
      for (const p of veterans) p.contract!.salary = worth(quality(p), config);
      const { used } = payroll(l, club.id);
      const buffer = Math.min(25000 * veterans.length, (config.cap - config.floor) / 2);
      const target = clamp(used, config.floor + buffer, config.cap - buffer);
      const protectedPay = target < used ? config.minimum : 0;
      const flexible = veterans.reduce((n, p) => n + p.contract!.salary - protectedPay, 0);
      if (target !== used) {
        for (const p of veterans) {
          const share = flexible
            ? (p.contract!.salary - protectedPay) / flexible
            : 1 / veterans.length;
          p.contract!.salary = Math.max(
            config.minimum,
            Math.round((p.contract!.salary + share * (target - used)) / 25000) * 25000,
          );
        }
      }
      club.lines = autoLines(own);
      continue;
    }
    const total = own.reduce((n, p) => n + p.contract!.salary, 0);
    const goal = clamp(total, config.cap * 0.82, config.cap * 0.965);
    if (l.source.kind === "original" && goal !== total)
      for (const p of own)
        p.contract!.salary = Math.max(
          config.minimum,
          Math.round((p.contract!.salary * goal) / total / 25000) * 25000,
        );
    club.lines = autoLines(own);
  }
  for (const role of [
    "Head coach",
    "Assistant coach",
    "Goalie coach",
    "Scout",
    "Scout",
    "Trainer",
  ] as StaffRole[])
    for (let i = 0; i < 3; i++) l.staff.push(makeStaff(l, role, null));
  for (let y = 1; y <= (config.draftHorizon ?? 3); y++)
    l.picks.push(...makePicks(l, config.startYear + y));
  if (current) {
    seedOpeningPicks(l);
    openingCaptains(l);
  }
  // Broaden the applicant pool without changing any seeded schedule, draft or player ids.
  const pool = { rng: (config.seed ^ 0x6bad7123) >>> 0, serial: 0 };
  for (const role of ["Head coach", "Assistant coach", "Goalie coach", "Scout", "Trainer"] as const)
    for (let i = 0; i < 4; i++) {
      const s = makeStaff(pool, role, null);
      l.staff.push({ ...s, id: "candidate-" + s.id });
    }
  l.schedule = makeSchedule(
    l,
    l.clubs.map((c) => c.id),
    config.games,
    config.startYear,
  );
  scheduleAffiliates(l);
  makeClass(l, config.startYear);
  for (const p of Object.values(l.players))
    if (p.status !== "pool") p.growth.push({ season: l.season, overall: overall(p) });
  keepPeaks(l);
  if (!supplied) openOffice(l);
}
export { ageOn };
