import { ageOf, clubName } from "./core.mts";
import { seasonDates } from "./create.mts";
import { overtimes, type Overtime } from "./eras.mts";
import { standings } from "./records.mts";
import { careerTenures, tenureAt, type CareerTenure } from "./tenureCredit.mts";
import type { Game, League, Player, Season, SeasonLine, Series } from "./types.mts";

export type CareerRecord = {
  gp: number;
  w: number;
  l: number;
  otl: number;
  t: number;
  pts: number;
  /** Points earned divided by two points per game. */
  pointsPct: number | null;
};

type ClubScope = { careerId: string; clubId: string };
type PlayerScope = ClubScope & { playerId: string; playerName: string };
type PlayoffRecord = { w: number; l: number };
export type CareerSeries = PlayoffRecord & {
  round: number;
  opponentId: string;
  result: "won" | "lost" | "in-progress";
};
export type CareerHonor = PlayerScope & { season: number; name: string; value: string };
export type CareerSeason = ClubScope & {
  clubName: string;
  season: number;
  era: Overtime;
  completed: boolean;
  regular: CareerRecord | null;
  leaguePointsPct: number | null;
  playoffs: PlayoffRecord | null;
  playoffAppearance: boolean | null;
  roundsWon: number | null;
  playoffSeries: CareerSeries[];
  champion: boolean;
  runnerUp: boolean;
  leagueLeader: boolean;
  honors: CareerHonor[];
  honorsComplete: boolean;
};
export type CareerDevelopment = PlayerScope & {
  fromSeason: number;
  toSeason: number;
  fromOverall: number;
  toOverall: number;
  improvement: number;
};
type Opportunity = { season: number; games: number; teamGames: number; injury: boolean };
export type CareerDraft = PlayerScope & {
  draftYear: number;
  overallPick: number;
  /** Recorded regular-season NHL games, with any team. */
  games: number;
  seasons: number;
  expected: [number, number] | null;
  /** Highest recorded camp Overall after the draft. */
  observedOverall: number | null;
  shortfall: number | null;
  opportunity: Opportunity[];
};
export type CareerSnapshot = ClubScope & {
  /** A derived label, without the player-entered league or coach name. */
  name: string;
  date: string;
  clubName: string;
  startYear: number;
  commissioner: boolean;
  /** Missing in single-club saves. Null withholds attribution from an invalid timeline. */
  tenures?: CareerTenure[] | null;
  seasons: CareerSeason[];
  development: CareerDevelopment[];
  draft: CareerDraft[];
};

type Standing = Season["standings"][number];
const numeric = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const pct = (pts: number, gp: number) => (gp ? pts / (2 * gp) : null);
const emptyRecord = (): CareerRecord => ({
  gp: 0,
  w: 0,
  l: 0,
  otl: 0,
  t: 0,
  pts: 0,
  pointsPct: null,
});

function regular(row: Standing | undefined): CareerRecord | null {
  if (!row) return null;
  const { gp, w, l, otl, t = 0, pts } = row;
  if (![gp, w, l, otl, t, pts].every(numeric) || gp !== w + l + otl + t || pts !== 2 * w + otl + t)
    return null;
  return { gp, w, l, otl, t, pts, pointsPct: pct(pts, gp) };
}

function leaguePct(table: Standing[], l: League) {
  const ids = new Set(table.map((r) => r.clubId));
  if (table.length !== l.clubs.length || l.clubs.some((c) => !ids.has(c.id))) return null;
  const known = table.map(regular);
  if (known.some((r) => !r?.gp)) return null;
  return pct(
    known.reduce((n, r) => n + r!.pts, 0),
    known.reduce((n, r) => n + r!.gp, 0),
  );
}

type Bracket = NonNullable<Season["series"]>[number] & { winner?: Series["winner"] };
function playoffRows(bracket: Bracket[], clubId: string, completed: boolean): CareerSeries[] {
  return bracket
    .filter((s) => s.clubs.includes(clubId))
    .map((s): CareerSeries => {
      const side = s.clubs[0] === clubId ? 0 : 1;
      const w = s.wins[side],
        lost = s.wins[1 - side];
      const winner =
        s.winner ?? (completed && w !== lost ? s.clubs[w > lost ? side : 1 - side] : undefined);
      return {
        round: s.round,
        opponentId: s.clubs[1 - side],
        w,
        l: lost,
        result: winner === clubId ? "won" : winner ? "lost" : "in-progress",
      };
    })
    .sort((a, b) => a.round - b.round);
}

function playoffGames(schedule: Game[], clubId: string): PlayoffRecord | null {
  const results = schedule.filter(
    (g) =>
      g.series &&
      g.result &&
      g.result.score[0] !== g.result.score[1] &&
      (g.home === clubId || g.away === clubId),
  );
  if (!results.length) return null;
  return results.reduce(
    (r, g) => {
      const [home, away] = g.result!.score;
      if ((g.home === clubId ? home : away) > (g.home === clubId ? away : home)) r.w++;
      else r.l++;
      return r;
    },
    { w: 0, l: 0 },
  );
}

function details(rows: CareerSeries[], hasBracket: boolean, games: PlayoffRecord | null) {
  const record = rows.reduce((r, s) => ({ w: r.w + s.w, l: r.l + s.l }), { w: 0, l: 0 });
  return {
    playoffs: hasBracket ? record : games,
    playoffAppearance: rows.length || games ? true : hasBracket ? false : null,
    roundsWon: hasBracket ? rows.filter((s) => s.result === "won").length : null,
    playoffSeries: rows,
  };
}

function honorEvidence(l: League, h: Season, scope: ClubScope) {
  const honors: CareerHonor[] = [];
  let honorsComplete = true;
  for (const award of h.awards ?? []) {
    const p = l.players[award.playerId];
    const playoffs = award.name === "Playoff MVP";
    const current = h.year === l.season && (playoffs ? l.playoffStats : l.stats)[award.playerId];
    const filed = p?.career.find((s) => s.season === h.year && s.playoffs === playoffs && s.gp > 0);
    const leader = !playoffs && h.leaders?.find((r) => r.id === award.playerId);
    const club = (current || filed || leader || null)?.clubId;
    if (!club) honorsComplete = false;
    if (club !== scope.clubId) continue;
    honors.push({
      ...scope,
      season: h.year,
      name: award.name,
      playerId: award.playerId,
      playerName: p?.name ?? (leader || null)?.name ?? "Former player",
      value: award.value,
    });
  }
  return { honors, honorsComplete };
}

function savedSeason(
  l: League,
  h: Season,
  root: Pick<CareerSeason, "careerId" | "clubId" | "clubName" | "era">,
): CareerSeason {
  const { clubId, careerId } = root;
  const champion = h.champion === clubId;
  const runnerUp = h.runnerUp === clubId;
  const bracket = h.series?.length ? h.series : h.year === l.season ? l.series : [];
  const rows = playoffRows(bracket, clubId, true);
  const games = h.year === l.season ? playoffGames(l.schedule, clubId) : null;
  const completeBracket =
    bracket.length === l.config.playoffClubs - 1 &&
    bracket.some(
      (s) =>
        s.round === Math.log2(l.config.playoffClubs) &&
        s.clubs.includes(h.champion) &&
        s.clubs.includes(h.runnerUp),
    ) &&
    bracket.every((s) => s.wins.every(numeric) && s.wins[0] !== s.wins[1]);
  const playoff = details(rows, completeBracket, games);
  return {
    ...root,
    season: h.year,
    completed: true,
    regular: regular(h.standings.find((r) => r.clubId === clubId)),
    leaguePointsPct: leaguePct(h.standings, l),
    ...playoff,
    playoffAppearance: champion || runnerUp ? true : playoff.playoffAppearance,
    champion,
    runnerUp,
    leagueLeader: h.best?.clubId === clubId,
    ...honorEvidence(l, h, { careerId, clubId }),
  };
}

function currentSeason(
  l: League,
  root: Pick<CareerSeason, "careerId" | "clubId" | "clubName" | "era">,
): CareerSeason {
  const table = standings(l);
  return {
    ...root,
    season: l.season,
    completed: false,
    regular: regular(table.find((r) => r.clubId === root.clubId)),
    leaguePointsPct: leaguePct(table, l),
    ...details(
      playoffRows(l.series, root.clubId, false),
      l.series.length > 0,
      playoffGames(l.schedule, root.clubId),
    ),
    champion: false,
    runnerUp: false,
    leagueLeader: false,
    honors: [],
    honorsComplete: true,
  };
}

const scopeOf = (l: League, p: Player, clubId = l.user): PlayerScope => ({
  careerId: l.id,
  clubId,
  playerId: p.id,
  playerName: p.name,
});

function mergeEvidence(row: CareerSeason, saved: CareerSeason | undefined) {
  if (!saved) return row;
  // Prefer the game's current evidence, keeping only past details it no longer holds.
  return {
    ...row,
    playoffs: row.playoffs ?? saved.playoffs,
    playoffAppearance: row.playoffAppearance ?? saved.playoffAppearance,
    roundsWon: row.roundsWon ?? saved.roundsWon,
    playoffSeries:
      row.playoffSeries.length >= saved.playoffSeries.length
        ? row.playoffSeries
        : saved.playoffSeries.map((s) => ({ ...s })),
    honors: [
      ...row.honors,
      ...saved.honors
        .filter((s) => !row.honors.some((r) => r.name === s.name))
        .map((s) => ({ ...s })),
    ],
    honorsComplete: row.honorsComplete || saved.honorsComplete,
  };
}

function compatible(
  l: League,
  rows: Map<number, CareerSeason>,
  tenures: CareerTenure[] | undefined,
  saved?: CareerSnapshot,
) {
  if (!saved || saved.careerId !== l.id || saved.date > l.date || saved.tenures === null)
    return undefined;
  const last = saved.seasons[0];
  const club = tenures && last ? tenureAt(tenures, last.season)?.clubId : l.user;
  // A camp-day save before acceptance may show the old club's empty upcoming season.
  const beforeCampMove =
    tenures &&
    last &&
    !last.completed &&
    !last.regular?.gp &&
    last.playoffAppearance !== true &&
    saved.date === seasonDates(last.season - 1).camp &&
    tenureAt(tenures, last.season - 1)?.clubId === saved.clubId;
  if (club !== saved.clubId && !beforeCampMove) return undefined;
  const agrees = saved.seasons
    .filter((s) => s.completed)
    .every((s) => {
      const row = rows.get(s.season);
      return (
        row?.completed &&
        row.clubId === s.clubId &&
        row.champion === s.champion &&
        row.runnerUp === s.runnerUp &&
        JSON.stringify(row.regular) === JSON.stringify(s.regular)
      );
    });
  return agrees ? saved : undefined;
}

function clubGames(lines: SeasonLine[], clubId: string, season: number) {
  return lines.find((s) => s.clubId === clubId && s.season === season && !s.playoffs)?.gp ?? 0;
}

function developments(
  l: League,
  p: Player,
  seasonRows: Map<number, CareerSeason>,
  farmGames: Map<number, number>,
  activeTenure?: CareerTenure,
) {
  const peaks = l.scouting.peaks?.[p.id];
  if (!peaks || peaks.length < 2) return undefined;
  const camp = new Map(p.growth.map((g) => [g.season, g.overall]));
  const years = new Set(peaks.map(([year]) => year));
  let best: CareerDevelopment | undefined;
  for (const fromSeason of years) {
    const toSeason = fromSeason + 1;
    const record = seasonRows.get(fromSeason);
    const fromOverall = camp.get(fromSeason),
      toOverall = camp.get(toSeason);
    if (
      !years.has(toSeason) ||
      !record?.completed ||
      (activeTenure && (fromSeason < activeTenure.fromSeason || toSeason > l.season)) ||
      fromOverall === undefined ||
      toOverall === undefined
    )
      continue;
    const mainGames = record.regular?.gp ?? 0,
      minorGames = farmGames.get(fromSeason) ?? 0;
    const used =
      (mainGames && clubGames(p.career, l.user, fromSeason) >= mainGames * 0.5) ||
      (minorGames && clubGames(p.minors ?? [], l.user, fromSeason) >= minorGames * 0.5);
    const improvement = toOverall - fromOverall;
    if (
      !used ||
      improvement <= 0 ||
      (best &&
        (best.improvement > improvement ||
          (best.improvement === improvement && best.toSeason >= toSeason)))
    )
      continue;
    best = { ...scopeOf(l, p), fromSeason, toSeason, fromOverall, toOverall, improvement };
  }
  return best;
}

function completeGames(schedule: Game[], clubId: string) {
  const games = schedule.filter((g) => !g.series && (g.home === clubId || g.away === clubId));
  return games.length && games.every((g) => g.result) ? games.length : 0;
}

function draftMetrics(
  l: League,
  p: Player,
  prior: CareerDraft | undefined,
  mainGames: number,
  farmGames: number,
  privateEvidence: boolean,
): CareerDraft {
  const draft = p.drafted!;
  const view = privateEvidence ? l.scouting.drafted?.[p.id] : undefined;
  const expected =
    view && view[0].slice(0, 4) === String(draft.year) && view[3] !== "Low"
      ? ([view[1], view[2]] as [number, number])
      : privateEvidence && prior?.expected
        ? ([...prior.expected] as [number, number])
        : null;
  const lines = new Map(
    p.career
      .filter((s) => !s.playoffs && s.season >= draft.year && s.gp > 0)
      .map((s) => [s.season, s]),
  );
  const active = l.stats[p.id];
  if (active?.gp && active.season >= draft.year) lines.set(active.season, active);
  const total = p.totals?.regular;
  // Retired lines are compacted. Use the total only when all of it is after the draft.
  const retired = total && total.first >= draft.year ? total : undefined;
  const games = [...lines.values()].reduce((n, s) => n + s.gp, retired?.gp ?? 0);
  const seasons = lines.size + (retired?.seasons ?? 0);
  const observed = privateEvidence
    ? p.growth.reduce(
        (best, g) => (g.season >= draft.year ? Math.max(best, g.overall) : best),
        prior?.observedOverall ?? 0,
      )
    : 0;
  const trials = new Map(
    (privateEvidence ? (prior?.opportunity ?? []) : []).map((o) => [o.season, { ...o }]),
  );
  const main = active?.clubId === l.user && active.season === l.season ? active.gp : 0;
  const affiliate = l.affiliate.stats[p.id];
  const minor = affiliate?.clubId === l.user && affiliate.season === l.season ? affiliate.gp : 0;

  if (expected && p.clubId === l.user && l.season >= draft.year && (mainGames || farmGames)) {
    const useMain = !!mainGames && (!farmGames || main / mainGames >= minor / farmGames);
    const injury = !!p.injury || (p.away ?? 0) > 14 || trials.get(l.season)?.injury === true;
    trials.set(l.season, {
      season: l.season,
      games: useMain ? main : minor,
      teamGames: useMain ? mainGames : farmGames,
      injury,
    });
  }
  const opportunity = [...trials.values()].sort((a, b) => b.season - a.season).slice(0, 3);
  // Three recent, consecutive seasons of substantial NHL or AHL use, without a known long interruption.
  const healthyRun =
    opportunity.length === 3 &&
    opportunity[0].season >= l.season - 1 &&
    opportunity.every(
      (o, i) =>
        o.season === opportunity[0].season - i &&
        !o.injury &&
        o.teamGames > 0 &&
        o.games >= (p.position === "G" ? 0.4 : 0.75) * o.teamGames,
    );
  const eligible =
    expected &&
    observed > 0 &&
    !p.estimatedBirth &&
    ageOf(l, p) >= 24 &&
    l.season - draft.year >= 6 &&
    !p.injury &&
    (p.away ?? 0) <= 14 &&
    p.clubId === l.user &&
    healthyRun;
  const shortfall = eligible ? Math.max(0, expected[0] - observed) : null;
  return {
    ...scopeOf(l, p, draft.clubId),
    draftYear: draft.year,
    overallPick: draft.overall,
    games: Math.max(games, prior?.games ?? 0),
    seasons: Math.max(seasons, prior?.seasons ?? 0),
    expected,
    observedOverall: observed || null,
    shortfall,
    opportunity,
  };
}

const playerOrder = (a: PlayerScope, b: PlayerScope) =>
  a.careerId.localeCompare(b.careerId) ||
  a.clubId.localeCompare(b.clubId) ||
  a.playerId.localeCompare(b.playerId);
const developmentOrder = (a: CareerDevelopment, b: CareerDevelopment) =>
  b.improvement - a.improvement || b.toSeason - a.toSeason || playerOrder(a, b);
const draftOrder = (a: CareerDraft, b: CareerDraft) =>
  b.seasons - a.seasons || b.games - a.games || b.overallPick - a.overallPick || playerOrder(a, b);
const seasonOrder = (a: CareerSeason, b: CareerSeason) =>
  b.season - a.season || a.careerId.localeCompare(b.careerId) || a.clubId.localeCompare(b.clubId);

const developmentKey = (p: PlayerScope) => p.clubId + "/" + p.playerId;

/** Prior evidence can only come from a checkpoint the caller identified as the same timeline. */
export function careerSnapshot(l: League, previous?: CareerSnapshot): CareerSnapshot {
  const clubs = new Map(l.clubs.map((c) => [c.id, clubName(c)]));
  const name = clubs.get(l.user) ?? l.user;
  const tenures = careerTenures(l);
  const common = {
    careerId: l.id,
    name: name + " " + l.config.startYear,
    date: l.date,
    clubId: l.user,
    clubName: name,
    startYear: l.config.startYear,
    commissioner: !!l.config.commissioner,
  };
  if (tenures === null) return { ...common, tenures, seasons: [], development: [], draft: [] };
  const activeTenure = tenures?.at(-1);
  const clubAt = (season: number) => (tenures ? tenureAt(tenures, season)?.clubId : l.user);
  const root = (clubId: string) => ({
    careerId: l.id,
    clubId,
    clubName: clubs.get(clubId) ?? clubId,
    era: l.config.overtime ?? "3v3",
  });
  const rows = new Map<number, CareerSeason>();
  for (const h of l.history) {
    const club = clubAt(h.year);
    if (
      club &&
      h.year >= (tenures?.[0].fromSeason ?? l.config.startYear) &&
      h.year <= l.season &&
      !rows.has(h.year)
    )
      rows.set(h.year, savedSeason(l, h, root(club)));
  }
  if (!rows.has(l.season)) rows.set(l.season, currentSeason(l, root(l.user)));
  const prior = compatible(l, rows, tenures, previous);
  for (const h of prior?.seasons ?? [])
    if (h.completed && rows.has(h.season))
      rows.set(h.season, mergeEvidence(rows.get(h.season)!, h));

  const before = new Map<string, CareerDevelopment>();
  for (const p of prior?.development ?? [])
    if (
      clubAt(p.fromSeason) === p.clubId &&
      (!tenures || tenureAt(tenures, p.fromSeason) === tenureAt(tenures, p.toSeason))
    )
      before.set(developmentKey(p), { ...p });
  const drafts = new Map<string, CareerDraft>();
  for (const p of prior?.draft ?? []) {
    if (clubAt(p.draftYear - 1) !== p.clubId) continue;
    // A former appointment's private scouting and missed-opportunity verdict cannot travel.
    const privateEvidence =
      !tenures ||
      (tenureAt(tenures, p.draftYear - 1) === activeTenure &&
        l.players[p.playerId]?.clubId === l.user);
    drafts.set(p.playerId, {
      ...p,
      expected: privateEvidence && p.expected ? [...p.expected] : null,
      observedOverall: privateEvidence ? p.observedOverall : null,
      shortfall: privateEvidence ? p.shortfall : null,
      opportunity: privateEvidence ? p.opportunity.map((o) => ({ ...o })) : [],
    });
  }
  const farm = new Map(
    l.affiliate.past.map((h) => [h.year, h.standings.find((r) => r.clubId === l.user)?.gp ?? 0]),
  );
  const mainGames = completeGames(l.schedule, l.user);
  const farmGames = completeGames(l.affiliate.schedule, l.user);
  for (const p of Object.values(l.players)) {
    const development = developments(l, p, rows, farm, activeTenure);
    if (development) {
      const key = developmentKey(development);
      const earlier = before.get(key);
      if (!earlier || developmentOrder(development, earlier) < 0) before.set(key, development);
    }
    const pick = p.drafted;
    // The June draft belongs to the outgoing appointment, before September camp.
    if (
      !pick ||
      pick.clubId !== clubAt(pick.year - 1) ||
      pick.year <= (tenures?.[0].fromSeason ?? l.config.startYear) ||
      (tenures && l.date < seasonDates(pick.year - 1).draft)
    )
      continue;
    const privateEvidence =
      !tenures || (tenureAt(tenures, pick.year - 1) === activeTenure && p.clubId === l.user);
    drafts.set(p.id, draftMetrics(l, p, drafts.get(p.id), mainGames, farmGames, privateEvidence));
  }
  return {
    ...common,
    ...(tenures && { tenures }),
    seasons: [...rows.values()].sort(seasonOrder),
    development: [...before.values()].sort(developmentOrder),
    draft: [...drafts.values()].sort(draftOrder),
  };
}

function seasonMargin(s: CareerSeason) {
  return s.regular!.pointsPct! - s.leaguePointsPct!;
}

/** Supply the desired careers or filtered snapshots. A saved career is counted once. */
export function aggregateCareer(snapshots: CareerSnapshot[]) {
  const newest = new Map<string, CareerSnapshot>();
  for (const s of snapshots) {
    const kept = newest.get(s.careerId);
    if (!kept || s.date > kept.date) newest.set(s.careerId, s);
  }
  const careers = [...newest.values()];
  const seasons = careers.flatMap((s) => s.seasons).sort(seasonOrder);
  const total = emptyRecord();
  const playoffTotal = { w: 0, l: 0 };
  for (const s of seasons) {
    const r = s.regular;
    if (r) for (const k of ["gp", "w", "l", "otl", "t", "pts"] as const) total[k] += r[k];
    if (s.playoffs) {
      playoffTotal.w += s.playoffs.w;
      playoffTotal.l += s.playoffs.l;
    }
  }
  total.pointsPct = pct(total.pts, total.gp);
  const complete = seasons.filter((s) => s.completed);
  // Compare rates relative to each season's league average, then win share. A true tie prefers
  // the recent season in both lists. Season length and a rule awarding extra OT points do not win a tiebreak.
  const comparable = complete.filter(
    (s) => s.regular?.pointsPct != null && s.leaguePointsPct != null,
  );
  const ordered = comparable.sort(
    (a, b) =>
      seasonMargin(b) - seasonMargin(a) ||
      b.regular!.w / b.regular!.gp - a.regular!.w / a.regular!.gp ||
      seasonOrder(a, b),
  );
  const worst = [...ordered].sort(
    (a, b) =>
      seasonMargin(a) - seasonMargin(b) ||
      a.regular!.w / a.regular!.gp - b.regular!.w / b.regular!.gp ||
      seasonOrder(a, b),
  );
  const development = careers.flatMap((s) => s.development).sort(developmentOrder);
  const picks = careers.flatMap((s) => s.draft);
  const draftSuccess = picks.filter((d) => d.games > 0).sort(draftOrder)[0] ?? null;
  const disappointments = picks
    .filter((d) => (d.shortfall ?? 0) >= 5)
    .sort(
      (a, b) => b.shortfall! - a.shortfall! || a.overallPick - b.overallPick || playerOrder(a, b),
    );
  const gaps: string[] = [];
  if (careers.some((s) => s.tenures === null))
    gaps.push("Club tenure is unavailable for one or more careers.");
  if (
    careers.some(
      (s) => s.seasons.length < Math.max(...s.seasons.map((h) => h.season)) - s.startYear + 1,
    ) ||
    complete.some((s) => !s.regular || s.regular.pointsPct === null || s.leaguePointsPct === null)
  )
    gaps.push("Some seasons lack complete standings for comparison.");
  if (
    complete.some(
      (s) => s.playoffs === null || s.roundsWon === null || s.playoffAppearance === null,
    )
  )
    gaps.push("Some completed seasons have no saved playoff series or game results.");
  if (complete.some((s) => !s.honorsComplete))
    gaps.push("Some awards lack a saved club for the player who won them.");
  if (careers.length && !development.length)
    gaps.push("Development needs recorded camp ratings and games played for the same club.");
  if (careers.length && !picks.some((p) => p.shortfall !== null))
    gaps.push(
      "A draft shortfall needs a saved draft-day estimate and several healthy, documented seasons.",
    );
  return {
    seasons,
    regular: total,
    seasonsManaged: seasons.filter((s) => !!s.regular?.gp || s.playoffAppearance === true).length,
    completedSeasons: complete.length,
    playoffs: playoffTotal,
    playoffAppearances: seasons.filter((s) => s.playoffAppearance === true).length,
    roundsWon: seasons.reduce((n, s) => n + (s.roundsWon ?? 0), 0),
    championships: complete.filter((s) => s.champion).length,
    finals: complete.filter((s) => s.champion || s.runnerUp).length,
    leagueLeaders: complete.filter((s) => s.leagueLeader).length,
    honors: complete.flatMap((s) => s.honors),
    bestSeason: ordered[0] ?? null,
    worstSeason: worst[0] ?? null,
    development: development[0] ?? null,
    draftSuccess,
    draftDisappointment: disappointments[0] ?? null,
    gaps,
  };
}

const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const nullableNumber = (v: unknown) => v === null || numeric(v);
const rate = (v: unknown) => v === null || (typeof v === "number" && v >= 0 && v <= 1);
const date = (v: unknown): v is string =>
  text(v) && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));

/** Validates the local summary before the UI uses it, without loading a career or asset. */
export function isCareerSnapshot(v: unknown): v is CareerSnapshot {
  if (
    !object(v) ||
    !text(v.careerId) ||
    !text(v.clubId) ||
    !text(v.name) ||
    !date(v.date) ||
    !text(v.clubName) ||
    !numeric(v.startYear) ||
    typeof v.commissioner !== "boolean"
  )
    return false;
  const history = v.tenures;
  if (history === null)
    return [v.seasons, v.development, v.draft].every((rows) => Array.isArray(rows) && !rows.length);
  if (
    history !== undefined &&
    (!Array.isArray(history) ||
      !history.length ||
      history.some(
        (t, i) =>
          !object(t) ||
          !text(t.clubId) ||
          !numeric(t.fromSeason) ||
          (i > 0 &&
            (t.fromSeason <= history[i - 1].fromSeason || t.clubId === history[i - 1].clubId)),
      ) ||
      history[0].fromSeason > v.startYear ||
      history.at(-1).clubId !== v.clubId)
  )
    return false;
  const tenures = history as CareerTenure[] | undefined;
  const credited = (clubId: unknown, season: unknown) =>
    numeric(season) && clubId === (tenures ? tenureAt(tenures, season)?.clubId : v.clubId);
  const scope = (s: unknown): s is Record<string, unknown> =>
    object(s) && s.careerId === v.careerId && text(s.clubId);
  const person = (s: unknown): s is Record<string, unknown> =>
    scope(s) && text(s.playerId) && text(s.playerName);
  const playoff = (s: unknown) => object(s) && numeric(s.w) && numeric(s.l);
  const record = (s: unknown) =>
    object(s) && [s.gp, s.w, s.l, s.otl, s.t, s.pts].every(numeric) && rate(s.pointsPct);
  return (
    Array.isArray(v.seasons) &&
    v.seasons.length > 0 &&
    v.seasons.every(
      (s) =>
        scope(s) &&
        text(s.clubName) &&
        credited(s.clubId, s.season) &&
        text(s.era) &&
        Object.hasOwn(overtimes, s.era) &&
        [s.completed, s.honorsComplete, s.champion, s.runnerUp, s.leagueLeader].every(
          (b) => typeof b === "boolean",
        ) &&
        (s.regular === null || record(s.regular)) &&
        (s.playoffs === null || playoff(s.playoffs)) &&
        rate(s.leaguePointsPct) &&
        (s.playoffAppearance === null || typeof s.playoffAppearance === "boolean") &&
        nullableNumber(s.roundsWon) &&
        Array.isArray(s.playoffSeries) &&
        s.playoffSeries.every(
          (p) =>
            object(p) &&
            playoff(p) &&
            numeric(p.round) &&
            text(p.opponentId) &&
            ["won", "lost", "in-progress"].includes(p.result as string),
        ) &&
        Array.isArray(s.honors) &&
        s.honors.every(
          (h) =>
            person(h) &&
            h.clubId === s.clubId &&
            h.season === s.season &&
            text(h.name) &&
            typeof h.value === "string",
        ),
    ) &&
    (!tenures ||
      v.seasons.some((s) => s.clubId === v.clubId && s.season >= tenures.at(-1)!.fromSeason)) &&
    new Set(v.seasons.map((s) => s.season)).size === v.seasons.length &&
    Array.isArray(v.development) &&
    v.development.every(
      (s) =>
        person(s) &&
        numeric(s.fromSeason) &&
        numeric(s.toSeason) &&
        credited(s.clubId, s.fromSeason) &&
        (!tenures ||
          (s.toSeason === s.fromSeason + 1 &&
            tenureAt(tenures, s.fromSeason) === tenureAt(tenures, s.toSeason))) &&
        [s.fromOverall, s.toOverall, s.improvement].every(numeric),
    ) &&
    Array.isArray(v.draft) &&
    v.draft.every(
      (s) =>
        person(s) &&
        numeric(s.draftYear) &&
        credited(s.clubId, s.draftYear - 1) &&
        [s.overallPick, s.games, s.seasons].every(numeric) &&
        (s.expected === null ||
          (Array.isArray(s.expected) && s.expected.length === 2 && s.expected.every(numeric))) &&
        nullableNumber(s.observedOverall) &&
        nullableNumber(s.shortfall) &&
        Array.isArray(s.opportunity) &&
        s.opportunity.length <= 3 &&
        (!tenures ||
          tenureAt(tenures, s.draftYear - 1) === tenures.at(-1) ||
          (s.expected === null &&
            s.observedOverall === null &&
            s.shortfall === null &&
            !s.opportunity.length)) &&
        s.opportunity.every(
          (o) =>
            object(o) &&
            [o.season, o.games, o.teamGames].every(numeric) &&
            typeof o.injury === "boolean",
        ),
    )
  );
}
