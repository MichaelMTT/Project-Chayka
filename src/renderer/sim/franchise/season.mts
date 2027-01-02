import { campus, enrollJuniors } from "./collegePath.mts";
import { closeOffers } from "./offerCooldown.mts";
import { draftInterviewDay } from "./draftInterviews.mts";
import { carryDraftVisits } from "./draftVisits.mts";
import { afterDraft, carryReports, nextIntake } from "./cohorts.mts";
import { championNames } from "./engraving.mts";
import { beforeRecords } from "./recordBook.mts";
import { reviewClubs } from "./clubDirection.mts";
import type { MatchReport, MatchSetup, SimulationEngine } from "../engine/contract.mts";
import {
  affiliateSetup,
  affiliateToday,
  fileAffiliate,
  scheduleAffiliates,
  viewOf,
} from "./affiliate.mts";
import { campHandoff, issueInvitation } from "./jobTransfer.mts";
import { cupDays, cupGames, cupSetup, fileCup, openCup } from "./cup.mts";
import { settleConditions } from "./conditions.mts";
import { calendarGames, isExhibition, regularOpener } from "./preseason.mts";
import { learnTogether, serveSuspensions } from "./condition.mts";
import {
  addDays,
  ageOn,
  dollars,
  draftEntryStarts,
  ageOf,
  available,
  between,
  clamp,
  clubName,
  shortDate,
  clubOf,
  group,
  healthy,
  hit,
  money,
  logMove,
  logPlayers,
  overall,
  pick,
  roll,
  roster,
  tell,
  quality,
  promise,
} from "./core.mts";
import { makePicks, makePlayer, makeSchedule, makeStaff, seasonDates, worth } from "./create.mts";
import {
  exchangeDepth,
  capTrade,
  clubsBuyOut,
  clubsTrade,
  handOver,
  campRank,
  giveChances,
  keepOwn,
  mostDead,
  reachFloor,
  floorSignings,
  floorRecall,
  draftReceiptPlayers,
  retire,
  retirements,
  trimClub,
} from "./clubs.mts";
import { cannotMoveDown, newLists } from "./clauses.mts";
import { reviewAbilities } from "./abilities.mts";
import { judgeScenario } from "./scenarios.mts";
import { clubGame, watchUsage, newBooks, openOffice, payDay, reviewSeason } from "./office.mts";
import { awardsOf } from "./form.mts";
import { develop, reconsider } from "./growth.mts";
import { followTrades, settlePicks } from "./pastTrades.mts";
import { keepPeaks, seasonNotes } from "./peaks.mts";
import { tidyPlans, watchPlans } from "./plans.mts";
import {
  assistantRoster as arrangeRoster,
  rosterAdvice,
  shortText,
  type Step,
  stepsText,
  tend,
} from "./assistant.mts";
import { watchUsageTrust } from "./roleTrust.mts";
import { markRole, settleMorale } from "./morale.mts";
import { whisper } from "./rumors.mts";
import { judgePromises, makePromise, settlePromises, watchPromises } from "./promises.mts";
import { gameRecovery, setback } from "./injuries.mts";
import { backText } from "./medical.mts";
import { capForecast, forecastDay, forecastText, moveCap } from "./salaryCap.mts";
import { repairLines, setupFor } from "./lines.mts";
import {
  asks,
  assignmentSavings,
  buyoutCost,
  buyOut,
  clubsShop,
  entryDeal,
  firstDealAt,
  incomingOffer,
  recallCost,
  type Kind,
  kindOf,
  payroll,
  shortOf,
  spare,
  surplus,
  release,
  restricted,
  settleBids,
  settleWaivers,
  toMinors,
  fullBook,
  reserveListBlock,
  contractLimit,
  sign,
} from "./market.mts";
import { fileGame, points, savePct, standings } from "./records.mts";
import { lastCall, restrictedDay, waiting } from "./restricted.mts";
import { prospectWatch } from "./prospectWatch.mts";
import { classText, classView } from "./draftClass.mts";
import { leagueDraft } from "./postseason.mts";
import { openSeries, playSeries, scheduleSeries } from "./series.mts";
export { homeIce } from "./series.mts";
import { settleLeaders } from "./leaders.mts";
import { writeMocks } from "./mocks.mts";
import { onClock, openDraft, runDraft, scoutDay } from "./scouting.mts";
import { staffCamp, staffDay, staffYears } from "./staffMarket.mts";
import { fileSeason, honour, keepNumbers, seasonLeaders } from "./legacy.mts";
import { keepTotals } from "./totals.mts";
import type { Focus, Game, League, Player, Position, Ratings, Season, Series } from "./types.mts";
import { rated } from "./scale.mts";
import { playWorld } from "./world.mts";

export const gamesOn = (l: League, date: string) => calendarGames(l).filter((g) => g.date === date);
export const userGame = (l: League) =>
  calendarGames(l).find((g) => g.date === l.date && !g.result && [g.home, g.away].includes(l.user));
export const nextUserGame = (l: League) =>
  calendarGames(l).find((g) => !g.result && [g.home, g.away].includes(l.user));

/** Something the user has to settle before the calendar can move. */
export function blocker(l: League): { text: string; page: string } | null {
  if (l.draft && onClock(l))
    return {
      // Before the first pick this must not give away who won the lottery.
      text: !l.draft.made.length
        ? "It is draft day."
        : onClock(l)!.clubId === l.user
          ? "You are on the clock at the draft."
          : "The draft is under way.",
      page: "Draft",
    };
  if (!userGame(l) && !(l.config.nhlRules && l.phase === "Regular season")) return null;
  const cap = payroll(l, l.user);
  if (l.config.nhlRules && cap.contracts > contractLimit)
    return { text: "You have more than 50 contracts. Trade a player.", page: "Contracts" };
  if (l.config.nhlRules && l.phase === "Regular season" && cap.floorShortfall > 0)
    return {
      text: `You are ${dollars(cap.floorShortfall)} below the salary floor. Recall, sign or trade for a player.`,
      page: "Contracts",
    };
  if (!userGame(l)) return null;
  if (spare(l, l.user))
    return {
      text: `Your roster has ${cap.count} players. The limit is ${l.config.roster}. ${rosterAdvice(l)}`,
      page: "Roster",
    };
  if (cap.space < 0) return { text: "You are over the salary cap.", page: "Contracts" };
  if (!repairLines(l, clubOf(l, l.user)).lines)
    return {
      text: `${shortText(l) || "You need 18 skaters and 2 goalies who can play."} Call someone up, or ask the assistant.`,
      page: "Roster",
    };
  return null;
}
export function recordGame(l: League, game: Game, r: MatchReport, setup?: MatchSetup) {
  const { user } = l;
  if (isExhibition(game)) {
    if (
      !l.preseason ||
      l.phase !== "Training camp" ||
      game.date !== l.date ||
      !l.preseason.games.includes(game)
    )
      throw Error("This exhibition is not on today's schedule.");
    fileGame(l, game, r, (days, clubId) => gameRecovery(l, clubId, days), setup, l.preseason.stats);
    if (setup) learnTogether(l, setup);
    reportInjuries(l, r);
    l.engine = r.engine.id;
    return;
  }
  const finishRecords = beforeRecords(l, game, r);
  fileGame(l, game, r, (days, clubId) => gameRecovery(l, clubId, days), setup);
  finishRecords();
  watchUsageTrust(l, game, r);
  clubGame(l, game, r.final.players);
  const thrownOut = new Set(r.suspensions?.map((s) => s.player));
  watchPromises(l, game, r.final.players, setup, thrownOut);
  if (!game.series) watchPlans(l, "club", game, r, setup);
  if (setup) learnTogether(l, setup);
  for (const id of serveSuspensions(l, game, r)) {
    const p = l.players[id],
      s = p.suspension!;
    logPlayers(
      l,
      p,
      "Suspension",
      `${p.name}, ${s.games} game${s.games > 1 ? "s" : ""} for ${s.reason.toLowerCase()}`,
      p.clubId!,
    );
    if (p.clubId === user)
      tell(
        l,
        "Club",
        `${p.name} is suspended`,
        `${s.reason}. Out for ${s.games} game${s.games > 1 ? "s" : ""}.`,
        id,
      );
  }
  reportInjuries(l, r);
  if (game.series) settleSeries(l, game);
  l.engine = r.engine.id;
}
function reportInjuries(l: League, r: MatchReport) {
  const { user } = l;
  for (const x of r.injuries) {
    const p = l.players[x.player];
    if (!l.config.injuries || !p?.injury) continue;
    if (p.clubId === user)
      tell(
        l,
        "Injury",
        `${p.name} is hurt`,
        `${x.description}. Expected back ${backText(l, p)}.`,
        p.id,
      );
  }
}
/** Files a finished AHL game, and moves its series on. `v` is the view, when the caller has one. */
export function recordFarm(
  l: League,
  game: Game,
  r: MatchReport,
  setup?: MatchSetup,
  v = viewOf(l),
) {
  fileAffiliate(l, game, r, setup, v);
  watchUsage(l, game, r.final.players, true);
  watchPlans(l, "minors", game, r, setup);
  if (!game.series) return;
  const { series: s, champion } = playSeries(v, game);
  if (s.winner && s.clubs.includes(l.user))
    tell(
      l,
      "Club",
      s.winner === l.user ? "AHL series won" : "Out of the AHL playoffs",
      `${clubName(clubOf(v, s.winner))} win ${Math.max(...s.wins)}-${Math.min(...s.wins)}.`,
    );
  if (!champion) return;
  l.affiliate.past.unshift({
    ...seasonRecord(v, champion, s),
    leaders: seasonLeaders(v),
    series: l.affiliate.series.map(({ round, clubs, wins }) => ({ round, clubs, wins })),
  });
  tell(
    l,
    "League",
    `${clubName(clubOf(v, champion))} win the AHL`,
    `They beat ${clubName(clubOf(v, l.affiliate.past[0].runnerUp))} in the final.`,
  );
}
/** Files a game the user watched. */
export function recordWatched(
  l: League,
  gameId: string,
  r: MatchReport,
  setup?: MatchSetup,
): League {
  const n = structuredClone(l);
  const farm = n.affiliate.schedule.find((g) => g.id === gameId);
  if (farm) {
    recordFarm(n, farm, r, setup);
    return n;
  }
  const game = calendarGames(n).find((g) => g.id === gameId);
  if (!game) throw Error("That game is not on the schedule.");
  recordGame(n, game, r, setup);
  return n;
}

/** "farm" goes to the next game of the user's affiliate. */
export type Target = "day" | "game" | "farm" | "week" | "month" | "phase";
export async function advance(
  l: League,
  engine: SimulationEngine,
  target: Target,
  progress?: (l: League) => void,
  stopped: () => boolean = () => false,
  played?: Played,
): Promise<{ league: League; note: string }> {
  const n = structuredClone(l);
  if (n.engine && n.engine !== engine.info.id)
    logMove(n, "Engine", `Games now run on ${engine.info.name}`);
  const start = n.date,
    phase = n.phase;
  const end = target === "week" ? addDays(start, 7) : target === "month" ? addDays(start, 30) : "";
  const long = target === "week" || target === "month" || target === "phase",
    helped: Step[] = [];
  const known = new Set(waiting(n).map((x) => x.id));
  let note = "",
    drawn = performance.now();
  for (let i = 0; i < 400; i++) {
    // Over a week or more nobody wants to stop for every injury.
    if (long && userGame(n)) helped.push(...tend(n));
    const stop = blocker(n);
    if (stop) {
      note = stop.text;
      break;
    }
    // Going to the next game must not play today's without the user.
    if (target === "game" && userGame(n)) break;
    if (target === "farm" && affiliateToday(n)) break;
    await playGames(n, engine, played);
    nextDay(n);
    if (n.phase === "Free agency" && addDays(n.date, 1) === seasonDates(n.season).camp) {
      const offered = issueInvitation(n);
      if (offered !== n) {
        n.employment = offered.employment;
        note =
          "A GM offer is waiting in Front Office > Owner. Advance to stay with your current club.";
        n.news.unshift({
          id: Math.max(n.serial, n.news[0]?.id ?? 0) + 1 / 65536,
          date: n.date,
          kind: "Club",
          title: "GM invitation",
          body: note,
        });
        n.news.length = Math.min(n.news.length, 250);
        progress?.(n);
        break;
      }
    }
    progress?.(n);
    // Nobody should lose a player because the calendar ran past the last day.
    const asked = waiting(n).filter((x) => !known.has(x.id));
    note = target === "day" ? "" : [...asked.map((x) => x.text), lastCall(n)].join(" ").trim();
    if (note) break;
    if (
      target === "day" ||
      (phase === "Training camp" && !!n.preseason && n.phase === "Regular season") ||
      (end && n.date >= end) ||
      (target === "phase" && n.phase !== phase) ||
      (target === "game" && userGame(n)) ||
      (target === "farm" && affiliateToday(n)) ||
      stopped()
    )
      break;
    if ((target === "game" || target === "farm") && n.phase !== phase) break;
    // Let the page draw. Timers are slow, so not after every day.
    if (performance.now() - drawn > 60) {
      await new Promise((done) => setTimeout(done));
      drawn = performance.now();
    }
  }
  // The last day can be a game day, and the user should find a roster that can play it.
  if (long && userGame(n)) {
    helped.push(...tend(n));
    if (!note && spare(n, n.user)) note = blocker(n)?.text ?? "";
  }
  return { league: n, note: [stepsText(n, helped), note].filter(Boolean).join(" ") };
}
/** Called for the user's games in both leagues and the world juniors, so the interface can keep what a replay needs. */
export type Played = (
  l: League,
  game: Pick<Game, "id" | "date">,
  setup: MatchSetup,
  report: MatchReport,
) => void;
// Optional career adapter. Resolve private inputs from this simulation day
// after roster preparation, without attaching the league to a worker setup.
export type CalendarEngine = SimulationEngine & {
  resultForLeague?(current: League, setup: MatchSetup): Promise<MatchReport>;
};
export async function playGames(l: League, engine: CalendarEngine, played?: Played) {
  // Nobody plays twice in a day, so the games can run side by side. They are filed in order.
  const today = gamesOn(l, l.date).filter((g) => !g.result);
  // A cap trade may also change another team playing today.
  for (const g of today) for (const id of [g.home, g.away]) if (id !== l.user) fitCap(l, id);
  const setups = today.map((g) => setupFor(l, g));
  const farm = l.affiliate.schedule.filter((g) => g.date === l.date && !g.result),
    view = farm.length ? viewOf(l) : l,
    farmSetups = farm.map((g) => affiliateSetup(l, g, view));
  const cup = cupGames(l),
    cupSetups = cup.map((g) => cupSetup(l, g));
  const result = (setup: MatchSetup) =>
    engine.resultForLeague ? engine.resultForLeague(l, setup) : engine.result(setup);
  const [reports, farmReports, cupReports] = await Promise.all([
    Promise.all(setups.map(result)),
    Promise.all(farmSetups.map(result)),
    Promise.all(cupSetups.map(result)),
  ]);
  farm.forEach((g, i) => {
    recordFarm(l, g, farmReports[i], farmSetups[i], view);
    if ([g.home, g.away].includes(l.user)) played?.(l, g, farmSetups[i], farmReports[i]);
  });
  cup.forEach((g, i) => {
    fileCup(l, g, cupReports[i]);
    played?.(l, g, cupSetups[i], cupReports[i]);
  });
  today.forEach((g, i) => {
    recordGame(l, g, reports[i], setups[i]);
    if ([g.home, g.away].includes(l.user)) played?.(l, g, setups[i], reports[i]);
  });
}
/** A rendered invitation cannot authorize a different save, reload or appointment. */
export function reviewInvitation(shown: League) {
  const id = shown.employment?.offer?.id;
  return (current: League) => {
    if (current !== shown || !id) throw Error("Review the current owner invitation first.");
    return acceptInvitation(current, id);
  };
}
/** Run camp on a private clone. Only publish through the guarded save transaction. */
export function acceptInvitation(l: League, id: string): League {
  const handoff = campHandoff(l, id);
  const n = structuredClone(l);
  nextDay(n, handoff);
  if (n.user === l.user || n.employment?.jobs.appointments.at(-1)?.id !== id)
    throw Error("No handoff occurred.");
  return n;
}
function nextDay(l: League, handoff?: (l: League) => void) {
  followTrades(l);
  const previousDate = l.date;
  l.date = addDays(l.date, 1);
  const dates = seasonDates(l.season);
  const { date } = l;
  for (const p of Object.values(l.players)) {
    if (p.injury && l.phase === "Regular season") p.away = (p.away ?? 0) + 1;
    const more = setback(l, p);
    if (more) {
      p.injury!.until = addDays(p.injury!.until, more);
      p.injury!.slipped = true;
      if (p.clubId === l.user)
        tell(
          l,
          "Injury",
          `${p.name} needs more time`,
          `${p.injury!.description}. Now expected back ${backText(l, p)}.`,
          p.id,
        );
    }
    if (p.injury && p.injury.until <= date) {
      if (p.clubId === l.user)
        tell(
          l,
          "Injury",
          `${p.name} is healthy`,
          `Recovered from: ${p.injury.description.toLowerCase()}.`,
          p.id,
        );
      p.injury = null;
      // Games missed through injury are nobody's fault.
      markRole(l, p, true);
    }
  }
  keepNumbers(l);
  openOffice(l);
  payDay(l);
  if (l.waivers.length)
    settleWaivers(
      l,
      standings(l)
        .map((r) => r.clubId)
        .reverse(),
    );
  if (l.offers.length || l.closedOffers?.length) {
    const cutoff = addDays(date, -7);
    l.closedOffers = closeOffers(
      l,
      l.offers.filter((o) => o.date <= cutoff),
    );
    l.offers = l.offers.filter((o) => o.date > cutoff);
  }
  settleBids(l);
  scoutDay(l);
  draftInterviewDay(l);
  staffDay(l, makeStaff);
  if (date === cupDays(l.season).group[0]) openCup(l);
  playWorld(l, previousDate);
  // One editorial checkpoint. Never reconstruct a missed review with later games.
  if (!l.level && !l.prospectSpotlight && date === l.season + 1 + "-05-15") {
    const story = prospectWatch(l);
    if (story) l.prospectSpotlight = story;
  }
  const share = growthDays(l.season)[date];
  if (share) growthDay(l, share);
  if (date.endsWith("-06-20")) reviewAbilities(l);
  if (new Date(date).getUTCDay() === 1) {
    if (l.phase === "Regular season") judgePromises(l);
    settleLeaders(l);
    settleMorale(l);
    whisper(l);
  }
  if (date === forecastDay(l.season)) {
    const cap = l.config.capGrowth ? capForecast(l) : null;
    if (cap) tell(l, "League", "Salary cap forecast", forecastText(l, cap));
  }
  if (l.phase === "Regular season") {
    if (date <= dates.deadline && roll(l) < (l.block.length ? 0.1 : 0.05)) incomingOffer(l);
    if (roll(l) < 0.25) clubsShop(l, 3);
    clubsTrade(l);
    if (date === dates.deadline && l.config.tradeDeadline)
      tell(l, "League", "Trade deadline", "Trades close at the end of today.");
    if (date >= dates.playoffs && l.schedule.every((g) => g.result)) openPlayoffs(l);
  } else if (l.phase === "Playoffs") scheduleSeries(l);
  affiliateDay(l);
  if (l.phase === "Draft" && date === dates.draft) (l.config.nhlRules ? leagueDraft : openDraft)(l);
  if (writeMocks(l))
    tell(
      l,
      "Scouting",
      "New mock drafts",
      "Who is expected to go where in the first round. Open Scouting & Draft and choose Mock drafts.",
    );
  if (date === addDays(dates.market, -2) && l.phase === "Draft") {
    keepOwn(l);
    giveChances(l);
  }
  if (date === dates.market && l.phase === "Draft") openMarket(l);
  if (l.phase === "Draft") clubsTrade(l);
  if (l.phase === "Free agency") {
    clubsTrade(l);
    // Address a summer award while trading partners still have room.
    restrictedDay(l, (clubId) => fitCap(l, clubId));
    clubsShop(l, date < addDays(dates.market, 10) ? l.clubs.length : 8);
    if (roll(l) < 0.05) incomingOffer(l);
    if (date === dates.camp) openCamp(l, handoff);
  } else if (l.phase === "Training camp" && date === regularOpener(l)) {
    if (l.config.nhlRules)
      for (const c of l.clubs)
        if (c.id !== l.user) {
          fitCap(l, c.id);
          floorSignings(l, c.id);
        }
    l.phase = "Regular season";
    tell(l, "League", "Opening night", `The ${l.season} season starts today.`);
  }
  // A returning player counts again in the last week of an injury. Camp has no
  // games to trigger the usual roster check between cuts and opening night.
  if (l.phase === "Training camp" && l.config.nhlRules)
    for (const { id } of l.clubs) if (id !== l.user && spare(l, id)) upkeep(l, id);
  // Relief for a long injury ends before the player is back, often on a day the club does not play.
  if (
    l.phase === "Regular season" ||
    l.phase === "Playoffs" ||
    (l.phase === "Training camp" && l.config.nhlRules)
  )
    for (const { id } of l.clubs) {
      if (id === l.user) continue;
      const cap = payroll(l, id);
      if (cap.space < 0) fitCap(l, id);
      else if (
        l.config.nhlRules &&
        !l.level &&
        l.phase === "Regular season" &&
        cap.floorShortfall &&
        date < dates.deadline
      ) {
        // Clearance can lower payroll a day after a valid opening roster.
        // Resolve existing loans first, then use the ordinary market only
        // after this club's pending claims or assignments have settled.
        if (
          (!floorRecall(l, id) || payroll(l, id).floorShortfall > 0) &&
          !l.waivers.some((w) => w.clubId === id || w.claims.includes(id))
        )
          floorSignings(l, id);
      }
    }
  tidyPlans(l, date === dates.camp && l.phase === "Training camp");
}

// Playoffs
export function openPlayoffs(l: League) {
  l.phase = "Playoffs";
  openSeries(l);
  settleConditions(l, "playoffs");
  settlePromises(l);
  const mine = l.series.find((s) => s.clubs.includes(l.user));
  tell(
    l,
    "League",
    "The playoffs are set",
    mine
      ? `You play ${clubName(
          clubOf(
            l,
            mine.clubs.find((c) => c !== l.user)!,
          ),
        )} in round 1.`
      : "Your season is over.",
  );
  scheduleSeries(l);
}
/** The AHL playoffs start with the NHL's and go on by themselves until somebody has won them. */
function affiliateDay(l: League) {
  const farm = l.affiliate;
  if (!farm.schedule.length || farm.past[0]?.year === l.season) return;
  if (!farm.series.length) {
    if (
      !["Regular season", "Playoffs"].includes(l.phase) ||
      l.date < seasonDates(l.season).playoffs ||
      farm.schedule.some((g) => !g.result)
    )
      return;
    const v = viewOf(l);
    openSeries(v);
    const mine = farm.series.find((s) => s.clubs.includes(l.user));
    tell(
      l,
      "Club",
      "The AHL playoffs are set",
      mine
        ? `${clubName(clubOf(v, l.user))} play ${clubName(
            clubOf(
              v,
              mine.clubs.find((c) => c !== l.user)!,
            ),
          )} in round 1.`
        : `${clubName(clubOf(v, l.user))} did not get in.`,
    );
  }
  scheduleSeries(viewOf(l));
}
export const roundName = (l: League, round: number) => {
  const total = Math.log2(l.config.playoffClubs);
  return round === total ? "Final" : round === total - 1 ? "Conference finals" : "Round " + round;
};
/** What a game belongs to. One already played may be from before the phase the career is in. */
export function stageOf(l: League, g: Game) {
  if (isExhibition(g)) return "Preseason";
  if (l.phase === "Training camp" && l.preseason) return "Regular season";
  const s = l.series.find((x) => x.id === g.series);
  return s ? roundName(l, s.round) : g.result ? "Regular season" : l.phase;
}
/** Statistics to show for a club: the playoffs once it has played there, or else the season. */
export const linesNow = (l: League, clubId: string) =>
  l.phase === "Playoffs" &&
  l.schedule.some((g) => g.series && g.result && [g.home, g.away].includes(clubId))
    ? l.playoffStats
    : l.stats;
function settleSeries(l: League, game: Game) {
  const { series: s, champion } = playSeries(l, game);
  if (s.winner && s.clubs.includes(l.user))
    tell(
      l,
      "Club",
      s.winner === l.user ? "Series won" : "Out of the playoffs",
      `${clubName(clubOf(l, s.winner))} win ${Math.max(...s.wins)}-${Math.min(...s.wins)}.`,
    );
  if (champion) closeSeason(l, champion, s);
}
export type AwardRace = {
  name: string;
  /** What decides it */
  name2: string;
  /** Best first. `score` decides the order, and `value` is what the page shows. */
  list: { playerId: string; score: number; value: string }[];
};
/** Everyone in the running for each award as things are. The playoff award needs a champion. */
export function awardRaces(l: League, champion?: string, provisionalGoalies = false): AwardRace[] {
  const table = standings(l);
  const lines = Object.entries(l.stats).map(([id, s]) => ({ p: l.players[id], s }));
  type Entry = (typeof lines)[number];
  const race = (
    name: string,
    name2: string,
    list: Entry[],
    score: (x: Entry) => number,
    show: (x: Entry) => string,
  ): AwardRace => ({
    name,
    name2,
    list: list
      .map((x) => ({ playerId: x.p.id, score: score(x), value: show(x) }))
      .sort((a, b) => b.score - a.score),
  });
  const pointsText = (x: Entry) => points(x.s) + (points(x.s) === 1 ? " point" : " points");
  const skaters = lines.filter((x) => x.p.position !== "G");
  const enough = l.config.games * 0.4;
  const goalies = lines.flatMap(({ p, s }) => {
    if (p.position !== "G" || s.gp < 1 || (!provisionalGoalies && s.gp < enough)) return [];
    const score = savePct(s);
    if (score === null) return [];
    const value = score.toFixed(3).replace(/^0/, "");
    return [{ playerId: p.id, score, value: s.gp < enough ? value + " provisional" : value }];
  });
  const rankOf = (id: string | null) => {
    const at = table.findIndex((r) => r.clubId === id);
    return at < 0 ? table.length : at;
  };
  return [
    race("Scoring champion", "points", skaters, (x) => points(x.s), pointsText),
    race(
      "Top goal scorer",
      "goals",
      skaters,
      (x) => x.s.g,
      (x) => x.s.g + (x.s.g === 1 ? " goal" : " goals"),
    ),
    race(
      "Top defenseman",
      "points by a defenseman",
      skaters.filter((x) => group(x.p.position) === "D"),
      (x) => points(x.s),
      pointsText,
    ),
    {
      name: "Top goalie",
      name2: "save percentage",
      list: goalies.sort((a, b) => b.score - a.score),
    },
    race(
      "Top rookie",
      l.level === "AHL" || !l.config.nhlRules ? "points, first season" : "points by a rookie",
      skaters.filter(({ p }) => rookieEligible(l, p)),
      (x) => points(x.s),
      pointsText,
    ),
    // Points, with more weight for doing it on a good club
    race(
      "Most valuable player",
      "points for a leading club",
      skaters,
      (x) => points(x.s) * (1.25 - rankOf(x.p.clubId) / l.clubs.length / 2),
      pointsText,
    ),
    race(
      "Playoff MVP",
      "playoff points for the champions, then goals, then player ID",
      Object.entries(l.playoffStats)
        .map(([id, s]) => ({ p: l.players[id], s }))
        // A later roster move cannot transfer a playoff line to the new club.
        .filter(
          (x) => champion && x.s.clubId === champion && x.p && x.p.position !== "G" && x.s.gp > 0,
        )
        // The stable points sort in race preserves this order on ties, even after a save
        // round trip. Compare IDs directly so the result never depends on the locale.
        .sort((a, b) => b.s.g - a.s.g || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0)),
      (x) => points(x.s),
      pointsText,
    ),
  ];
}
/** NHL regular-season appearances, separate from playoffs and affiliate statistics. */
function rookieEligible(l: League, p: Player) {
  const age = ageOn(p.birth, `${l.season}-09-15`);
  const draftedHere = p.drafted !== null && p.drafted.year > l.config.startYear;
  if (l.level === "AHL" || !l.config.nhlRules) {
    const known = l.level === "AHL" || !p.real || p.openingRookie === l.season || draftedHere;
    return known && age <= 22 && !p.career.some((line) => line.gp > 0);
  }
  if (age >= 26 || (p.estimatedBirth && p.openingRookie !== l.season)) return false;

  const gamesBySeason = new Map<number, number>();
  for (const line of p.career) {
    if (line.playoffs || line.season >= l.season) continue;
    gamesBySeason.set(line.season, (gamesBySeason.get(line.season) ?? 0) + line.gp);
  }
  const games = [...gamesBySeason.values()];
  const seasonsWithSix = games.filter((gp) => gp >= 6).length;
  if (games.some((gp) => gp > 25) || seasonsWithSix >= 2) return false;

  if (!p.real || draftedHere) return true;
  const verifiedSeason = p.openingRookie;
  if (verifiedSeason === undefined || verifiedSeason > l.season) return false;
  // The opening flag may hide one prior season of 6–25 games. Another season of at least six
  // games since that flag makes eligibility uncertain without the original season lines.
  return ![...gamesBySeason].some(([season, gp]) => season >= verifiedSeason && gp >= 6);
}
/** Who gets the awards as things are */
export const awardsNow = (l: League, champion?: string) =>
  awardRaces(l, champion).flatMap(({ name, name2, list: [top] }) =>
    top ? [{ name, name2, playerId: top.playerId, value: top.value }] : [],
  );
/** A finished season for the history, of the NHL or of the view of the AHL */
function seasonRecord(l: League, champion: string, final: Series): Season {
  const table = standings(l);
  return {
    year: l.season,
    champion,
    names: championNames(l, l.season, champion),
    runnerUp: final.clubs.find((c) => c !== champion)!,
    best: { clubId: table[0].clubId, pts: table[0].pts },
    awards: awardsNow(l, champion),
    standings: table.map(({ clubId, gp, w, l: lost, otl, t, pts, gf, ga }) => ({
      clubId,
      gp,
      w,
      l: lost,
      otl,
      ...(t !== undefined && { t }),
      pts,
      gf,
      ga,
    })),
  };
}
function closeSeason(l: League, champion: string, final: Series) {
  settleConditions(l, "season");
  reviewSeason(l, champion);
  judgeScenario(l, champion);
  l.phase = "Draft";
  l.history.unshift(seasonRecord(l, champion, final));
  reviewClubs(l);
  tell(
    l,
    "League",
    `${clubName(clubOf(l, champion))} are champions`,
    `They beat ${clubName(clubOf(l, l.history[0].runnerUp))} in the final.`,
  );
  if (l.config.nhlRules)
    for (const p of Object.values(l.players)) {
      const deal = p.firstDeal;
      if (deal && deal.age < 20 && (l.stats[p.id]?.gp ?? 0) + (l.playoffStats[p.id]?.gp ?? 0) >= 11)
        deal.eleven ??= l.season;
    }
  fileSeason(l);
  // Winning lifts everyone in the room, and an award lifts the player who gets it.
  for (const p of Object.values(l.players)) {
    if (!p.clubId || p.status === "retired") continue;
    const lift = (p.clubId === champion ? 10 : 0) + (awardsOf(l, p.id, 1).length ? 10 : 0);
    if (lift) p.morale = Math.min(100, (p.morale ?? 60) + lift);
  }
  raiseCap(l);
}

// Summer
function pruneDraftViews(l: League) {
  // A player who retires without a record can leave the career entirely.
  for (const id of Object.keys(l.scouting.drafted ?? {}))
    if (!l.players[id]) delete l.scouting.drafted![id];
}

/** The contract is over, and with it a wish to be traded. */
function setFree(l: League, p: Player) {
  if (p.clubId) {
    const rights = p.status === "rights";
    logPlayers(
      l,
      p,
      rights ? "Rights expiry" : "Contract expiry",
      `${p.name}, ${rights ? "signing rights expired" : "contract expired"}`,
      p.clubId,
    );
  }
  release(p);
  delete p.request;
}
function openMarket(l: League) {
  // A draft nobody finished is completed by the assistant.
  if (l.draft && onClock(l)) Object.assign(l, runDraft(l, true));
  l.phase = "Free agency";
  // With no confirmed term, simulate a season at the affiliate and revisit in July.
  for (const p of Object.values(l.players))
    if (p.ahlDeal && (p.ahlDeal.through ?? l.season) <= l.season) {
      delete p.ahlDeal;
      p.status = "free";
    }
  afterDraft(l);
  carryDraftVisits(l);
  settlePicks(l);
  l.draft = null;
  clubsBuyOut(l);

  l.picks = l.picks.filter((k) => k.year > l.season + 1);
  // Issue the next class when the draft closes, before summer offers use those assets.
  if (l.config.draftHorizon) {
    const held = new Set(l.picks.map((k) => k.id));
    for (const k of makePicks(l, l.season + 1 + l.config.draftHorizon))
      if (!held.has(k.id)) l.picks.push(k);
  }
  l.dead.forEach((d) => d.years--);
  l.dead = l.dead.filter((d) => d.years > 0);
  const left: string[] = [];
  for (const p of Object.values(l.players)) {
    if (draftEntryStarts(p, l.season + 1)) {
      // An older save made between the draft and July recorded the outgoing season.
      if (p.firstDeal?.season === l.season) p.firstDeal = firstDealAt(p, l.season + 1);
      continue;
    }
    if (p.contract?.retained) {
      p.contract.retained.forEach((r) => r.years--);
      p.contract.retained = p.contract.retained.filter((r) => r.years > 0);
      if (!p.contract.retained.length) delete p.contract.retained;
    }
    if (!p.contract || --p.contract.years > 0) continue;
    if (p.contract.next) {
      // The extension takes over. Whatever former clubs paid ended with the old deal.
      const { promise: vow, ...deal } = p.contract.next;
      p.contract = { ...deal, entry: false };
      if (vow) makePromise(l, p, vow);
      p.contract.salary = Math.max(l.config.minimum, p.contract.salary);
      continue;
    }
    if (p.clubId === l.user) left.push(p.name);
    if (restricted(l, p) && (p.clubId === l.user || quality(p) >= rated.replacement))
      Object.assign(p, { status: "rights", contract: null });
    else setFree(l, p);
  }
  retirements(l);
  pruneDraftViews(l);
  for (const id of Object.keys(l.scouting.views ?? {}))
    if (!l.players[id]) delete l.scouting.views![id];
  honour(l);
  newLists(l);
  tell(
    l,
    "Contract",
    "Free agency is open",
    left.length
      ? `Your expired contracts: ${left.join(", ")}. You keep the rights to players under 27 until camp.`
      : "None of your contracts expired.",
  );
  staffYears(l);
}
function openCamp(l: League, handoff?: (l: League) => void) {
  // Judged on the season just played, so before its statistics are filed away.
  const notes = seasonNotes(l);
  reconsider(l);
  for (const p of Object.values(l.players)) delete p.away;
  for (const book of [l.stats, l.playoffStats])
    for (const [id, line] of Object.entries(book)) l.players[id]?.career.push(line);
  for (const book of [l.affiliate.stats, l.affiliate.playoffStats])
    for (const [id, line] of Object.entries(book))
      if (l.players[id]) (l.players[id].minors ??= []).push(line);
  delete l.preseason;
  l.stats = {};
  l.playoffStats = {};
  l.series = [];
  l.season++;
  delete l.prospectSpotlight;
  l.phase = "Training camp";
  if (l.realCompetitions) l.regionalDepthFrom ??= l.season;
  enrollJuniors(l);
  l.hearings = [];
  l.sheets = [];
  l.talks = {};
  const linked = draftReceiptPlayers(l);
  for (const p of Object.values(l.players)) {
    const age = ageOf(l, p),
      ovr = quality(p);
    delete p.abroad;
    if (p.status === "rights" && (!entryDeal(p) || age >= 22)) setFree(l, p);
    // Nobody signed them over the summer, so older players and those short of the level stop.
    const done =
      p.status === "free" &&
      ((age > 32 && roll(l) < 0.55) ||
        (age > 24 && ovr < 70) ||
        (age > 20 && promise(p) < 70) ||
        (age > 27 && ovr < 74 && roll(l) < 0.4));
    if (done && !campus(l, p)) {
      if (p.drafted?.clubId === l.user || ovr >= rated.good)
        tell(l, "League", `${p.name} retires`, `Aged ${age}, without a contract.`, p.id);
      retire(l, p, linked);
    } else if (p.status !== "retired" && p.status !== "pool")
      p.growth.push({ season: l.season, overall: overall(p) });
    // The last season is filed by now, so nothing more is added.
    keepTotals(p);
  }
  keepPeaks(l, notes);
  handoff?.(l);
  if (!l.config.draftHorizon) l.picks.push(...makePicks(l, l.season + 3));
  carryReports(l);
  carryDraftVisits(l);
  delete l.scouting.mocks;
  pruneDraftViews(l);
  nextIntake(l);
  const view = classView(l);
  if (view) tell(l, "Scouting", `The ${l.season + 1} draft class`, classText(view));
  l.schedule = makeSchedule(
    l,
    l.clubs.map((c) => c.id),
    l.config.games,
    l.season,
  );
  scheduleAffiliates(l);
  for (const club of l.clubs) {
    if (club.id === l.user) continue;
    trimClub(l, club.id);
    camp(l, club.id);
    club.lines = null;
    if (l.config.nhlRules && l.config.clubIdentity) continue;
    const rank = l.history[0].standings.findIndex((r) => r.clubId === club.id) / l.clubs.length;
    club.plan = rank < 0.3 ? "Contending" : rank > 0.75 ? "Rebuilding" : "Building";
  }
  // Also handle careers saved mid-summer before the end-of-playoffs review existed.
  reviewClubs(l);
  reachFloor(l);
  // Camp cuts leave good players without a club, and several clubs with room.
  clubsShop(l, l.clubs.length * 2);
  newBooks(l);
  staffCamp(l, makeStaff);
  tell(l, "League", "Training camp", "Set your roster and lines before opening night.");
}

const wanted = { G: 2, D: 7, C: 5, W: 9 } as const;
function camp(l: League, clubId: string) {
  const own = Object.values(l.players).filter((p) => p.clubId === clubId && p.contract);
  for (const kind of ["G", "D", "C", "W"] as const) {
    const list = own
      .filter((p) => group(p.position) === kind)
      .sort((a, b) => campRank(l, b) - campRank(l, a));
    list.forEach((p, i) => {
      if (i < wanted[kind]) p.status = "club";
      else if (!l.config.nhlRules) p.status = "minors";
      else if (p.status === "club" && available(l, p) && !cannotMoveDown(l, p)) toMinors(l, p);
    });
  }
  if (l.config.nhlRules) {
    // Cover pending camp cuts now. Daily compliance checks include their full charges.
    if (!l.waivers.some((w) => w.clubId === clubId)) fitCap(l, clubId);
    else upkeep(l, clubId);
    return;
  }
  fitCap(l, clubId, (p) => {
    // Another club with room takes a useful player over. Only the rest are bought out.
    if (handOver(l, p)) return;
    // A buyout costs cap for twice the years, so a club with many of them gives players away.
    if (payroll(l, clubId).dead > l.config.cap * mostDead) waive(l, p);
    else if (hit(p) > l.config.minimum * 2) buyOut(l, p);
    else {
      logPlayers(l, p, "Release", `${p.name}, released at training camp`, clubId);
      release(p);
    }
  });
}
/**
 * Sheds the worst deals until the club is under the cap and can still dress a team. A star goes only
 * when nobody else is left, because no club gives one away for being a little too expensive.
 */
export function fitCap(l: League, clubId: string, shed?: (p: Player) => void) {
  upkeep(l, clubId);
  for (let i = 0; i < 20 && payroll(l, clubId).space < 0; i++) {
    // Someone on the minimum saves nothing, because his replacement costs as much.
    const candidates = roster(l, clubId)
      .filter(
        (p) =>
          healthy(l, p) &&
          (!l.config.nhlRules || available(l, p)) &&
          hit(p) > l.config.minimum &&
          !cannotMoveDown(l, p),
      )
      .sort(
        (a, b) =>
          Number(quality(a) >= rated.leading) - Number(quality(b) >= rated.leading) ||
          hit(b) - worth(quality(b), l.config) - (hit(a) - worth(quality(a), l.config)),
      );
    const worst = candidates[0];
    if (!worst) return;
    if (!shed && l.config.nhlRules) {
      if (!freeCapRoom(l, clubId, candidates)) return;
    } else {
      const pending = l.waivers.length;
      if (shed) shed(worst);
      else waive(l, worst);
      if (l.waivers.length > pending) {
        // A waiver frees a roster spot immediately, but no cap space until settlement.
        upkeep(l, clubId);
        return;
      }
    }
    upkeep(l, clubId);
  }
}
/** Only act on immediate savings. A pending waiver is neither salary relief nor a dressed skater. */
function freeCapRoom(l: League, clubId: string, candidates: Player[]) {
  const ready = roster(l, clubId).filter((p) => available(l, p));
  const replacement = (p: Player) => (shortOf(ready.filter((q) => q !== p)) ? l.config.minimum : 0);
  const assignment = candidates.find(
    (p) => quality(p) < rated.leading && assignmentSavings(l, p) > replacement(p),
  );
  if (assignment) {
    toMinors(l, assignment);
    return true;
  }
  const open =
    l.phase !== "Playoffs" &&
    !(
      l.phase === "Regular season" &&
      l.config.tradeDeadline &&
      l.date > seasonDates(l.season).deadline
    );
  const depth = candidates.filter((p) => quality(p) < rated.leading);
  if (open) {
    if (capTrade(l, clubId, depth)) return true;
    const leaders = candidates.filter((p) => quality(p) >= rated.leading);
    if (capTrade(l, clubId, leaders)) return true;
  }
  // The simulation has no buyout window. As a last resort only, buy out a
  // non-leading player under the same rules as the GM if the real
  // remaining charge plus a replacement costs less than keeping the player.
  const bad = depth
    .filter((p) => hit(p) > buyoutCost(p).amount + replacement(p))
    .sort((a, b) => hit(b) - hit(a))[0];
  if (!bad) return false;
  buyOut(l, bad);
  return true;
}
/** NHL assignments go through the same claim window as a manual send-down. */
export function waive(l: League, p: Player) {
  if (l.config.nhlRules) return toMinors(l, p);
  const from = p.clubId!;
  const to = l.clubs
    .filter((c) => c.id !== from && c.id !== l.user)
    .map((c) => ({ id: c.id, ...payroll(l, c.id) }))
    .filter(
      (c) =>
        (!l.config.nhlRules || c.contracts < contractLimit) &&
        c.space >= hit(p) &&
        c.count < l.config.roster,
    )
    .sort((a, b) => b.space - a.space)[0];
  if (!to) {
    if (l.config.nhlRules) toMinors(l, p);
    else {
      logPlayers(l, p, "Release", `${p.name}, released after going unclaimed`, from);
      release(p);
    }
    return;
  }
  p.clubId = to.id;
  p.status = "club";
  logPlayers(
    l,
    p,
    "Waiver claim",
    `${p.name} claimed by ${clubName(clubOf(l, to.id))}`,
    from,
    to.id,
  );
}
/** Keeps a club of the computer able to dress a team: recalls, minimum-salary signings and cuts. */
export function upkeep(l: League, clubId: string) {
  const ready = () => roster(l, clubId).filter((p) => available(l, p));
  for (let i = 0; i < 24; i++) {
    const kind = shortOf(ready());
    if (!kind) break;
    const { space } = payroll(l, clubId);
    const up = roster(l, clubId, "minors")
      .filter(
        (p) =>
          plays(p, kind) &&
          available(l, p) &&
          recallCost(l, p) <= Math.max(space, l.config.minimum),
      )
      .sort((a, b) => quality(b) - quality(a))[0];
    if (up) {
      up.status = "club";
      logPlayers(l, up, "Recall", `${up.name} recalled`, clubId);
    } else if (fullBook(l, clubId) || reserveListBlock(l, payroll(l, clubId))) {
      if (!exchangeDepth(l, clubId, (p) => plays(p, kind))) break;
    } else signSomeone(l, clubId, kind);
  }
  for (let i = 0; i < 12 && payroll(l, clubId).count > l.config.roster; i++) {
    const cut = surplus(ready())
      .filter((p) => !cannotMoveDown(l, p))
      .at(-1);
    if (!cut) break;
    // Article 16.4(a) lifts the active roster limit at the deadline.
    // Do not force an optional loan that jeopardizes the payroll floor.
    if (
      l.config.nhlRules &&
      l.phase === "Regular season" &&
      l.date >= seasonDates(l.season).deadline
    ) {
      const cap = payroll(l, clubId);
      if (cap.used + cap.relief - hit(cut) < l.config.floor) break;
    }
    if (l.config.nhlRules) toMinors(l, cut);
    else cut.status = "minors";
  }
}
const plays = (p: Player, kind: Kind) => (kind === "C" ? p.position === "C" : kindOf(p) === kind);
/** Fills an emergency vacancy within the budget or brings in someone from a lower league. */
export function signSomeone(
  l: League,
  clubId: string,
  kind: Kind,
  not = new Set<string>(),
  contractType?: "one-way",
) {
  if (fullBook(l, clubId))
    throw Error("Move a contract before signing another player. The limit is 50.");
  const blocked = reserveListBlock(l, payroll(l, clubId));
  if (blocked) throw Error(blocked);
  // A reviewed emergency contract is explicitly for the minimum. Do not
  // spend the rest of the GM's budget on the first missing position.
  const budget =
    contractType === "one-way"
      ? l.config.minimum
      : Math.max(l.config.minimum, payroll(l, clubId).space);
  const emergencySalary = (p: Player) =>
    quality(p) < rated.regular ? l.config.minimum : asks(l, p, clubId).salary;
  let free = Object.values(l.players)
    .filter(
      (p) =>
        p.status === "free" &&
        !entryDeal(p, l) &&
        plays(p, kind) &&
        available(l, p) &&
        ageOf(l, p) >= 19 &&
        !not.has(p.id),
    )
    .sort((a, b) => quality(b) - quality(a))
    .find((p) => emergencySalary(p) <= budget);
  if (!free) {
    const position = { G: "G", D: pick(l, ["LD", "RD"]), C: "C", F: pick(l, ["LW", "RW"]) }[kind];
    free = makePlayer(l, position as Position, between(l, 60, 66), between(l, 22, 29), l.date);
    l.players[free.id] = free;
  }
  sign(l, free, clubId, {
    salary: emergencySalary(free),
    years: 1,
    ...(contractType === "one-way" && { twoWay: false }),
  });
  return free;
}
/** Headless careers delegate the GM's spending decision. Interactive play stops for it. */
export function assistantRoster(l: League) {
  const next = arrangeRoster(l);
  if (next.phase === "Regular season") floorSignings(next, next.user);
  return next;
}

// Development
export { coaching, develop } from "./growth.mts";
/**
 * Growth comes in five steps, on the days and in roughly the shares jsim19 saw in NHL 27
 * (docs/sim-events.md). How much a player changes in a year is Project Chayka's own rule.
 */
export const growthDays = (season: number): Record<string, number> => {
  const dates = seasonDates(season);
  return {
    [`${season + 1}-01-01`]: 0.1,
    [`${season + 1}-03-01`]: 0.2,
    [dates.playoffs]: 0.05,
    [`${season + 1}-06-20`]: 0.1,
    [dates.camp]: 0.55,
  };
};
function growthDay(l: League, share: number) {
  const mine = Object.values(l.players).filter(
    (p) => p.clubId === l.user && ["club", "minors"].includes(p.status),
  );
  const before = new Map(mine.map((p) => [p.id, overall(p)]));
  develop(l, share * 12);
  const moved = mine
    .map((p) => ({ p, by: overall(p) - before.get(p.id)! }))
    .filter((x) => x.by)
    .sort((a, b) => b.by - a.by);
  const list = (some: typeof moved) =>
    some.map(({ p, by }) => `${p.name} ${by > 0 ? "+" : ""}${by}`).join(", ");
  const up = moved.filter((x) => x.by > 0).slice(0, 5),
    down = moved.filter((x) => x.by < 0).reverse();
  if (moved.length)
    tell(
      l,
      "Club",
      "Player development",
      [
        up.length ? `Improved most: ${list(up)}.` : "",
        down.length ? `Slipped most: ${list(down.slice(0, 5))}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
}
/** The new cap is set once the playoffs are over. Deals under the new minimum are raised to it. */
export function raiseCap(l: League) {
  const c = l.config,
    text = moveCap(l);
  if (!text) return;
  for (const p of Object.values(l.players))
    if (p.contract && p.contract.salary < c.minimum) p.contract.salary = c.minimum;
  tell(l, "League", "New salary cap", text);
}
