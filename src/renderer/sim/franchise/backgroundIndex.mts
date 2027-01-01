import { finnishU20 } from "./finnishU20.mts";
import { czechELJ } from "./czechELJ.mts";
import { campus } from "./collegePath.mts";
import { destination } from "./draftEligibility.mts";
import { photoKey, plain, artRows as rows, type Tables } from "./art.mts";
import { eligibility } from "./worldEligibility.mts";
import { partialDirectory, verifiedName } from "./realLeagues.mts";
import { inWorld } from "./world.mts";
import type { League, Player, Position } from "./types.mts";

// Only regular competitions. Invitational rosters can repeat an entire team.
// These are local label adapters. Missing leagues have no clubs or fixtures.
const labels = [
  "OHL",
  "WHL",
  "QMJHL",
  "NCAA",
  "USHL",
  "SHL",
  "Liiga",
  "Mestis",
  "HockeyAllsvenskan",
  "DEL",
  "Extraliga ledniho hokeje",
  "ICE Hockey League",
  "National League",
  "ECHL",
  "PWHL",
] as const;

const slots: readonly Position[] = ["C", "LW", "RW", "LD", "RD", "G"];
export type BackgroundPerson = {
  id: string;
  name: string;
  birth: string;
  position: Position;
  link?: { career: string; season: string; player: string };
};
export type BackgroundClub = {
  localName?: string;
  localId?: string;
  id: string;
  name: string;
  players: BackgroundPerson[];
};
export type BackgroundLeague = {
  simulatedGames?: number;
  partial?: true;
  id: string;
  name: string;
  clubs: BackgroundClub[];
};
export type BackgroundSource = Pick<Tables, "teams" | "players">;

function duplicateKeys(keys: string[]) {
  const seen = new Set<string>(),
    conflicts = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) conflicts.add(key);
    seen.add(key);
  }
  return conflicts;
}
const linkedSources = new WeakMap<BackgroundPerson, BackgroundSource>();
const validId = (v: string) => !!v && /^[a-zA-Z0-9_-]{1,40}$/.test(v);
const usable = (s: string) => !!s && s.length <= 90 && !!plain(s);
const clubKey = (league: string, name: string) => plain(league || "") + "/" + plain(name || "");
const compare = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Read opt-in local metadata, never pictures, skill estimates, rights or contracts.
 * A source ID identifies one row only inside this folder. It is not a career player ID.
 */
export function backgroundIndex(source: BackgroundSource, events?: string[], keepPartial = false) {
  const names = events ? [...labels, ...events] : labels;
  const allowed = new Map(names.map((label) => [plain(label), label]));
  const teams = rows(source.teams),
    players = rows(source.players);
  const ids = duplicateKeys(teams.map((r) => r.team_id)),
    keys = duplicateKeys(teams.map((r) => clubKey(r.league, r.name)));
  const clubs = new Map<string, BackgroundClub>();
  const leagues = new Map<string, BackgroundLeague>();
  for (const r of teams) {
    const id = plain(r.league || ""),
      name = allowed.get(id),
      key = clubKey(r.league, r.name);
    if (!name || !validId(r.team_id) || !usable(r.name) || keys.has(key) || ids.has(r.team_id))
      continue;
    const club: BackgroundClub = { id: "team/" + r.team_id, name: r.name, players: [] };
    if (!leagues.has(id)) leagues.set(id, { id, name, clubs: [] });
    leagues.get(id)!.clubs.push(club);
    clubs.set(key, club);
  }
  const dupIds = duplicateKeys(players.map((r) => r.game_id)),
    dupPeople = duplicateKeys(players.map((p) => photoKey(p) ?? ""));
  let rejected = 0;
  for (const r of players) {
    if (!allowed.has(plain(r.league || "")) || r.legend === "1") continue;
    const club = clubs.get(clubKey(r.league, r.team)),
      bio = photoKey(r),
      position = slots.find((slot) => slot === r.position);
    if (
      !club ||
      !position ||
      !bio ||
      !validId(r.game_id) ||
      dupIds.has(r.game_id) ||
      dupPeople.has(bio) ||
      !usable(r.first_name) ||
      !usable(r.last_name) ||
      (r.legend && r.legend !== "0")
    ) {
      rejected++;
      continue;
    }
    const person: BackgroundPerson = {
      id: "person/" + r.game_id,
      name: r.first_name + " " + r.last_name,
      birth: r.birth_date,
      position,
      ...(r.career_id && r.career_player_id && r.career_season
        ? { link: { career: r.career_id, season: r.career_season, player: r.career_player_id } }
        : {}),
    };
    if (person.link) linkedSources.set(person, source);
    club.players.push(person);
  }
  const list: BackgroundLeague[] = [];
  for (const label of names) {
    const league = leagues.get(plain(label));
    if (!league) continue;
    league.clubs = league.clubs.filter((c) => events || c.players.length).sort(compare);
    const minimum = keepPartial && partialDirectory(label) ? 1 : 2;
    if (league.clubs.length < minimum || league.clubs.length > 64) {
      rejected += league.clubs.reduce((n, c) => n + c.players.length, 0);
      continue;
    }
    for (const c of league.clubs) c.players.sort(compare);
    list.push(league);
  }
  return { leagues: list, rejected };
}

/** Exclude collisions except for deliberate, season-specific real-career links. The background row stays read-only. */
export function eligibleBackground(l: Pick<League, "players">, league: BackgroundLeague) {
  const existing = new Set(Object.values(l.players).map((p) => plain(p.name) + p.birth));
  let excluded = 0;
  const clubs = league.clubs.map((c) => {
    const players = c.players.filter((p) => {
      if (
        "season" in l &&
        typeof l.season === "number" &&
        eligibility(league.name, p.birth, l.season).hold
      )
        return false;
      if (!existing.has(plain(p.name) + p.birth)) return true;
      if (!p.link || !("realCompetitions" in l) || !l.realCompetitions) return false;
      const q = l.players[p.link.player],
        name = verifiedName(league.name, c.name);
      if (
        !q ||
        campus(l as League, q) ||
        !name ||
        q.birth !== p.birth ||
        q.position !== p.position ||
        plain(q.name) !== plain(p.name)
      )
        return false;
      if (
        q.id === p.id &&
        p.link.career === (l as League).id &&
        p.link.season === String((l as League).season) &&
        !q.contract &&
        (q.status === "pool" || q.status === "rights")
      ) {
        const place = destination(
          l as League,
          q,
          league.name === czechELJ || league.name === finnishU20 ? league.id : undefined,
        );
        return place?.league === league.name && place.team === name;
      }
      const link = affiliation(l as League, q, linkedSources.get(p));
      return link?.league === league.name && verifiedName(link.league, link.club) === name;
    });
    excluded += c.players.length - players.length;
    return { ...c, players };
  });
  return { ...league, clubs, excluded };
}

// The folder is static and local. Never write an international roster to a save.
const cache = new WeakMap<BackgroundSource, ReturnType<typeof backgroundIndex>>();
const partialCache = new WeakMap<BackgroundSource, ReturnType<typeof backgroundIndex>>();
export function registry(source: BackgroundSource, keepPartial = false) {
  const selected = keepPartial ? partialCache : cache;
  let data = selected.get(source);
  if (!data) {
    data = backgroundIndex(source, undefined, keepPartial);
    selected.set(source, data);
  }
  return data;
}

// Only a deliberate, season-specific link can add context. Never relabel a saved stat line.
export function affiliation(l: League, p: Player, source?: BackgroundSource) {
  if (
    !source?.players?.split("\n", 1)[0].includes("career_player_id") ||
    p.estimatedBirth ||
    campus(l, p) ||
    p.contract ||
    (p.status !== "pool" && p.status !== "rights") ||
    !inWorld(l, p) ||
    l.players[p.id] !== p
  )
    return;
  const matches = registry(source, l.realCompetitions).leagues.flatMap((w) =>
    w.clubs.flatMap((c) =>
      c.players
        .filter(
          (r) =>
            r.link?.career === l.id && r.link.season === String(l.season) && r.link.player === p.id,
        )
        .map((r) => ({ league: w.name, club: c.name, r })),
    ),
  );
  if (matches.length !== 1) return;
  const { league, club, r } = matches[0];
  if (
    r.birth !== p.birth ||
    plain(r.name) !== plain(p.name) ||
    r.position !== p.position ||
    Object.values(l.players).some(
      (q) => q.id !== p.id && q.birth === p.birth && plain(q.name) === plain(p.name),
    )
  )
    return;
  return { league, club };
}
