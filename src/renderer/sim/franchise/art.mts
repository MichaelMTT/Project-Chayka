import { additions, birthdays, opening } from "./opening2026.mts";
import {
  additionsDec30,
  openingAffiliateRate,
  openingAssignment,
  skipOpeningDepth,
  verifiedAhl,
} from "./openingRefresh2026.mts";
import { verifiedOpeningUfa } from "./openingUfas2026.mts";
import { openingExtensions } from "./openingExtensions2026.mts";
import { localRatings, type LocalRatings } from "./localRatings.mts";
import { clubName } from "./core.mts";
import { parseCsv } from "./importer.mts";
import { clubSeeds, divisions } from "./names.mts";
import type { Position } from "../engine/contract.mts";
import type { League, Player } from "./types.mts";

/**
 * Bundled or custom artwork. The game draws its own crests when images are missing.
 * See docs/ASSETS.md for the table formats.
 */
export type ArtTable = "clubs" | "teams" | "players" | "nations" | "coaches" | "ratings";
export type Tables = Partial<Record<ArtTable, string>>;
export type Look = {
  city: string;
  nickname: string;
  short: string;
  field: string;
  trim: string;
  division: string;
};
export type Identity = Pick<Player, "name" | "birth" | "number" | "position" | "nation"> &
  Partial<LocalRatings> & { rookieEligible?: true };
/** Import-only scope. Never stored on a career player. */
export type FreeAgentIdentity = Identity & { openingOnly?: true; openingAffiliate?: "MIN" };
export type OpeningPlayer = Identity & {
  assignment?: "club" | "minors";
  minorSalary?: number;
  /** First signed entry season for waiver eligibility, including slide years. */
  entrySeason?: number;
  openingShare?: { club: string; amount: number };
  extension?: { startSeason: number; capHit: number; years: number };
  alternate?: Position;
  depth: number;
  salary: number;
  years: number;
};
export type LocalTeam = {
  marketRows?: NonNullable<League["openingMarket"]>;
  look: Look;
  players: Identity[];
  coach?: string;
  current?: OpeningPlayer[];
  affiliateOnly?: (Identity & { through?: number })[];
};
export type Art = {
  teams: Map<string, LocalTeam>;
  freeAgents: FreeAgentIdentity[];
  /** Clubs a career can wear, eight to a division */
  clubs: Look[];
  /** By club name */
  logos: Map<string, string>;
  /** By player name and birth date */
  faces: Map<string, string>;
  /** By nation code */
  flags: Map<string, string>;
};
/** Letters and digits only, so accents, dots and capitals do not matter. */
export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
const isPicture = (f: string | undefined): f is string =>
  !!f && /^[^\\:]+\.(png|jpe?g)$/i.test(f) && !f.startsWith("/") && !f.split("/").includes("..");
/** Photo lookup needs both names and a real calendar day, independent of the league. */
export function photoKey(r: Record<string, string>) {
  const first = plain(r.first_name ?? ""),
    last = plain(r.last_name ?? ""),
    day = r.birth_date;
  if (
    !first ||
    !last ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    !new Date(day).toISOString().startsWith(day)
  )
    return;
  return first + last + day;
}
export { rows as artRows };
function rows(text: string | undefined): Record<string, string>[] {
  if (!text) return [];
  const [head, ...rest] = parseCsv(text);
  return rest.map((r) => Object.fromEntries((head ?? []).map((h, i) => [h, r[i] ?? ""])));
}

/** Rows that cannot be used are left out, and the game draws those crests itself. */
export function artFrom(t: Tables): Art {
  const art: Art = {
    teams: new Map(),
    freeAgents: [],
    clubs: [],
    logos: new Map(),
    faces: new Map(),
    flags: new Map(),
  };
  const shorts = new Set<string>();
  for (const r of rows(t.clubs)) {
    const look: Look = {
      city: (r.city ?? "").slice(0, 40),
      nickname: (r.nickname ?? "").slice(0, 40),
      short: (r.short ?? "").slice(0, 4).toUpperCase(),
      field: r.field ?? "",
      trim: r.trim ?? "",
      division: (r.division ?? "").slice(0, 30),
    };
    if (!look.nickname || !look.short || shorts.has(look.short)) continue;
    if (![look.field, look.trim].every((c) => /^#[0-9a-f]{6}$/i.test(c))) continue;
    shorts.add(look.short);
    art.clubs.push(look);
    if (isPicture(r.logo_file)) art.logos.set(plain(look.city + look.nickname), r.logo_file);
  }
  // The first team with a name keeps it. Later ones are older or special versions.
  for (const r of rows(t.teams)) {
    const key = plain(r.name ?? "");
    if (key && isPicture(r.logo_file) && !art.logos.has(key)) art.logos.set(key, r.logo_file);
  }
  const countries = new Map<string, string>();
  for (const r of rows(t.nations)) {
    const id = r.flag_file?.match(/(?:^|\/)f(\d+)\.png$/i)?.[1];
    if (id && r.nation) countries.set(id, r.nation.toUpperCase());
  }
  for (const look of art.clubs)
    art.teams.set(plain(look.city + look.nickname), { look, players: [] });
  for (const r of rows(t.coaches)) {
    const team = art.teams.get(plain(r.team ?? ""));
    if (team && r.first_name && r.last_name) team.coach = r.first_name + " " + r.last_name;
  }
  // Index first so aliases and earlier rows cannot silently win a conflict.
  const players = rows(t.players);
  const conflict = new Set<string>(),
    ids = new Map<string, string>(),
    owner = new Map<string, string>();
  const remember = (key: string, file: string) => {
    if (art.faces.has(key) && art.faces.get(key) !== file) conflict.add(key);
    if (conflict.has(key)) art.faces.delete(key);
    else art.faces.set(key, file);
  };
  const seenIds = new Set<string>(),
    duplicateIds = new Set<string>();
  const people = new Set<string>(),
    duplicates = new Set<string>();
  for (const r of players) {
    // Conflicting rows matter even if the other entry has a bad jersey, a non-NHL
    // assignment or only an ID. Never create a second, unsigned copy.
    if (r.game_id) {
      if (seenIds.has(r.game_id)) duplicateIds.add(r.game_id);
      seenIds.add(r.game_id);
    }
    const id = photoKey(r);
    if (!id) continue;
    if (people.has(id)) duplicates.add(id);
    people.add(id);
    if (r.game_id) {
      if (ids.has(id) && ids.get(id) !== r.game_id) {
        conflict.add(id);
        art.faces.delete(id);
      }
      ids.set(id, r.game_id);
    }
    if (!isPicture(r.portrait_file)) continue;
    const file = r.portrait_file;
    const previous = owner.get(file);
    if (previous && previous !== id) {
      conflict.add(previous);
      conflict.add(id);
      art.faces.delete(previous);
    }
    owner.set(file, id);
    remember(id, file);
  }
  const profileKey = (r: Record<string, string>) =>
    [r.game_id, r.birth_date, r.portrait_id].join("|");
  const profiles = new Map(rows(t.ratings).map((r) => [profileKey(r), r]));
  const current = new Map(art.clubs.map((c) => [c.short, [] as OpeningPlayer[]]));
  const extensions = new Map(openingExtensions.map((row) => [row.id + "-" + row.birth, row]));
  const affiliateOnly = new Map(
    art.clubs.map((c) => [c.short, [] as NonNullable<LocalTeam["affiliateOnly"]>]),
  );
  const matched = new Set<string>();
  const collect = (id: string, bio: Identity) => {
    const key = id + "-" + bio.birth;
    const data = opening.get(key);
    if (!data || matched.has(key)) return;
    const { club, ...facts } = data;
    const dest = current.get(club);
    if (!dest) return;
    matched.add(key);
    if (skipOpeningDepth(key, club, facts.salary)) {
      if (verifiedAhl(key, club))
        affiliateOnly.get(club)!.push({
          ...bio,
          birth: birthdays[id] ?? bio.birth,
          ...(key === "11571-1996-02-27" && { through: 2027 }),
        });
      return;
    }
    const birth = birthdays[id] ?? bio.birth;
    const face = faceOf(art, bio);
    if (face && birth !== bio.birth) remember(plain(bio.name) + birth, face);
    const extension = extensions.get(key);
    const assignment = openingAssignment(key, club);
    const minorSalary = openingAffiliateRate(key, club, facts.years);
    dest.push({
      ...bio,
      ...facts,
      birth,
      ...(assignment && { assignment, depth: assignment === "club" ? 0 : 2 }),
      ...(minorSalary && { minorSalary }),
      ...(extension?.club === club && { extension }),
    });
  };
  const seen = new Set<string>();
  const unsigned = new Map<string, FreeAgentIdentity>();
  const register: NonNullable<League["openingMarket"]> = {
    rows: 0,
    held: [],
    assumed: [],
    verified: [],
  };
  const extra = new Set([
    ...additions.map(([, birth, name]) => plain(name) + birth),
    ...additionsDec30.map(({ player }) => plain(player.name) + player.birth),
  ]);
  const declared = ["freeagent", "ufa"];
  for (const r of players) {
    const key = plain((r.first_name ?? "") + (r.last_name ?? ""));
    const team = art.teams.get(plain(r.team ?? ""));
    const league = plain(r.league ?? "");
    const known = opening.has(r.game_id + "-" + r.birth_date);
    const id = key + r.birth_date;
    const status = plain(r.status ?? "");
    const supplied =
      !r.team &&
      !league &&
      !!r.game_id &&
      ["exhibitionplayerbiotable", "customplayerbiotable"].includes(r.source_table);
    const verified = verifiedOpeningUfa(r.game_id, id);
    // The Dec 30 snapshot includes Iowa's Nov 13 AHL signing. Keep this
    // import in its unassigned source slot for deterministic player IDs.
    // https://www.iowawild.com/news/detail/iowa-wild-signs-forward-joey-anderson
    const iowa =
      supplied &&
      r.source_table === "exhibitionplayerbiotable" &&
      !status &&
      r.game_id === "19972" &&
      id === "joeyanderson1998-06-19" &&
      r.position === "RW";
    const openingOnly = !r.team && !status && (verified || supplied);
    if (supplied) {
      register.rows++;
      const reason = (() => {
        if (r.legend === "1") return "Legend";
        if (/^SDB_CLASS_NAME_/i.test(r.last_name) || id === "jordannhl2000-01-01")
          return "Template slot";
        if (known || extra.has(id) || r.contract) return "Under contract or assigned";
        if (r.rights || r.rights_team) return "Rights held";
        if (status && !declared.includes(status)) return "Restricted by roster status";
        if (
          ["davidperron1988-05-28", "michaelbunting1995-09-17", "evanderkane1991-08-02"].includes(
            id,
          )
        )
          return "Signed elsewhere";
        if (id === "andrewagozzino1991-01-03") return "Retired";
        if (id === "patriklaine1998-04-19") return "Unavailable at snapshot";
        if (conflict.has(id) || duplicates.has(id) || duplicateIds.has(r.game_id))
          return "Conflicting identity";
        if (
          !photoKey(r) ||
          !["C", "LW", "RW", "LD", "RD", "G"].includes(r.position) ||
          !Number.isInteger(+r.jersey) ||
          +r.jersey < 1 ||
          +r.jersey > 98
        )
          return "Invalid player details";
        return "";
      })();
      if (reason) {
        register.held.push({ reason, name: r.first_name + " " + r.last_name, source: r.game_id });
        if (!known) continue;
      } else if (iowa)
        register.held.push({
          reason: "Iowa AHL contract, eligible for NHL talks",
          name: r.first_name + " " + r.last_name,
          source: r.game_id,
        });
      else (verified ? register.verified : register.assumed).push(id);
    }
    const market =
      !team &&
      (league === "nhl" || !league) &&
      (!status || declared.includes(status)) &&
      (declared.includes(plain(r.team ?? "")) ||
        (!r.team && (declared.includes(status) || openingOnly))) &&
      !r.rights &&
      !r.rights_team &&
      !r.contract;
    if (r.legend === "1" || (!market && !["nhl", "ahl"].includes(league) && !known)) continue;
    if (
      !r.first_name ||
      !r.last_name ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.birth_date) ||
      !Number.isFinite(Date.parse(r.birth_date)) ||
      !["C", "LW", "RW", "LD", "RD", "G"].includes(r.position) ||
      !Number.isInteger(+r.jersey) ||
      +r.jersey < 1 ||
      +r.jersey > 98
    )
      continue;
    const profile = profiles.get(profileKey(r));
    const bio: Identity = {
      ...(profile && localRatings(profile, r.position as Position)),
      name: r.first_name + " " + r.last_name,
      birth: r.birth_date,
      number: +r.jersey,
      position: r.position as Position,
      nation: countries.get(r.country_id) ?? "UNK",
      ...(r.nhl_rookie_eligible === "1" && { rookieEligible: true }),
    };
    if (
      market &&
      !known &&
      !conflict.has(id) &&
      !duplicates.has(id) &&
      !duplicateIds.has(r.game_id) &&
      photoKey(r)
    )
      unsigned.set(
        id,
        openingOnly
          ? { ...bio, openingOnly: true, ...(iowa && { openingAffiliate: "MIN" as const }) }
          : bio,
      );
    if (!seen.has(id) && (!market || known)) {
      seen.add(id);
      if (league === "nhl") team?.players.push(bio);
      collect(r.game_id, bio);
    }
  }
  for (const [id, birth, name, number, nation] of additions)
    collect(id, { name, birth, number, nation, position: opening.get(id + "-" + birth)!.position });
  const complete = matched.size === opening.size;
  art.freeAgents = [...unsigned.values()].filter((bio) => !bio.openingOnly || complete);
  // Never overlay an incomplete or custom folder with a partial league.
  if (complete) {
    // Supplemental contracts cannot be prerequisites for recognizing an older folder.
    for (const { club, player } of additionsDec30) {
      const key = plain(player.name) + player.birth;
      const local = unsigned.get(key);
      current.get(club)!.push({
        ...player,
        ...(local?.ratings &&
          local.position === player.position && {
            ratings: local.ratings,
            shoots: local.shoots,
          }),
      });
    }
    for (const t of art.teams.values()) {
      if (register.rows) t.marketRows = register;
      t.current = current.get(t.look.short);
      t.affiliateOnly = affiliateOnly.get(t.look.short);
    }
  }
  for (const r of rows(t.nations))
    if (r.nation && isPicture(r.flag_file)) art.flags.set(r.nation.toUpperCase(), r.flag_file);
  return art;
}
/** A photo belongs to one person, so an invented player with the same name does not get it. */
export const faceOf = (art: Art, p: { name: string; birth: string; estimatedBirth?: true }) =>
  p.estimatedBirth ? undefined : art.faces.get(plain(p.name) + p.birth);

/** One look for each place in the league, or null when the folder has too few clubs. */
export function looksFor(art: Art, clubs: number): Look[] | null {
  const groups = [...new Set(art.clubs.map((c) => c.division))].map((d) =>
    art.clubs.filter((c) => c.division === d),
  );
  const per = clubs / 4;
  return groups.length >= 4 && groups.slice(0, 4).every((g) => g.length >= per)
    ? groups.slice(0, 4).flatMap((g) => g.slice(0, per))
    : null;
}
export const originalLooks = (clubs: number): Look[] =>
  clubSeeds.slice(0, clubs).map(([city, nickname, short, field, trim], i) => ({
    city,
    nickname,
    short,
    field,
    trim,
    division: divisions[Math.floor(i / (clubs / 4))],
  }));
/**
 * Gives every club another name, colours and division name. Ids, players, results and the seed stay,
 * so nothing plays differently. Messages use the new names too.
 */
export function dress(o: League, looks: Look[]): League {
  if (o.source.kind !== "original") throw Error("This career has clubs of its own.");
  if (looks.length !== o.clubs.length) throw Error("There is not one look for every club.");
  const l = structuredClone(o);
  const names = new Map<string, string>();
  l.clubs.forEach((c, i) => {
    const { city, nickname, short, field, trim, division } = looks[i];
    const was = clubName(c);
    Object.assign(c, { city, nickname, short, field, trim, division });
    names.set(was, clubName(c));
  });
  const swap = (s: string) => {
    for (const [was, now] of names) s = s.replaceAll(was, now);
    return s;
  };
  for (const n of l.news) Object.assign(n, { title: swap(n.title), body: swap(n.body) });
  for (const m of [...l.moves, ...(l.earlierMoves ?? [])]) m.text = swap(m.text);
  return l;
}

/** Only offer a complete set of playable lineups. Picture-only folders still work. */
export function localTeams(art: Art, looks: Look[]): LocalTeam[] | undefined {
  const teams: LocalTeam[] = [];
  for (const look of looks) {
    const team = art.teams.get(plain(look.city + look.nickname));
    if (!team) return;
    const count = (positions: Position[]) =>
      team.players.filter((p) => positions.includes(p.position)).length;
    if (
      count(["G"]) < 2 ||
      count(["LD", "RD"]) < 6 ||
      count(["C", "LW", "RW"]) < 12 ||
      team.players.length > 38
    )
      return;
    teams.push(team);
  }
  return teams;
}
