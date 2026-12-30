import { abilityList, type Ability } from "../engine/contract.mts";
import type { Position } from "../engine/contract.mts";
import { abilities } from "./abilities.mts";
import { activeClause } from "./clauses.mts";
import { ageOf, ageOn, clamp, group, overallAs } from "./core.mts";
import {
  emptyLeague,
  finishLeague,
  fixNumbers,
  makeClub,
  makeContract,
  makePlayer,
  makeRatings,
  seasonDates,
} from "./create.mts";
import type { ClauseKind, Config, League, Player, Ratings } from "./types.mts";
import { sizeOf } from "./size.mts";
import { ratingFor } from "../../engine/curve.mts";

/** Custom roster databases. */
export type RosterFile = {
  format: "blue-line-roster";
  /** 1 until 0.1, 2 since ratings are spread as in NHL 27 */
  version: 1 | 2;
  name: string;
  clubs: {
    id: string;
    city: string;
    nickname: string;
    short: string;
    field?: string;
    trim?: string;
    /** Eight clubs of a 32-club league in a row share one. */
    division?: string;
  }[];
  players: {
    name: string;
    club?: string;
    position: Position;
    number?: number;
    shoots?: "L" | "R";
    height?: number;
    weight?: number;
    birth?: string;
    nation?: string;
    overall?: number;
    potential?: number;
    ratings?: Partial<Ratings>;
    salary?: number;
    minorSalary?: number;
    oneWay?: true;
    years?: number;
    minors?: boolean;
    /** Clause this season. Roster files carry the list size, not the club identities. */
    clause?: { kind: ClauseKind; size?: number; noMove?: boolean };
    /** Club id of the area the player comes from */
    home?: string;
    abilities?: Ability[];
    /** Drafted and not signed yet */
    rights?: { year: number; round: number; overall: number };
  }[];
};
export type Checked = { file: RosterFile; errors: string[]; notes: string[] };
const positions = ["C", "LW", "RW", "LD", "RD", "G"];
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
export const csvColumns = [
  "name",
  "club",
  "position",
  "number",
  "shoots",
  "birth",
  "nation",
  "overall",
  "potential",
  ...keys,
  "salary",
  "years",
  "minors",
  "height",
  "weight",
  "minorSalary",
  "oneWay",
];

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "",
    quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') cell += s[++i];
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) quoted = true;
    else if (c === "," || c === "\n") {
      rows.at(-1)!.push(cell.trim());
      cell = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  rows.at(-1)!.push(cell.trim());
  return rows.filter((r) => r.some(Boolean));
}
function csvHeight(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const feet = /^(\d+)\s*(?:['′]\s*(\d{1,2})["″]?|-\s*(\d{1,2}))$/.exec(value);
  if (!feet) return Number(value);
  const inches = Number(feet[2] ?? feet[3]);
  return inches < 12 ? Number(feet[1]) * 12 + inches : NaN;
}
function fromCsv(text: string, name: string): unknown {
  const [head, ...rows] = parseCsv(text);
  const cols = (head ?? []).map((h) => h.toLowerCase().replace(/[\s_]/g, ""));
  for (const need of ["name", "club", "position"])
    if (!cols.includes(need)) throw Error(`The CSV needs a ${need} column.`);
  const clubs = new Map<string, unknown>();
  const players = rows.map((row) => {
    const at = (k: string) => row[cols.indexOf(k)] || undefined;
    const n = (k: string) =>
      at(k) === undefined ? undefined : Number(at(k)!.replace(/[$,]/g, ""));
    const club = at("club");
    if (club && !clubs.has(club)) {
      const words = club.split(/\s+/);
      const nickname = words.length > 1 ? words.pop()! : club;
      const short = club
        .replace(/[^\p{L}]/gu, "")
        .slice(0, 3)
        .toUpperCase();
      const used = [...clubs.values()].map((c) => (c as { short: string }).short);
      clubs.set(club, {
        id: club,
        city: words.join(" "),
        nickname,
        short: used.includes(short) ? short.slice(0, 2) + (clubs.size % 10) : short,
      });
    }
    return {
      name: at("name"),
      club,
      position: at("position")?.toUpperCase(),
      number: n("number"),
      shoots: at("shoots")?.toUpperCase(),
      height: csvHeight(at("height")),
      weight: n("weight"),
      birth: at("birth"),
      nation: at("nation"),
      overall: n("overall"),
      potential: n("potential"),
      ratings: Object.fromEntries(keys.filter((k) => at(k) !== undefined).map((k) => [k, n(k)])),
      salary: n("salary"),
      minorSalary: n("minorsalary"),
      oneWay: at("oneway") === undefined ? undefined : /^(1|yes|true|y)$/i.test(at("oneway")!),
      years: n("years"),
      minors: /^(1|yes|true|y)$/i.test(at("minors") ?? ""),
    };
  });
  return { format: "blue-line-roster", version: 2, name, clubs: [...clubs.values()], players };
}
const text = (v: unknown, max: number) =>
  typeof v === "string"
    ? v
        .replace(/[\u0000-\u001f]/g, "")
        .trim()
        .slice(0, max)
    : "";

// Only fresh roster imports pass through here. An omitted list lets finishLeague supply
// abilities, while an explicit list (even an empty one) replaces the generated set.
function importedAbilities(
  raw: Ability[] | undefined,
  position: Position,
  row: string,
  notes: string[],
): Ability[] | undefined {
  if (raw === undefined || !positions.includes(position)) return undefined;
  if (!Array.isArray(raw)) {
    notes.push(`${row}: expected an ability list. No abilities imported.`);
    return [];
  }
  const best = new Map<Ability["key"], Ability["tier"]>();
  let invalid = 0,
    ineligible = 0,
    duplicates = 0;
  for (const a of raw) {
    if (!abilityList.includes(a?.key) || ![1, 2, 3].includes(a.tier)) {
      invalid++;
      continue;
    }
    if (!abilities[a.key].who.includes(group(position))) {
      ineligible++;
      continue;
    }
    const tier = best.get(a.key);
    if (tier !== undefined) {
      duplicates++;
      if (tier >= a.tier) continue;
    }
    // Replacing a tier preserves the first valid occurrence's place in the file.
    best.set(a.key, a.tier);
  }
  const changes = [
    invalid && `Skipped ${invalid} invalid ability or tier entries`,
    ineligible && `Skipped ${ineligible} unavailable for ${position}`,
    duplicates && `Combined ${duplicates} duplicate entries using the highest valid tier`,
  ].filter(Boolean);
  if (changes.length) notes.push(`${row}: Ability adjustments. ${changes.join(". ")}.`);
  return [...best].map(([key, tier]) => ({ key, tier }));
}

export function readRosterFile(raw: string, filename: string): Checked {
  if (raw.length > 12_000_000) throw Error("The file is larger than 12 MB.");
  const label = filename.replace(/\.[^.]+$/, "");
  const data = (/\.csv$/i.test(filename) ? fromCsv(raw, label) : JSON.parse(raw)) as RosterFile;
  if (data?.format !== "blue-line-roster" || ![1, 2].includes(data.version))
    throw Error("This is not a Project Chayka roster file.");
  if (!Array.isArray(data.clubs) || !Array.isArray(data.players))
    throw Error("The file has no clubs or players list.");
  const errors: string[] = [],
    notes: string[] = [];
  const bad = (m: string) => errors.length < 25 && errors.push(m);
  if (![8, 16, 24, 32].includes(data.clubs.length))
    bad(`The file has ${data.clubs.length} clubs. A league needs 8, 16, 24 or 32.`);
  const ids = new Set<string>(),
    shorts = new Set<string>();
  const clubs = data.clubs.map((c, i) => {
    const club = {
      id: text(c?.id, 60),
      city: text(c?.city, 40),
      nickname: text(c?.nickname, 40),
      short: text(c?.short, 4).toUpperCase(),
      field: c?.field,
      trim: c?.trim,
      division: text(c?.division, 30) || undefined,
    };
    if (!club.id || !club.nickname || !club.short)
      bad(`Club ${i + 1} needs an id, nickname and short name.`);
    if (ids.has(club.id) || shorts.has(club.short))
      bad(`${club.nickname || "Club " + (i + 1)} repeats an id or short name.`);
    for (const k of ["field", "trim"] as const)
      if (club[k] !== undefined && !/^#[0-9a-f]{6}$/i.test(String(club[k]))) {
        bad(`${club.nickname} has an invalid colour. Use #rrggbb.`);
        club[k] = undefined;
      }
    ids.add(club.id);
    shorts.add(club.short);
    return club;
  });
  let estimated = 0,
    noBirth = 0,
    noDeal = 0;
  const players = data.players.map((p, i) => {
    const name = text(p?.name, 60);
    const at = name || `Player ${i + 1}`;
    if (!name) bad(`Row ${i + 1} has no name.`);
    if (!positions.includes(p?.position)) bad(`${at}: position must be ${positions.join(", ")}.`);
    if (p?.club && !ids.has(p.club)) bad(`${at}: unknown club ${text(p.club, 40)}.`);
    const range = (v: unknown, a: number, b: number, k: string) => {
      if (v === undefined || v === null || v === "") return undefined;
      if (typeof v !== "number" || !Number.isFinite(v) || v < a || v > b)
        return void bad(`${at}: ${k} must be from ${a} to ${b}.`);
      return Math.round(v);
    };
    const ratings: Partial<Ratings> = {};
    for (const k of keys) {
      const v = range(p?.ratings?.[k], 0, 99, k);
      if (v !== undefined) ratings[k] = v;
    }
    let overall = range(p?.overall, 30, 99, "overall"),
      potential = range(p?.potential, 30, 99, "potential");
    const needed =
      p?.position === "G"
        ? ["goaltending"]
        : keys.filter((k) => k !== "goaltending" && (k !== "faceoffs" || p?.position === "C"));
    const full = needed.every((k) => ratings[k as keyof Ratings] !== undefined);
    if (!full && overall === undefined) bad(`${at}: give an overall or every rating.`);
    if (!full) estimated++;
    // Files from 0.1 hold the narrower ratings of that version.
    if (data.version === 1 && positions.includes(p?.position)) {
      const was = full ? overallAs({ ...zero, ...ratings }, p.position) : overall;
      if (was !== undefined) {
        const by = Math.round(ratingFor(was)) - was;
        for (const k of needed as (keyof Ratings)[])
          if (ratings[k] !== undefined) ratings[k] = clamp(ratings[k]! + by, 0, 99);
      }
      if (overall !== undefined) overall = Math.round(ratingFor(overall));
      if (potential !== undefined) potential = Math.round(ratingFor(potential));
    }
    let birth = text(p?.birth, 10) || undefined;
    if (birth && (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || Number.isNaN(Date.parse(birth)))) {
      bad(`${at}: birth must be YYYY-MM-DD.`);
      birth = undefined;
    }
    if (!birth) noBirth++;
    const salary = range(p?.salary, 0, 100_000_000, "salary"),
      years = range(p?.years, 1, 15, "years");
    const minorSalary = p?.minorSalary,
      oneWay = p?.oneWay;
    if (
      (oneWay !== undefined || minorSalary !== undefined) &&
      (!p.club ||
        p.rights ||
        !salary ||
        !years ||
        (oneWay !== undefined && oneWay !== true) ||
        (minorSalary !== undefined &&
          (oneWay ||
            !Number.isSafeInteger(minorSalary) ||
            minorSalary < 35000 ||
            minorSalary >= salary)))
    )
      bad(at + ": give an assigned contract and either oneWay or a positive lower minorSalary.");
    const supported = p?.clause && ["NMC", "NTC", "M-NTC"].includes(p.clause.kind);
    if (p?.clause && !supported) notes.push(`Row ${i + 1}, ${at}: unsupported clause omitted.`);
    if (p?.club && !p.rights && years && years > 8)
      notes.push(`Row ${i + 1}, ${at}: the contract will be limited to eight years.`);
    if (p?.club && !p.rights && (salary === undefined || years === undefined)) noDeal++;
    return {
      name,
      club: p?.club || undefined,
      position: p?.position,
      number: range(p?.number, 1, 99, "number"),
      shoots: p?.shoots === "R" ? ("R" as const) : p?.shoots === "L" ? ("L" as const) : undefined,
      height: range(p?.height, 60, 84, "height"),
      weight: range(p?.weight, 120, 330, "weight"),
      birth,
      nation: text(p?.nation, 3).toUpperCase() || undefined,
      overall,
      potential,
      ratings,
      salary,
      minorSalary,
      oneWay,
      years,
      minors: !!p?.minors,
      clause:
        supported && p.clause
          ? {
              kind: p.clause.kind,
              ...(p.clause.kind === "M-NTC" && {
                size: range(p.clause.size, 0, 31, "clause list size"),
                ...(p.clause.noMove && { noMove: true }),
              }),
            }
          : undefined,
      home: typeof p?.home === "string" ? p.home : undefined,
      abilities: importedAbilities(p?.abilities, p?.position, `Row ${i + 1}, ${at}`, notes),
      ...(p?.club && p.rights
        ? {
            rights: {
              year: range(p.rights.year, 1950, 2200, "draft year") ?? 2026,
              round: range(p.rights.round, 1, 20, "draft round") ?? 7,
              overall: range(p.rights.overall, 1, 700, "draft pick") ?? 224,
            },
          }
        : {}),
    };
  });
  for (const c of clubs) {
    const own = players.filter((p) => p.club === c.id && !p.minors && !p.rights);
    const count = (g: string) =>
      own.filter((p) => positions.includes(p.position) && group(p.position) === g).length;
    if (count("G") < 2 || count("D") < 6 || count("C") + count("W") < 12)
      notes.push(
        `${c.short} cannot dress a full team. Project Chayka adds original players to fill the gaps.`,
      );
  }
  if (estimated)
    notes.push(`${estimated} players have only an overall. Their detailed ratings are estimated.`);
  if (noBirth) notes.push(`${noBirth} players have no birth date. Ages are estimated.`);
  const unlisted = players.filter((p) => p.clause?.kind === "M-NTC").length;
  if (unlisted)
    notes.push(
      `${unlisted} players have a modified no-trade clause without a list of clubs. They have to be asked before a trade.`,
    );
  if (noDeal) notes.push(`${noDeal} players have no contract. Terms are estimated.`);
  return {
    file: {
      format: "blue-line-roster",
      version: 2,
      name: text(data.name, 60) || label,
      clubs,
      players,
    },
    errors,
    notes,
  };
}

const fallback = [
  "#1f4f82",
  "#7a1f2b",
  "#1f5b43",
  "#5a3b86",
  "#8a4a12",
  "#2f4858",
  "#6a2350",
  "#3d5a1f",
];
export function leagueFromFile(config: Config, checked: Checked, userShort: string): League {
  const { file } = checked;
  if (checked.errors.length) throw Error(checked.errors[0]);
  const c = { ...config, clubs: file.clubs.length as Config["clubs"] };
  const box = { rng: c.seed >>> 0 };
  const per = c.clubs / 4;
  const map = new Map<string, string>();
  const clubs = file.clubs.map((x, i) => {
    const id = x.short.toLowerCase();
    map.set(x.id, id);
    const club = makeClub(
      box,
      id,
      [x.city, x.nickname, x.short, x.field ?? fallback[i % fallback.length], x.trim ?? "#d6d6da"],
      Math.floor(i / per),
    );
    if (x.division) club.division = x.division;
    return club;
  });
  const l = emptyLeague(c, clubs, box.rng);
  l.source = { kind: "import", label: file.name };
  l.user = userShort.toLowerCase();
  if (!clubs.some((x) => x.id === l.user)) throw Error("Choose a club in this league.");
  const { open } = seasonDates(c.startYear);
  for (const x of file.players) {
    const full = x.ratings ?? {};
    const goal = x.overall ?? overallAs({ ...zero, ...full }, x.position);
    const age = x.birth ? ageOn(x.birth, open) : 26;
    const p: Player = makePlayer(l, x.position, clamp(goal, 30, 99), clamp(age, 17, 48), open);
    p.name = x.name;
    p.number = x.number ?? p.number;
    p.shoots = x.shoots ?? p.shoots;
    if (x.height !== undefined) p.height = x.height;
    if (x.weight !== undefined) p.weight = x.weight;
    if (x.birth) p.birth = x.birth;
    else p.estimatedBirth = true;
    p.nation = x.nation || "";
    p.ratings = {
      ...(x.overall === undefined ? p.ratings : makeRatings(l, x.position, x.overall)),
      ...full,
    } as Ratings;
    p.potential = Math.max(x.potential ?? p.potential, overallAs(p.ratings, p.position));
    p.home = x.home ? map.get(x.home) : undefined;
    if (x.abilities) p.abilities = x.abilities;
    const club = x.club && map.get(x.club);
    if (club && x.rights) {
      Object.assign(p, { clubId: club, status: "rights", drafted: { ...x.rights, clubId: club } });
    } else if (club) {
      p.clubId = club;
      p.status = x.minors ? "minors" : "club";
      const made = makeContract(l, p, ageOf(l, p), c);
      p.contract = {
        ...made,
        ...(x.minorSalary !== undefined && { minorSalary: x.minorSalary }),
        ...(x.oneWay && { oneWay: true as const }),
        salary: Math.max(c.minimum, x.salary ?? made.salary),
        years: Math.min(8, x.years ?? made.years),
        ...(x.clause && { clause: { ...x.clause } }),
      };
    }
    p.real = true;
    l.players[p.id] = p;
  }
  for (const club of clubs) {
    const own = () =>
      Object.values(l.players).filter((p) => p.clubId === club.id && p.status === "club");
    for (const [kind, need, list] of [
      ["G", 2, ["G"]],
      ["D", 6, ["LD", "RD"]],
      ["C", 4, ["C"]],
      ["W", 8, ["LW", "RW"]],
    ] as [string, number, Position[]][])
      for (let i = own().filter((p) => group(p.position) === kind).length; i < need; i++) {
        const p = makePlayer(l, list[i % list.length], 70, 25, open);
        Object.assign(p, {
          clubId: club.id,
          status: "club",
          contract: { salary: c.minimum, years: 1, entry: false },
        });
        l.players[p.id] = p;
      }
    // Everyone past the roster limit starts with the affiliate.
    const extra = own().sort(
      (a, b) => overallAs(a.ratings, a.position) - overallAs(b.ratings, b.position),
    );
    const short = { G: 2, D: 6, C: 4, W: 8 } as Record<string, number>;
    for (const p of extra) {
      if (own().length <= c.roster) break;
      if (
        own().filter((q) => group(q.position) === group(p.position)).length >
        short[group(p.position)]
      )
        p.status = "minors";
    }
    fixNumbers(l, own());
  }
  finishLeague(l);
  // A growth record would mean the player has been a professional already.
  for (const p of Object.values(l.players)) if (p.status === "rights") p.growth = [];
  return l;
}
const zero: Ratings = {
  skating: 0,
  shooting: 0,
  passing: 0,
  puck: 0,
  defence: 0,
  physical: 0,
  faceoffs: 0,
  goaltending: 0,
};

export function rosterFileFrom(l: League): RosterFile {
  return {
    format: "blue-line-roster",
    version: 2,
    name: l.config.name,
    clubs: l.clubs.map(({ id, city, nickname, short, field, trim }) => ({
      id,
      city,
      nickname,
      short,
      field,
      trim,
    })),
    players: Object.values(l.players)
      .filter((p) => ["club", "minors", "free"].includes(p.status))
      .map((p) => {
        const { height, weight, estimated } = sizeOf(l, p);
        const clause = activeClause(l, p);
        return {
          name: p.name,
          club: p.clubId ?? undefined,
          position: p.position,
          number: p.number,
          shoots: p.shoots,
          height: estimated ? p.height : height,
          weight: estimated ? p.weight : weight,
          birth: p.estimatedBirth ? undefined : p.birth,
          nation: p.nation,
          // A new career generates its own potential. Only a full save carries the hidden value.
          ratings: p.ratings,
          salary: p.contract?.salary,
          ...(p.contract?.minorSalary && { minorSalary: p.contract.minorSalary }),
          ...(p.contract?.oneWay && { oneWay: true as const }),
          years: p.contract?.years,
          clause: clause
            ? {
                kind: clause.kind,
                ...(clause.kind === "M-NTC" && {
                  size: clause.clubs?.length ?? clause.size,
                  ...(clause.noMove && { noMove: true }),
                }),
              }
            : undefined,
          minors: p.status === "minors",
          home: p.home,
          abilities: p.abilities,
        };
      }),
  };
}
