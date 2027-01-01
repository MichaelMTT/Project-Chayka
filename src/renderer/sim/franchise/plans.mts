import type { Lines, MatchReport, MatchSetup, Side, TimedCommand } from "../engine/contract.mts";
import {
  ageOf,
  available,
  clamp,
  clubOf,
  group,
  healthy,
  overall,
  roster,
  shortDate,
  tell,
} from "./core.mts";
import { recallHelpsDevelopment } from "./advice.mts";
import { cannotMoveDown } from "./clauses.mts";
import { seasonDates } from "./create.mts";
import { starterShare } from "./goalies.mts";
import { affiliateTeaches, JUDGED, minutesTeach, startsTeach } from "./growth.mts";
import { iceRows } from "./iceTime.mts";
import { repairLines } from "./lines.mts";
import { leadership } from "./leaders.mts";
import { recallCost, needsWaivers, payroll } from "./market.mts";
import {
  activeMentor,
  assignedMentor,
  mentorGames,
  watchMentor,
  type MentorPractice,
} from "./mentors.mts";
import { moraleOf } from "./morale.mts";
import { projections } from "./projections.mts";
import { growthDays } from "./season.mts";
import {
  focuses,
  type Confidence,
  type Focus,
  type Game,
  type League,
  type Player,
  type Position,
} from "./types.mts";

const leagues = ["club", "minors"] as const;
export type PlanLeague = (typeof leagues)[number];
export const planLeague: Record<PlanLeague, string> = { club: "Main club", minors: "Affiliate" };
export const planStarts = [0.25, 0.4, 0.5, 0.65] as const;
export const planMinutes = (p: Player) => [8, group(p.position) === "D" ? 26 : 22] as const;
export const planGames = 10;
export const learningGames = 40;
const forwardSlots = ["LW", "C", "RW"] as const;
const defenceSlots = ["LD", "RD"] as const;
const secondSlots = (p: Player) =>
  (p.position === "G" ? [] : group(p.position) === "D" ? defenceSlots : forwardSlots).filter(
    (slot) => slot !== p.position,
  );
export const learningChoices = (p: Player) => (p.alternate ? [] : secondSlots(p));
const verdicts = [
  "On plan",
  "In the other league",
  "Sat out too often",
  "Short on starts",
  "Short on minutes",
] as const;
type Verdict = (typeof verdicts)[number];
type Terms = { where: PlanLeague; target?: number };
type Learning = { slot: Position; games: number };
type Options = { learning?: Position | null; mentor?: string | null };

export function planEdits(p: Player, { learning, mentor }: Options): Options {
  return {
    ...(learning !== undefined && learningChoices(p).length > 0 && { learning }),
    ...(mentor !== undefined && { mentor }),
  };
}

type Estimate = [low: number, high: number, confidence: Confidence];
// For a goalie, null means a healthy scratch and false means dressed as backup.
type Entry = [league: PlanLeague, minutesOrStart: number | boolean | null];
type Usage = { there: number; played: number; sat: number; minutes: number };
type Review = Terms &
  Usage & {
    date: string;
    verdict: Verdict;
    overall: number;
    morale: number;
    nextGrowth: string | null;
    estimate: Estimate | null;
    advice: Advice;
    learning?: Learning;
  };
export type Plan = Terms & {
  clubId: string;
  season: number;
  date: string;
  overall: number;
  morale: number;
  estimate: Estimate | null;
  log: Entry[];
  last?: Review;
  learning?: Learning;
  mentor?: string;
  mentorPractice?: MentorPractice;
};

const atClub = (l: League, p: Player) =>
  p.clubId === l.user && (p.status === "club" || p.status === "minors");
export const canPlan = (l: League, p: Player) => atClub(l, p) && ageOf(l, p) <= JUDGED;
/** A birthday during the season takes effect at camp. Ownership changes take effect on read. */
export const planOf = (l: League, p: Player) =>
  atClub(l, p) && p.plan?.clubId === l.user ? p.plan : undefined;

const playerKind = (p: Player) => {
  const kind = group(p.position);
  return kind === "W" || kind === "C" ? "F" : kind;
};

export function mentorChoices(l: League, p: Player) {
  if ((!canPlan(l, p) && !planOf(l, p)) || p.status !== "club") return [];
  const taken = new Set(
    Object.values(l.players)
      .filter((q) => q.id !== p.id)
      .map((q) => planOf(l, q)?.mentor),
  );
  const team = roster(l, l.user).sort((a, b) => overall(b) - overall(a));
  return team
    .filter(
      (q) =>
        q.id !== p.id && playerKind(q) === playerKind(p) && ageOf(l, q) >= 28 && !taken.has(q.id),
    )
    .map((player) => ({ player, leadership: leadership(l, player, team) }))
    .filter((q) => q.leadership.word !== "Modest")
    .sort(
      (a, b) => b.leadership.score - a.leadership.score || a.player.id.localeCompare(b.player.id),
    );
}

function baseline(l: League, p: Player) {
  const camp = l.scouting.peaks?.[p.id]?.at(-1);
  const estimate: Estimate | null =
    camp?.[0] === l.season ? [camp[1], camp[2], camp[3]] : currentEstimate(l, p);
  return { season: l.season, date: l.date, overall: overall(p), morale: moraleOf(p), estimate };
}

function currentEstimate(l: League, p: Player): Estimate | null {
  // For players without a camp report, freeze the visible staff projection when the plan is set.
  const { range, confidence } = projections(l)(p);
  return confidence ? [...range, confidence] : null;
}

export function tidyPlans(l: League, camp = false) {
  for (const p of Object.values(l.players)) {
    if (!p.plan) continue;
    if (!planOf(l, p) || (camp && !canPlan(l, p))) delete p.plan;
    else {
      if (p.plan.mentor !== undefined && !assignedMentor(l, p.plan.mentor)) {
        delete p.plan.mentor;
        delete p.plan.mentorPractice;
      }
      if (camp) Object.assign(p.plan, baseline(l, p), { log: [] });
    }
  }
}

const validWhere = (v: unknown): v is PlanLeague => v === "club" || v === "minors";
const int = (v: unknown, low: number, high: number): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= low && v <= high;
const minuteValue = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100;
function validTarget(p: Player, where: PlanLeague, target: unknown) {
  if (where === "minors") return target === undefined;
  return p.position === "G" ? planStarts.some((v) => v === target) : int(target, ...planMinutes(p));
}

export function savePlan(
  l: League,
  id: string,
  terms: Terms,
  focus?: Focus,
  options: Options = {},
): League {
  const p = l.players[id];
  const old = p && planOf(l, p);
  if (!p || (!old && !canPlan(l, p))) throw Error("This player can't have a development plan.");
  if (!validWhere(terms.where) || !validTarget(p, terms.where, terms.target))
    throw Error("Choose a league and a target for this player.");
  if (
    focus !== undefined &&
    (p.position === "G" || focus === "Goaltending" || !focuses.includes(focus))
  )
    throw Error("Choose a skater skill to focus on.");
  const slot = options.learning === undefined ? old?.learning?.slot : options.learning;
  const mentor = options.mentor === undefined ? old?.mentor : options.mentor;
  if (slot != null && !learningChoices(p).some((position) => position === slot))
    throw Error("Choose a second position this player can learn.");
  if (
    mentor != null &&
    mentor !== old?.mentor &&
    !mentorChoices(l, p).some((q) => q.player.id === mentor)
  )
    throw Error("Choose an available mentor from the main club.");
  const plan: Plan =
    old && old.where === terms.where && old.target === terms.target
      ? { ...old }
      : {
          where: terms.where,
          ...(terms.target === undefined ? {} : { target: terms.target }),
          clubId: l.user,
          ...baseline(l, p),
          log: [],
          ...(old?.last && { last: old.last }),
        };
  if (slot != null)
    plan.learning = { slot, games: old?.learning?.slot === slot ? old.learning.games : 0 };
  else delete plan.learning;
  if (mentor != null) plan.mentor = mentor;
  else delete plan.mentor;
  if (mentor != null && mentor === old?.mentor && old.mentorPractice)
    plan.mentorPractice = old.mentorPractice;
  else delete plan.mentorPractice;
  return { ...l, players: { ...l.players, [id]: { ...p, focus: focus ?? p.focus, plan } } };
}

export function endPlan(l: League, id: string): League {
  const p = l.players[id];
  if (!p || !planOf(l, p)) return l;
  const { plan: _plan, ...player } = p;
  return { ...l, players: { ...l.players, [id]: player } };
}

// The established club-role comparisons in growth.mts (deployed and outlooks). The tests compare
// these cutoffs with develop, which also accounts for season totals, health and coaching.
const minGamesShare = 0.4;

/** The smallest whole-minute plan target that teaches at least as much as the affiliate. */
function clubMinutes(p: Player) {
  const [min, max] = planMinutes(p);
  for (let minutes: number = min; minutes < max; minutes++) {
    if (minutesTeach(p, minutes) >= affiliateTeaches) return minutes;
  }
  return max;
}

export function suggestPlan(l: League, p: Player): Terms & { focus?: Focus } {
  if (!canPlan(l, p)) throw Error("This player can't have a development plan.");
  const where = p.status === "minors" ? "minors" : "club";
  const focus = p.position === "G" ? undefined : p.focus === "Goaltending" ? "Balanced" : p.focus;
  if (where === "minors") return { where, focus };
  return { where, target: suggestedTarget(l, p), focus };
}

export function suggestedTarget(l: League, p: Player) {
  const club = clubOf(l, l.user);
  const { lines } = repairLines(l, club);
  if (p.position === "G") {
    if (!lines?.goalies.includes(p.id)) return planStarts[0];
    const share = starterShare(l, club, lines.goalies);
    const expected = lines.goalies[0] === p.id ? share : 1 - share;
    return planStarts.reduce((best, v) =>
      Math.abs(v - expected) < Math.abs(best - expected) ? v : best,
    );
  }
  const row = lines && iceRows(l, club, lines).find((r) => r.p.id === p.id);
  const recent = club.recentIce?.[p.id];
  const fallback = ageOf(l, p) <= 21 ? 8 : clubMinutes(p);
  const minutes =
    row?.target ??
    (recent?.length ? recent.reduce((sum, t) => sum + t, 0) / (60 * recent.length) : fallback);
  return clamp(Math.round(minutes), ...planMinutes(p));
}

function usage(entries: Entry[], where: PlanLeague, goalie: boolean): Usage {
  const there = entries.filter(([league]) => league === where);
  const played = there.filter(([, value]) =>
    goalie ? value === true : typeof value === "number" && value > 0,
  );
  const sat = entries.filter(([, value]) => (goalie ? value === null : value === 0)).length;
  const minutes =
    played.length && !goalie
      ? played.reduce((sum, [, value]) => sum + Number(value), 0) / played.length
      : 0;
  return { there: there.length, played: played.length, sat, minutes };
}

export function planVerdict(terms: Terms, actual: Usage, goalie: boolean): Verdict {
  const usageGap =
    terms.target === undefined
      ? 0
      : goalie
        ? terms.target * planGames - actual.played - 1
        : actual.played
          ? terms.target - actual.minutes - 1.5
          : 0;
  // Compare how far each measure misses its allowance. Ties go to league, then scratches.
  const leagueGap = 7 - actual.there,
    scratchGap = actual.sat - 2;
  const worst = Math.max(leagueGap, scratchGap, usageGap);
  if (worst <= 0) return "On plan";
  if (worst === leagueGap) return "In the other league";
  if (worst === scratchGap) return "Sat out too often";
  return goalie ? "Short on starts" : "Short on minutes";
}

const adviceText = {
  keepClub:
    "Leave the player here, where the ice time teaches at least as much as the affiliate would.",
  keepAffiliate: "Leave the player with the affiliate, where regular games help.",
  keepWatching: "Give it more games here before changing anything.",
  minutes: "Give the player more minutes. Right now the affiliate would teach more.",
  starts: "Give the goalie more starts. Right now the affiliate would teach more.",
  waivers:
    "Give the player a bigger role. The affiliate would teach more, but the player would have to clear waivers.",
  clause:
    "Give the player a bigger role. The affiliate would teach more, but the contract prevents the move.",
  sendDown:
    "Consider sending the player down. The affiliate would teach more month to month, but regular league games do more for potential at camp.",
  callUp:
    "Call the player up. There is room for a regular role, and league games help potential at camp.",
  callUpRoom:
    "The player is ready for a regular role with the main club, but you need to free a roster spot or cap space first.",
} as const;
type Advice = keyof typeof adviceText;

export function planAdvice(l: League, p: Player, plan: Plan): Advice {
  const goalie = p.position === "G";
  if (p.status === "minors") {
    if (p.clubId !== l.user || !recallHelpsDevelopment(l, p)) return "keepAffiliate";
    const cap = payroll(l, l.user);
    if (cap.count >= l.config.roster || recallCost(l, p) > cap.space) return "callUpRoom";
    return "callUp";
  }
  const club = usage(plan.log, "club", goalie);
  if (club.there < 4) return "keepWatching";
  const attendance = club.played / club.there;
  const playedEnough = goalie || attendance >= minGamesShare;
  const learning = goalie ? startsTeach(attendance) : minutesTeach(p, club.minutes);
  if (playedEnough && learning >= affiliateTeaches) return "keepClub";
  const target = plan.target ?? 0;
  const plannedLearning = goalie ? startsTeach(target) : minutesTeach(p, target);
  if (playedEnough && plan.where === "club" && plannedLearning >= affiliateTeaches)
    return goalie ? "starts" : "minutes";
  if (cannotMoveDown(l, p)) return "clause";
  return needsWaivers(l, p) ? "waivers" : "sendDown";
}

export function planText(p: Player, terms: Terms) {
  return terms.target === undefined
    ? planLeague[terms.where]
    : p.position === "G"
      ? `${planLeague[terms.where]}, ${Math.round(terms.target * 100)}% of starts`
      : `${planLeague[terms.where]}, ${terms.target} min per game`;
}

export function planProgress(p: Player, plan: Plan) {
  const goalie = p.position === "G";
  const a = usage(plan.log, plan.where, goalie);
  const progress = `${plan.log.length} of ${planGames} games`;
  if (!plan.log.length) return progress;
  if (!a.there)
    return `None with ${plan.where === "club" ? "the main club" : "the affiliate"}, ${progress}`;
  if (goalie) return `${a.played} start${a.played === 1 ? "" : "s"} in ${progress}`;
  if (!a.played) return `No games dressed, ${progress}`;
  if (a.played === plan.log.length) return `${a.minutes.toFixed(1)} min in ${progress}`;
  return `${a.minutes.toFixed(1)} min in ${a.played} dressed, ${progress}`;
}

export const learningText = ({ slot, games }: Learning) =>
  `Learning ${slot}: ${games} of ${learningGames} games`;

export function mentorText(l: League, p: Player, plan: Plan, compact = false) {
  const mentor = assignedMentor(l, plan.mentor);
  if (!mentor) return undefined;
  return activeMentor(l, p)
    ? `Learns from ${mentor.name}`
    : compact
      ? "Mentor resting"
      : `Mentor ${mentor.name} rests until both are with the main club`;
}

const change = (now: number) => (now ? `${now > 0 ? "up" : "down"} ${Math.abs(now)}` : "unchanged");
const count = (n: number) => `${n} game${n === 1 ? "" : "s"}`;
/** The inbox message and the pages both show this. */
export function reviewText(p: Player, r: Review) {
  const goalie = p.position === "G",
    team = r.where === "club" ? "the main club" : "the affiliate";
  const goal =
    r.target === undefined
      ? ""
      : goalie
        ? ` and ${Math.round(r.target * 100)}% of the starts`
        : ` and ${r.target} minutes a game`;
  const use = goalie
    ? `, with ${r.played} start${r.played === 1 ? "" : "s"}`
    : r.played
      ? `, averaging ${r.minutes.toFixed(1)} minutes`
      : "";
  const sat = r.sat ? ` The player was fit but sat out ${count(r.sat)}.` : "";
  const since = r.nextGrowth
    ? `Morale is ${change(r.morale)} since the plan began. Ratings are next updated on ${shortDate(r.nextGrowth)}.`
    : `Since the plan began, overall is ${change(r.overall)} and morale is ${change(r.morale)}.`;
  const estimate = r.estimate
    ? `Staff expect the player to reach ${r.estimate[0]} to ${r.estimate[1]}, with ${r.estimate[2].toLowerCase()} confidence.`
    : "";
  return [
    `${r.verdict}. You planned for ${team}${goal}.`,
    `Of the last ${count(planGames)}, ${r.there || "none"} ${r.there === 1 ? "was" : "were"} with ${team}${use}.${sat}`,
    since,
    estimate,
    r.learning && `${learningText(r.learning)}.`,
    adviceText[r.advice],
  ]
    .filter(Boolean)
    .join(" ");
}

function planLetter(l: League, p: Player, title: string, body: string) {
  // Keep plan messages between ordinary inbox IDs without advancing the career serial.
  const letter = {
    ...l,
    serial: Math.max(l.serial, l.news[0]?.id ?? 0) + 1 / 65536 - 1,
    news: [] as League["news"],
  };
  tell(letter, "Club", title, body, p.id);
  l.news.unshift(letter.news[0]);
  l.news.length = Math.min(l.news.length, 250);
}

type PlanMatchSetup = MatchSetup & { planCommands?: readonly TimedCommand[] };
/** The setup of a game the user watched, with the line changes made during it */
export const coached = (setup: MatchSetup, log: readonly TimedCommand[]): PlanMatchSetup => ({
  ...setup,
  planCommands: log,
});

// Engine timestamps include stoppages. The period clock measures time played.
function playedSeconds({ period, clock }: Pick<MatchReport["final"], "period" | "clock">) {
  const regulation = 20 * 60;
  const overtime = 5 * 60;
  if (period <= 3) return period * regulation - clock;
  return 3 * regulation + overtime - (period === 4 ? clock : 0);
}

function learningLines(setup: PlanMatchSetup, side: Side, report: MatchReport) {
  let lines = setup.teams[side === "home" ? 0 : 1].lines;
  const changes = setup.planCommands?.flatMap(({ at, side: who, command }) =>
    who === side && command.type === "lines" ? [{ at, lines: command.lines }] : [],
  );
  if (!changes?.length) return [{ lines, seconds: 1 }];

  const slices: { lines: Lines; seconds: number }[] = [];
  const firstDrop = report.events.find((event) => event.type === "faceoff");
  const end = playedSeconds(report.final);
  let cursor = 0;
  let since = 0;
  const changeAt = (at: number, played: number) => {
    const previous = cursor;
    while (cursor < changes.length && changes[cursor].at <= at) cursor++;
    if (cursor === previous) return;
    if (played > since) slices.push({ lines, seconds: played - since });
    lines = changes[cursor - 1].lines;
    since = played;
  };

  if (firstDrop) changeAt(firstDrop.t, 0);
  for (const event of report.events) {
    if (firstDrop && event.t <= firstDrop.t) continue;
    if (event.side === side && event.type === "coaching" && event.text === "New lines are out.")
      changeAt(event.t, playedSeconds(event));
  }
  if (end > since) slices.push({ lines, seconds: end - since });
  return slices;
}

function heldLearningSlot(slices: ReturnType<typeof learningLines>, id: string, slot: Position) {
  const pair = group(slot) === "D";
  const index = (pair ? defenceSlots : forwardSlots).findIndex((position) => position === slot);
  let played = 0;
  let held = 0;
  for (const { lines, seconds } of slices) {
    played += seconds;
    if ((pair ? lines.defence : lines.forwards).some((unit) => unit[index] === id)) held += seconds;
  }
  return played > 0 && held * 2 >= played - 1e-9;
}

/** Files one regular-season game for the players who belonged to this team that day. */
export function watchPlans(
  l: League,
  where: PlanLeague,
  game: Pick<Game, "home" | "away" | "series">,
  report: MatchReport,
  setup?: PlanMatchSetup,
) {
  if (
    l.phase !== "Regular season" ||
    game.series ||
    setup?.rules.playoff ||
    (game.home !== l.user && game.away !== l.user)
  )
    return;
  const side = game.home === l.user ? 0 : 1;
  const goalies = setup?.teams[side].lines.goalies;
  const lines =
    where === "club" && setup ? learningLines(setup, side ? "away" : "home", report) : [];
  for (const p of Object.values(l.players)) {
    if (p.status !== where) continue;
    const plan = planOf(l, p);
    if (!plan) continue;
    const toi = report.final.players[p.id]?.toi ?? 0;
    const learning = plan.learning;
    if (learning && toi > 0 && heldLearningSlot(lines, p.id, learning.slot)) {
      learning.games++;
      if (learning.games === learningGames) {
        // Even strength includes temporary slots. Report time without awarding credit from it.
        const slots = report.slotTime;
        const index = [...forwardSlots, ...defenceSlots].findIndex(
          (slot) => slot === learning.slot,
        );
        const seconds = slots?.version === 1 ? slots.players[p.id]?.even[index] : undefined;
        const evidence =
          seconds !== undefined && Number.isFinite(seconds) && seconds >= 0 && seconds <= toi + 1e-6
            ? ` In the final qualifying game, they spent ${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, "0")} in the ${learning.slot} slot at even strength.`
            : "";
        p.alternate = learning.slot;
        delete plan.learning;
        planLetter(
          l,
          p,
          `${p.name} can now play ${p.alternate}`,
          `They learned ${p.alternate} in ${learningGames} regular-season games.${evidence}`,
        );
      }
    }
    const unavailable = where === "minors" ? !available(l, p) : !healthy(l, p) || !!p.suspension;
    if (
      unavailable ||
      report.injuries.some((x) => x.player === p.id) ||
      report.suspensions?.some((x) => x.player === p.id)
    )
      continue;
    if (where === "club") watchMentor(l, p, report);
    const started = (goalies?.[0] ?? report.final.goalies[side]) === p.id;
    const played =
      p.position === "G"
        ? started || goalies?.includes(p.id) || toi > 0
          ? started
          : null
        : toi / 60;
    const entry: Entry = [where, played];
    const wasFull = plan.log.length === planGames;
    if (!wasFull) plan.log.push(entry);
    if (plan.log.length < planGames) continue;
    const goalie = p.position === "G";
    const actual = usage(plan.log, plan.where, goalie);
    const dates = Object.keys(growthDays(plan.season)).filter((date) => date > plan.date);
    const last: Review = {
      where: plan.where,
      ...(plan.target === undefined ? {} : { target: plan.target }),
      ...actual,
      date: l.date,
      verdict: planVerdict(plan, actual, goalie),
      overall: overall(p) - plan.overall,
      morale: moraleOf(p) - plan.morale,
      nextGrowth: dates.some((date) => date <= l.date) ? null : (dates[0] ?? null),
      estimate: plan.estimate,
      advice: planAdvice(l, p, plan),
      ...(plan.learning && { learning: { ...plan.learning } }),
    };
    plan.last = last;
    plan.log = wasFull ? [entry] : [];
    planLetter(l, p, `${p.name}'s development review`, reviewText(p, last));
  }
}

export function nextPlanReview(l: League, p: Player, plan: Plan) {
  if (l.phase !== "Regular season" && l.phase !== "Training camp") return undefined;
  const remaining = Math.max(1, planGames - plan.log.length);
  const schedule =
    p.status === "minors"
      ? l.affiliate.schedule.filter((g) => !g.result && !g.series)
      : l.schedule.filter((g) => !g.result && !g.series);
  return schedule.filter((g) => g.date >= l.date && (g.home === l.user || g.away === l.user))[
    remaining - 1
  ]?.date;
}

/** The save validator supplies its existing checks for records and calendar dates. */
export function validPlan(
  l: League,
  p: Player,
  record: (v: unknown) => v is Record<string, unknown>,
  date: (v: unknown) => v is string,
) {
  const v: unknown = p.plan;
  const estimate = (e: unknown) =>
    e === null ||
    (Array.isArray(e) &&
      e.length === 3 &&
      int(e[0], 0, 99) &&
      int(e[1], e[0], 99) &&
      ["Low", "Moderate", "High"].includes(e[2]));
  const terms = (r: Record<string, unknown>) =>
    validWhere(r.where) && validTarget(p, r.where, r.target);
  const throughToday = (d: unknown): d is string => date(d) && d <= l.date;
  const goalie = p.position === "G";
  const validLearning = (value: unknown, slots: readonly Position[]) =>
    value === undefined ||
    (record(value) &&
      slots.some((slot) => slot === value.slot) &&
      int(value.games, 0, learningGames - 1));
  if (
    !record(v) ||
    !terms(v) ||
    !l.clubs.some((c) => c.id === v.clubId) ||
    !int(v.season, l.config.startYear, l.season) ||
    !throughToday(v.date) ||
    v.date < seasonDates(v.season - 1).camp ||
    v.date > seasonDates(v.season).camp ||
    !int(v.overall, 0, 99) ||
    !int(v.morale, 0, 100) ||
    !estimate(v.estimate) ||
    !validLearning(v.learning, learningChoices(p)) ||
    (v.mentor !== undefined &&
      (typeof v.mentor !== "string" || !Object.hasOwn(l.players, v.mentor))) ||
    (v.mentorPractice !== undefined &&
      (typeof v.mentor !== "string" ||
        !record(v.mentorPractice) ||
        !throughToday(v.mentorPractice.date) ||
        !int(v.mentorPractice.games, 1, mentorGames))) ||
    !Array.isArray(v.log) ||
    v.log.length > planGames ||
    ![...v.log].every(
      (e) =>
        Array.isArray(e) &&
        e.length === 2 &&
        validWhere(e[0]) &&
        (goalie ? e[1] === null || typeof e[1] === "boolean" : minuteValue(e[1])),
    )
  )
    return false;
  const r = v.last;
  return (
    r === undefined ||
    (record(r) &&
      terms(r) &&
      throughToday(r.date) &&
      int(r.there, 0, planGames) &&
      int(r.played, 0, r.there) &&
      int(r.sat, 0, planGames - r.played) &&
      minuteValue(r.minutes) &&
      (goalie || !r.played ? r.minutes === 0 : r.minutes > 0) &&
      verdicts.some((x) => x === r.verdict) &&
      int(r.overall, -99, 99) &&
      int(r.morale, -100, 100) &&
      (r.nextGrowth === null || (date(r.nextGrowth) && r.nextGrowth > r.date)) &&
      estimate(r.estimate) &&
      validLearning(r.learning, secondSlots(p)) &&
      typeof r.advice === "string" &&
      Object.hasOwn(adviceText, r.advice))
  );
}

/** Coach advice is a preview only. Saving still validates the actual assignment. */
export function recommendedMentor(l: League, p: Player) {
  if (p.estimatedBirth || p.clubId !== l.user) return;
  const goalie = p.position === "G";
  const coach = l.staff.find(
    (s) =>
      s.clubId === l.user &&
      s.years > 0 &&
      (goalie
        ? s.role === "Goalie coach"
        : s.role === "Assistant coach" || s.role === "Head coach"),
  );
  if (!coach) return;
  const candidates = mentorChoices(l, p).filter(
    ({ player: q }) =>
      !q.estimatedBirth &&
      healthy(l, q) &&
      !q.suspension &&
      (goalie || (group(p.position) === "D") === (group(q.position) === "D")),
  );
  const pick = candidates.find(({ player }) => player.position === p.position) ?? candidates[0];
  if (pick) return { coach: coach.name, player: pick.player };
}
