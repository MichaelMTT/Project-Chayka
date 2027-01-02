import { finnishU20 } from "./finnishU20.mts";
import { czechELJ } from "./czechELJ.mts";
import { domesticPlace, domesticMinutes, selectionNote } from "./domesticSelection.mts";
import { campus } from "./collegePath.mts";
import { collegeFull } from "./collegeSeason.mts";
import { recordedLine, validAppearances } from "./appearances.mts";
import { addDays, ageOf, clubName, daysBetween, group, overall } from "./core.mts";
import { eligibility } from "./worldEligibility.mts";
import { backgroundSeason } from "./backgroundRounds.mts";
import { unofficialIndex } from "./unofficial.mts";
import { partialDirectory, verifiedLeagues, verifiedName } from "./realLeagues.mts";
import {
  eligibleBackground,
  registry,
  affiliation,
  type BackgroundSource,
} from "./backgroundIndex.mts";
import { rightsUntil, entryDeal } from "./market.mts";
import { draftDay, peakYears } from "./peaks.mts";
import { playingTeam } from "./people.mts";
import { projections } from "./projections.mts";
import { report, TELLS } from "./scouting.mts";
import type { League, Player, SeasonLine } from "./types.mts";

/** Make once per Hockey World render. The cache belongs to this date and this source only. */
export function prospectAssignments(l: League, source?: BackgroundSource) {
  const seasons = new Map<string, ReturnType<typeof backgroundSeason>>();
  let fields: ReturnType<typeof registry>["leagues"] | undefined;
  return (p: Player) => {
    if (!l.realCompetitions || !source) return null;
    const link = affiliation(l, p, source);
    if (!link) return null;
    const club = verifiedName(link.league, link.club);
    if (!club || eligibility(link.league, p.birth, l.season).hold) return null;
    const partial = partialDirectory(link.league);
    if (
      !partial &&
      l.database &&
      l.database[registry(source).leagues.find((w) => w.name === link.league)?.id ?? ""] !== "full"
    )
      return null;
    fields ??= l.unofficialLeagues
      ? unofficialIndex(source).leagues
      : verifiedLeagues(registry(source, true).leagues);
    const field = fields.find((w) => w.name === link.league);
    const c = field?.clubs.find((c) => c.name === club);
    const row = c?.players.find((r) => r.link?.player === p.id);
    if (partial && (!field || !row || (l.database && l.database[field.id] !== "full"))) return null;
    if (!field || !c || !row)
      return {
        league: link.league,
        club,
        teamId: null,
        leagueId: null,
        line: null,
        teamGames: null,
      };
    let result = seasons.get(field.id);
    if (!result) {
      result = backgroundSeason(l, eligibleBackground(l, field));
      seasons.set(field.id, result);
    }
    return {
      league: link.league,
      club,
      teamId: c.id,
      leagueId: field.id,
      line: recordedLine(p, l.season, field.name, c.name, c.id) ?? null,
      teamGames: result.table.find((t) => t.team === c.id)?.gp ?? null,
    };
  };
}
export type ProspectAssignment = NonNullable<ReturnType<ReturnType<typeof prospectAssignments>>>;
export type DevelopmentSeason = {
  season: number;
  league: string;
  gp: number;
  minutes: number | null;
  points: number | null;
  shots: number | null;
  against: number | null;
  rate: number | null;
};
function seasonRow(
  league: DevelopmentSeason["league"],
  s: SeasonLine,
  goalie: boolean,
): DevelopmentSeason {
  const shots = goalie && s.sa > 0 ? s.sa : null;
  const against = shots && s.ga >= 0 && s.ga <= shots ? s.ga : null;
  return {
    season: s.season,
    league,
    gp: s.gp,
    minutes: s.toi > 0 ? s.toi / 60 / s.gp : null,
    points: goalie ? null : s.g + s.a,
    shots,
    against,
    rate: goalie ? (shots && against != null ? 1 - against / shots : null) : (s.g + s.a) / s.gp,
  };
}
export function developmentSeasons(l: League, p: Player) {
  const rows: DevelopmentSeason[] = [];
  for (const [league, current, filed] of [
    ["NHL", l.stats[p.id], p.career],
    ["AHL", l.affiliate.stats[p.id], p.minors ?? []],
  ] as const) {
    for (const s of [current, ...filed]) {
      if (
        !s ||
        s.playoffs ||
        !s.gp ||
        s.season > l.season ||
        rows.some((x) => x.league === league && x.season === s.season)
      )
        continue;
      rows.push(seasonRow(league, s, p.position === "G"));
    }
  }
  // A dated stint survives signing or a change of school. Never infer games
  // from the current roster or treat a legacy date-only line as zero scoring.
  if (
    (p.collegePath ||
      p.domestic ||
      p.appearances?.some((a) => a[1] === czechELJ || a[1] === finnishU20)) &&
    validAppearances(p.appearances, l.season, l.date)
  ) {
    const goalie = p.position === "G";
    for (const [season, league, team, days, box] of p.appearances ?? []) {
      const minutes = domesticMinutes(p, season, league, team);
      if (
        (minutes === undefined &&
          (!p.collegePath ||
            (league !== "NCAA" && league !== "NCAA D3") ||
            !collegeFull(l, league))) ||
        !box ||
        box.length !== (goalie ? 5 : 2)
      )
        continue;
      let row = rows.find((r) => r.season === season && r.league === league);
      if (!row) {
        row = {
          season,
          league,
          gp: 0,
          minutes: minutes ?? null,
          points: goalie ? null : 0,
          shots: goalie ? 0 : null,
          against: goalie ? 0 : null,
          rate: null,
        };
        rows.push(row);
      }
      row.gp += days.length;
      if (box.length === 5) {
        row.shots = (row.shots ?? 0) + box[2];
        row.against = (row.against ?? 0) + box[3];
        row.rate = row.shots ? 1 - row.against / row.shots : null;
      } else {
        row.points = (row.points ?? 0) + box[0] + box[1];
        row.rate = row.points / row.gp;
      }
    }
  }
  return rows.sort((a, b) => b.season - a.season);
}
export const developmentEligible = (l: League, p: Player) =>
  !!l.realCompetitions &&
  !l.level &&
  (p.status === "pool" ||
    p.status === "rights" ||
    ((p.status === "club" || p.status === "minors") && ageOf(l, p) <= 24));
const delta = (n: number) => (n > 0 ? "+" + n : String(n));
// Profile only. No simulated player or roster is added, and no observation enters the save.
export function prospectDevelopment(
  l: League,
  p: Player,
  source?: BackgroundSource,
  resolve = prospectAssignments(l, source),
) {
  if (!developmentEligible(l, p)) return null;
  const pool = p.status === "pool",
    rights = p.status === "rights",
    mine = p.clubId === l.user && !pool,
    goalie = p.position === "G";
  const age = p.estimatedBirth ? null : ageOf(l, p);
  const holder = rights ? l.clubs.find((c) => c.id === p.clubId) : undefined;
  const team = playingTeam(l, p),
    school = !team ? campus(l, p) : undefined,
    listing = !team && !school ? resolve(p) : null;
  const junior = p.appearances?.find(
    (a) => a[0] === l.season && (a[1] === czechELJ || a[1] === finnishU20),
  );
  const local =
    !team && !school && !listing
      ? p.domestic
        ? domesticPlace(l, p)
        : junior && !p.contract && (p.status === "pool" || p.status === "rights")
          ? { league: junior[1], team: junior[2] }
          : undefined
      : undefined;
  const assignment = team
    ? {
        club: (team.city + " " + team.nickname).trim(),
        league: p.status === "minors" ? "AHL" : "NHL",
        origin: "Career",
      }
    : school
      ? { club: school.team, league: school.league, origin: "Simulated college" }
      : listing
        ? { ...listing, origin: "Linked local listing" }
        : local
          ? { club: local.team, league: local.league, origin: "Simulated club selection" }
          : null;
  const rows = developmentSeasons(l, p);
  if (
    listing?.line?.gp &&
    !rows.some((r) => r.season === listing.line?.season && r.league === listing.league)
  ) {
    const s = listing.line,
      shots = goalie && s.sa ? s.sa : null,
      against = shots && s.ga != null && s.ga >= 0 && s.ga <= shots ? s.ga : null;
    rows.unshift({
      league: listing.league,
      season: s.season,
      gp: s.gp,
      minutes: null,
      points: goalie ? null : s.g + s.a,
      shots,
      against,
      rate: goalie ? (shots && against != null ? 1 - against / shots : null) : (s.g + s.a) / s.gp,
    });
  }
  const current =
    rows.find((s) => s.season === l.season && s.league === assignment?.league) ??
    rows.find(
      (s) =>
        s.season === l.season &&
        (!assignment || (!p.domestic && s.league !== "NCAA" && s.league !== "NCAA D3")),
    );
  const prior = rows.find((s) => s.season === l.season - 1 && s.league === current?.league);
  const enough = (s: DevelopmentSeason) =>
    s.rate != null && s.gp >= 10 && (!goalie || (s.shots ?? 0) >= 150);
  const change =
    current && prior && enough(current) && enough(prior) ? current.rate! - prior.rate! : null;
  const seen = pool ? report(l, p) : null;
  const projection = pool ? null : projections(l)(p);
  const camps = mine ? peakYears(l, p) : [];
  const camp = camps.find((c) => c.season === l.season),
    last = camps.find((c) => c.season === l.season - 1);
  const draft = mine ? draftDay(l, p) : undefined;
  const movement = camp && last ? camp.moved : null;
  const growth = mine ? p.growth.find((g) => g.season === l.season) : undefined;
  const confidence = seen?.confidence ?? projection?.confidence ?? null;
  const range = seen?.ceiling ?? projection?.range;
  const deadline = rights && mine ? addDays(rightsUntil(l, p), -1) : null;
  const days = deadline ? daysBetween(l.date, deadline) : null;
  const peers = Object.values(l.players).filter(
    (q) =>
      q.id !== p.id &&
      q.clubId === l.user &&
      q.status === "club" &&
      group(q.position) === group(p.position),
  );
  const open =
    peers.length < (goalie ? 2 : group(p.position) === "D" ? 6 : p.position === "C" ? 4 : 8);
  const depth =
    peers.length +
    " other active " +
    { G: "goalies", C: "centres", W: "wingers", D: "defensemen" }[group(p.position)] +
    " in your organization";
  const evidence = current && enough(current);
  const recommendation = () => {
    if (seen)
      return seen.known < TELLS
        ? "Schedule another viewing before ranking this player."
        : "Compare the scouting range with your draft board before using a pick.";
    if (!mine)
      return rights
        ? "Another club controls negotiations. Monitor the player until rights change."
        : "Monitor development before exploring a trade.";
    if (rights) {
      if (days != null && days <= 45)
        return "Review terms now. Check eligibility and available contract slots before the rights deadline.";
      if (!entryDeal(p))
        return "Review prior pro usage and qualifying terms before making an offer.";
      if (
        listing?.line &&
        listing.teamGames &&
        listing.teamGames >= 10 &&
        listing.line.gp * 3 < listing.teamGames
      )
        return "Check why appearances are limited before committing a contract slot.";
      if (confidence === "Low" || !confidence)
        return "Get a second evaluation before committing a contract slot.";
      if (age != null && age <= 19 && !open)
        return "Keep the rights for now. The position is crowded and there is time for another camp.";
      if (open && movement != null && movement >= 0)
        return "Explore an entry deal. The depth chart is thin and the camp estimate held or improved.";
      return "Keep the rights and reassess at camp. Confirm a regular role before offering terms.";
    }
    if (!evidence)
      return "Keep the current assignment under review until there is a larger sample.";
    if (current.league === "AHL" && p.status === "minors" && change != null && change > 0 && open)
      return "Review for a recall. Production improved at the same level and your position group is thin.";
    if (!goalie && current.minutes != null && current.minutes < 10)
      return "Look for more regular shifts before judging the scoring rate.";
    if (change != null && change < 0)
      return "Review deployment and opponents before changing the development plan.";
    return "Keep the current role and review usage at the next scouting update.";
  };
  return {
    age,
    assignment,
    selection: local ? selectionNote(l, p) : undefined,
    listing,
    holder: holder ? clubName(holder) : null,
    deadline,
    depth,
    rows,
    change,
    confidence,
    range,
    seen,
    movement,
    sinceCamp: growth ? overall(p) - growth.overall : null,
    draft,
    camp,
    last,
    recommendation: recommendation(),
    rateNote:
      change != null
        ? delta(Number(change.toFixed(goalie ? 3 : 2))) +
          " " +
          (goalie ? "SV% (decimal)" : "P/GP") +
          " in " +
          current!.league +
          " vs last season"
        : !current
          ? assignment && rows.some((row) => row.season === l.season)
            ? "No regular-season games recorded in the current league this season."
            : "No regular-season games recorded this season."
          : !prior
            ? "No prior season at the same level."
            : "Each season needs 10 GP" +
              (goalie ? " and 150 shots with goals against recorded." : "."),
  };
}
export type ProspectDevelopment = NonNullable<ReturnType<typeof prospectDevelopment>>;
