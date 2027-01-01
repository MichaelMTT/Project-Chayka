import { artRows, plain, type Tables } from "./art.mts";
import { pastDraft } from "./worldEntry.mts";
import { ageOn, contractSeason, overall } from "./core.mts";
import { localRatings } from "./localRatings.mts";
import { makePlayer } from "./create.mts";
import { hash } from "./affiliate.mts";
import { worldGrade } from "./worldGrade.mts";
import { overallAs } from "./core.mts";
import { findWatch, listingTarget } from "./worldWatch.mts";
import { birthdays, opening } from "./opening2026.mts";
import { eligibility } from "./worldEligibility.mts";
import type { Entry, Listed } from "./hockeyWorld.mts";
import type { League, Player, WorldLine } from "./types.mts";
import { proTarget } from "./worldWatch.mts";

export type WorldOrigin = {
  id: string;
  league: string;
  team: string;
  date: string;
  line?: WorldLine;
};
type Route = { reason: string; player?: Player; ready?: boolean };
const key = (r: Record<string, string>) => [r.game_id, r.birth_date, r.portrait_id].join("|");
const sources = new WeakMap<Tables, ReturnType<typeof index>>();
function index(t: Tables) {
  const ratings = new Map(artRows(t.ratings).map((r) => [key(r), r]));
  const countries = new Map(
    artRows(t.nations).map((r) => [r.flag_file?.match(/(?:^|\/)f(\d+)\.png$/i)?.[1], r.nation]),
  );
  return { players: artRows(t.players), ratings, countries };
}
export function recruitment(l: League, e: Entry, r: Listed, t?: Tables): Route {
  const no = (reason: string) => ({ reason });
  if (r.id.startsWith("depth/"))
    return no("Fictional roster depth · no verified registration or signing rights.");
  if (
    !l.realCompetitions ||
    l.level ||
    !t ||
    e.kind !== "local" ||
    e.trimmed ||
    !e.field ||
    (l.database && l.database[e.id] !== "full")
  )
    return no("Open a full league in the NHL career.");
  const club = e.field.clubs.find((c) => c.id === r.team);
  const row = club?.players.find(
    (p) => p.id === r.id && p.birth === r.birth && p.position === r.position && p.name === r.name,
  );
  if (!row) return no("Refresh the roster before recruiting.");
  const same = Object.values(l.players).filter(
    (p) => p.worldOrigin?.id === r.id || (p.birth === r.birth && plain(p.name) === plain(r.name)),
  );
  if (
    same.length === 1 &&
    same[0].birth === r.birth &&
    plain(same[0].name) === plain(r.name) &&
    same[0].position === r.position
  )
    return {
      reason: "Use the existing career profile for rights, trades and negotiations.",
      player: same[0],
    };
  if (same.length || row.link)
    return no("Resolve the existing career identity before making an offer.");
  if (e.name === "Mestis" && e.field.partial)
    return no("Follow this listing while draft, rights, and transfer clearance are unverified.");
  if (!pastDraft(r.birth, contractSeason(l)) || eligibility(e.name, r.birth, l.season).hold)
    return no(
      "Add to watchlist and assign a scout below. Check Scouting & Draft for a matching draft prospect. Direct offers require confirmed rights or age 22 by December 31 of the last draft year.",
    );
  if (e.name === "NCAA")
    return no("College eligibility and departure must be confirmed. Follow on the watchlist.");
  if (e.tournament)
    return no("Use the regular club listing. An event roster cannot confirm transfer status.");
  if (
    ![
      "SHL",
      "Liiga",
      "Mestis",
      "HockeyAllsvenskan",
      "DEL",
      "Extraliga ledniho hokeje",
      "ICE Hockey League",
      "National League",
    ].includes(e.name)
  )
    return no(
      "Entry and draft status need confirmation. Follow the player or negotiate through confirmed rights.",
    );
  const data = sources.get(t) ?? index(t);
  sources.set(t, data);
  const rows = data.players.filter(
    (p) =>
      "person/" + p.game_id === r.id ||
      (p.birth_date === r.birth && plain(p.first_name + p.last_name) === plain(r.name)),
  );
  const bio = rows[0];
  if (
    rows.length !== 1 ||
    !bio ||
    "person/" + bio.game_id !== r.id ||
    bio.birth_date !== r.birth ||
    bio.position !== r.position ||
    plain(bio.first_name + bio.last_name) !== plain(r.name) ||
    opening.has(bio.game_id + "-" + r.birth) ||
    birthdays[bio.game_id]
  )
    return no("Check the source identity and opening roster before recruiting.");
  if (
    bio.legend === "1" ||
    bio.draft_team ||
    (bio.draft_year && +bio.draft_year !== 0) ||
    bio.draft_pick ||
    bio.nhl_rights ||
    bio.nhl_contract ||
    (bio.drafted && !["0", "false", "no", "undrafted"].includes(plain(bio.drafted))) ||
    bio.rights ||
    bio.rights_team ||
    bio.contract ||
    bio.transfer_window ||
    bio.contract_until ||
    (bio.status && !["ufa", "freeagent"].includes(plain(bio.status)))
  )
    return no(
      "Check draft history, rights, transfer clearance and contract status before an offer.",
    );
  if (
    l.phase === "Playoffs" ||
    (l.date >= l.season + 1 + "-03-01" && l.date < l.season + 1 + "-07-01")
  )
    return no("The international signing window reopens July 1.");
  return {
    ready: true,
    reason:
      "The game assumes an undrafted player with no prior NHL contract, no NHL rights held and transfer clearance where records are missing. Opening talks releases the player into league-wide free agency even without a deal.",
  };
}
function grade(l: League, e: Entry, r: Listed, t: Tables) {
  const data = sources.get(t) ?? index(t);
  sources.set(t, data);
  const bio = data.players.find(
    (p) =>
      "person/" + p.game_id === r.id &&
      p.birth_date === r.birth &&
      p.position === r.position &&
      plain(p.first_name + p.last_name) === plain(r.name),
  );
  if (!bio) return;
  const profile = data.ratings.get(key(bio)),
    skills = profile && localRatings(profile, r.position);
  const grade = worldGrade(
    e.name,
    r.id,
    r.position,
    ageOn(r.birth, l.season + "-12-31"),
    skills ? overallAs(skills.ratings, r.position) : undefined,
  );
  return grade && { ...grade, skills };
}
export function worldViewGrade(l: League, e: Entry, r: Listed, t?: Tables) {
  if (!t || r.p || e.tournament) return;
  const result = grade(l, e, r, t);
  if (!result) return;
  let report;
  try {
    report = findWatch(l, listingTarget(l, e, r));
  } catch {
    return;
  }
  return {
    local: result.local,
    range:
      report?.completed &&
      report.league === e.id &&
      report.season === l.season &&
      report.visits === 3
        ? result.range
        : undefined,
  };
}
export function enterMarket(l: League, e: Entry, r: Listed, t: Tables) {
  const route = recruitment(l, e, r, t);
  if (!route.ready) throw Error(route.reason);
  const data = sources.get(t)!,
    bio = data.players.find((p) => "person/" + p.game_id === r.id)!;
  const value = grade(l, e, r, t);
  if (!value) throw Error("Check player age and league.");
  const { skills } = value;
  const box = { rng: hash([l.config.seed, r.id, r.birth].join("/")), serial: l.serial };
  const p = makePlayer(box, r.position, value.nhl, ageOn(r.birth, l.date), l.date, skills?.ratings);
  if (l.players[p.id]) throw Error("Career identity already exists.");
  Object.assign(
    p,
    {
      name: r.name,
      birth: r.birth,
      real: true,
      nation: data.countries.get(bio.country_id)?.toUpperCase() || "UNK",
      worldOrigin: {
        id: r.id,
        league: e.name,
        team: e.teams.find((c) => c.id === r.team)!.name,
        date: l.date,
        line: r.line && { ...r.line },
      },
    },
    skills || { estimatedRating: true },
  );
  if (Number.isInteger(+bio.jersey) && +bio.jersey > 0 && +bio.jersey <= 98) p.number = +bio.jersey;
  p.growth.push({ season: l.season, overall: overall(p) });
  const league = {
    ...l,
    serial: box.serial,
    players: { ...l.players, [p.id]: p },
    worldWatch: l.worldWatch?.map((w) =>
      !w.career && w.id === r.id && w.birth === r.birth && plain(w.name) === plain(r.name)
        ? { ...w, ...proTarget(l, p), club: w.club }
        : w,
    ),
  };
  return { league, id: p.id };
}
