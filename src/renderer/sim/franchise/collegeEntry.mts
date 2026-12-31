import { worldGrade } from "./worldGrade.mts";
import { artRows, plain, type Tables } from "./art.mts";
import type { CollegeRow } from "./college.mts";
import type { League } from "./types.mts";
import { localRatings } from "./localRatings.mts";
import { makePlayer } from "./create.mts";
import { hash } from "./affiliate.mts";
import { ageOn, overall } from "./core.mts";
import { canTalk, offerContract, payroll, reserveListBlock } from "./market.mts";
// 2026 CBA 8.6(a), 9.1–9.4 (https://www.nhlpa.com/cba/). Only the first
// season of these unsigned 2026 picks, before the game's signing cutoff.
const picks: Record<string, [string, string, number, "LD" | "RD"]> = {
  CGY: ["Calgary", "Flames", 6, "LD"],
  SEA: ["Seattle", "Kraken", 7, "RD"],
  SJS: ["San Jose", "Sharks", 9, "RD"],
};
import { findWatch, type Follow } from "./worldWatch.mts";
export function collegeGrade(l: League, row: CollegeRow) {
  if (
    l.season !== 2026 ||
    !row.birth ||
    !row.gp ||
    row.gp < 5 ||
    (row.position === "G" &&
      (row.saves == null || row.against == null || row.saves + row.against < 100))
  )
    return;
  const model = worldGrade(
    "NCAA",
    row.unsignedId ? "person/" + row.unsignedId : row.key,
    row.position,
    ageOn(row.birth, "2026-12-31"),
    undefined,
    row.unsignedId ? "first round" : "regular",
  );
  if (!model) return;
  const target: Follow = {
    club: l.user,
    league: "local-d1",
    season: l.season,
    career: false,
    name: row.name,
    team: String(row.school),
    position: row.position,
    birth: row.birth,
    id: row.key + "/" + row.school + "/" + row.position,
  };
  const report = findWatch(l, target);
  return {
    target,
    local: model.local,
    range:
      report?.completed &&
      report.visits === 3 &&
      report.season === l.season &&
      report.league === target.league
        ? model.range
        : undefined,
  };
}
export function collegeOffer(l: League, row: CollegeRow, t?: Tables) {
  const id = row.unsignedId,
    birth = row.birth,
    club = row.rights?.club,
    info = club && picks[club];
  if (!id || !birth || !info || !t)
    return "Contact unavailable. Confirm identity, active rights and unsigned status first. Unknown rights do not mean free agency.";
  if (
    !l.realCompetitions ||
    l.level ||
    !l.config.nhlRules ||
    l.season !== 2026 ||
    l.date < "2026-09-16" ||
    l.date >= "2027-03-01"
  )
    return "Opening rights apply only in a supplied NHL career from September 16 through February 28.";
  const [city, nickname, pick, position] = info;
  if (!l.clubs.some((c) => c.id === l.user && c.city === city && c.nickname === nickname))
    return "Only the " + city + " " + nickname + " can offer this entry contract.";
  if (
    Object.values(l.players).some(
      (p) => p.worldOrigin?.id === "person/" + id || plain(p.name) === plain(row.name),
    )
  )
    return "Check the existing career profile. The local listing cannot override a career record.";
  const matches = artRows(t.players).filter(
    (p) =>
      p.game_id === id ||
      (p.birth_date === birth && plain(p.first_name + p.last_name) === plain(row.name)),
  );
  const bio = matches[0];
  if (
    matches.length !== 1 ||
    bio.game_id !== id ||
    bio.birth_date !== birth ||
    plain(bio.first_name + bio.last_name) !== plain(row.name) ||
    bio.position !== position ||
    bio.contract ||
    bio.contract_until ||
    bio.nhl_contract ||
    bio.nhl_rights ||
    bio.rights ||
    bio.rights_team ||
    bio.status
  )
    return "Contact unavailable. Check local identity and contract status.";
  const raw = artRows(t.ratings).find(
    (r) => r.game_id === id && r.birth_date === birth && r.portrait_id === bio.portrait_id,
  );
  const skills = raw && localRatings(raw, position);
  // First-round NCAA defenders without imported ratings get a modeled starting grade.
  const block = reserveListBlock(l, payroll(l, l.user));
  if (block) return block;
  const box = { rng: hash([l.config.seed, id, birth].join("/")), serial: l.serial };
  const p = makePlayer(
    box,
    position,
    worldGrade(
      "NCAA",
      "person/" + id,
      position,
      ageOn(birth, "2026-12-31"),
      undefined,
      "first round",
    )!.nhl,
    ageOn(birth, l.date),
    l.date,
    skills?.ratings,
  );
  if (l.players[p.id]) return "Existing career identity.";
  Object.assign(p, skills ?? { estimatedRating: true }, {
    name: row.name,
    birth,
    real: true,
    nation:
      artRows(t.nations)
        .find((n) => n.flag_file?.endsWith("/f" + bio.country_id + ".png"))
        ?.nation?.toUpperCase() || "UNK",
    clubId: l.user,
    status: "rights",
    drafted: { year: 2026, round: 1, overall: pick, clubId: l.user },
    worldOrigin: { id: "person/" + id, league: "NCAA", team: row.team, date: l.date },
  });
  p.growth.push({ season: l.season, overall: overall(p) });
  const league = {
    ...l,
    worldWatch: l.worldWatch?.filter(
      (w) => w.league !== "local-d1" || !w.id.startsWith(row.key + "/"),
    ),
    serial: box.serial,
    players: { ...l.players, [p.id]: p },
  };
  return canTalk(league, p, l.user) ?? { league, id: p.id };
}
export function signCollege(l: League, row: CollegeRow, t: Tables, salary: number) {
  const offer = collegeOffer(l, row, t);
  if (typeof offer === "string") throw Error(offer);
  if (![975000, 1000000, 1025000].includes(salary))
    throw Error("Check the three-year entry salary.");
  const result = offerContract(offer.league, offer.id, {
    years: 3,
    salary,
    twoWay: true,
    minorSalary: 87500,
  });
  if (result.reply.answer !== "accept") throw Error(result.reply.text + " Still in college.");
  return { league: result.league, id: offer.id };
}
