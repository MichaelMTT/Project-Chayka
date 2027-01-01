import { validAppearances } from "./appearances.mts";
import { hash } from "./affiliate.mts";
import { addDays, daysBetween } from "./core.mts";
import { seasonDates } from "./create.mts";
import { availableAtDraft } from "./draftEligibility.mts";
import { trait } from "./form.mts";
import { learning } from "./growth.mts";
import { natureOf } from "./morale.mts";
import { validDate } from "./publicProspects.mts";
import { standings } from "./records.mts";
import { skillOf, viewing } from "./specialities.mts";
import { activeWatch, scoutsFor } from "./worldWatch.mts";
import type { League, Player, Staff } from "./types.mts";

export const draftInterviewQuestions = {
  coaching: "What would you do if a coach asked you to change how you play?",
  role: "How would you handle starting in a smaller role than you hoped for?",
  adversity: "How would you respond after a difficult stretch of games?",
} as const;

type Topic = keyof typeof draftInterviewQuestions;
type Mode = "delegated" | "manual";
type Interview = {
  playerId: string;
  year: number;
  date: string;
  scoutId: string;
  topic: Topic;
  note: string;
  evidence: string;
  confidence: "Low" | "Moderate";
  mode: Mode;
};
export type InterviewBook = Record<string, { mode: Mode; reports: Interview[] }>;

const maxInterviews = 4;
const impressions = {
  coaching: [
    "Focused on asking for a clear example and trying the change in practice.",
    "Wanted to understand the reason for the change before committing to it.",
    "Acknowledged the feedback but gave little detail about the next step.",
  ],
  role: [
    "Described how to earn more responsibility while contributing in the assigned role.",
    "Wanted a clear timeline for reviewing the role and what would earn more minutes.",
    "Spoke more about getting more minutes than about the work in the initial role.",
  ],
  adversity: [
    "Described reviewing a difficult shift and setting a small goal for the next game.",
    "Preferred to talk through the tough stretch with a coach before changing the routine.",
    "Emphasized moving on quickly but could not explain how to adjust.",
  ],
} as const;

const window = (year: number) => {
  const draft = seasonDates(year - 1).draft;
  return { opens: addDays(draft, -25), closes: addDays(draft, -19) };
};

const blankBook = (): InterviewBook[string] => ({ mode: "delegated", reports: [] });
const validMode = (mode: unknown): mode is Mode => mode === "delegated" || mode === "manual";

function clubBook(l: League): InterviewBook[string] | null {
  const book = l.draftInterviewBook?.[l.user];
  if (book === undefined) return blankBook();
  if (!book || !validMode(book.mode) || !Array.isArray(book.reports) || book.reports.length > 8)
    return null;
  const years = new Map<number, { dates: Set<string>; players: Set<string> }>();
  for (const r of book.reports) {
    if (
      !r ||
      !Number.isSafeInteger(r.year) ||
      r.year < 1001 ||
      r.year > l.season + 1 ||
      !validDate(r.date) ||
      r.date > l.date ||
      typeof r.playerId !== "string" ||
      typeof r.scoutId !== "string" ||
      typeof r.note !== "string" ||
      typeof r.evidence !== "string" ||
      !Object.hasOwn(draftInterviewQuestions, r.topic) ||
      !validMode(r.mode) ||
      (r.confidence !== "Low" && r.confidence !== "Moderate")
    )
      return null;
    const { opens, closes } = window(r.year);
    const used = years.get(r.year) ?? { dates: new Set<string>(), players: new Set<string>() };
    if (
      r.date < opens ||
      r.date > closes ||
      used.dates.size >= maxInterviews ||
      used.dates.has(r.date) ||
      used.players.has(r.playerId)
    )
      return null;
    used.dates.add(r.date);
    used.players.add(r.playerId);
    years.set(r.year, used);
  }
  return book;
}

function clearScout(l: League) {
  return scoutsFor(l)
    .filter(
      (s) => !l.worldWatch?.some((w) => w.scout === s.id && !w.completed && activeWatch(l, w)),
    )
    .sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id))[0];
}

function savedLooks(l: League, id: string, clubScouts: ReadonlySet<string>) {
  return Object.entries(l.scouting.views?.[id] ?? {}).flatMap(([scout, view]) =>
    clubScouts.has(scout) &&
    validDate(view[0]) &&
    view[0] <= l.date &&
    daysBetween(view[0], l.date) <= 180 &&
    Number.isSafeInteger(view[5]) &&
    view[5] > 0 &&
    Number.isFinite(view[2]) &&
    Number.isFinite(view[3]) &&
    Number.isFinite(view[7]) &&
    view[7] > 0
      ? [view]
      : [],
  );
}

const scoutIds = (l: League) =>
  new Set(l.staff.filter((s) => s.clubId === l.user && s.role === "Scout").map((s) => s.id));

function interviewState(l: League) {
  const year = l.season + 1;
  const dates = window(year);
  const book = clubBook(l);
  const current = book?.reports.filter((r) => r.year === year) ?? [];
  const remaining = Math.max(0, maxInterviews - current.length);
  const open =
    !l.level &&
    (l.phase === "Playoffs" || l.phase === "Draft") &&
    !l.draft?.made.length &&
    l.date >= dates.opens &&
    l.date <= dates.closes;
  const scout = open ? clearScout(l) : undefined;
  const reason = !book
    ? "This club's interview record is damaged."
    : !open
      ? "Interviews take place in the pre-draft window."
      : !remaining
        ? "Your club has used all its interviews this year."
        : current.some((r) => r.date === l.date)
          ? "Your club has already held today's interview."
          : !scout
            ? "Your club needs a scout free of other active assignments."
            : null;
  return {
    year,
    ...dates,
    mode: book?.mode ?? "manual",
    reports: book?.reports ?? [],
    current,
    remaining,
    open,
    scout,
    reason,
  };
}

function canInterview(l: League, p: Player, used: ReadonlySet<string>) {
  return !used.has(p.id) && availableAtDraft(l, p);
}

/** This club's dated evidence, including reports kept after the interview window. */
export function draftInterviews(l: League) {
  const { current, scout, reports, reason, ...status } = interviewState(l);
  const already = new Set(current.map((r) => r.playerId));
  const playerIds = reason
    ? []
    : Object.values(l.players)
        .filter((p) => canInterview(l, p, already))
        .map((p) => p.id);
  return {
    ...status,
    scoutId: scout?.id ?? null,
    playerIds,
    reports: reports.map((r) => ({ ...r })),
    reason:
      reason ?? (playerIds.length ? null : "No eligible, un-interviewed prospects are available."),
  };
}

function putBook(l: League, book: InterviewBook[string]): League {
  return { ...l, draftInterviewBook: { ...l.draftInterviewBook, [l.user]: book } };
}

export function setDraftInterviewMode(l: League, mode: Mode): League {
  if (!validMode(mode)) throw Error("Choose manual or delegated interviews.");
  if (l.level) throw Error("Draft interviews belong to the NHL club.");
  const book = clubBook(l);
  if (!book) throw Error("This club's interview record is damaged.");
  return book.mode === mode ? l : putBook(l, { ...book, mode });
}

const natureWeight = {
  Ambitious: -0.03,
  Competitive: 0.05,
  Loyal: 0.07,
  "Easy-going": 0.11,
  "Hot-headed": -0.11,
  Balanced: 0,
} as const;

function responseBand(l: League, player: Player, year: number) {
  // A fictional response can reflect existing career tendencies, but is noisier
  // than either one. Rephrasing a question never rerolls the underlying response.
  const day = trait([l.config.seed, year, player.id].join("/"), 285);
  const signal = 0.2 * learning(player) + natureWeight[natureOf(player)] + 0.44 * (2 * day - 1);
  return signal > 0.15 ? 0 : signal < -0.15 ? 2 : 1;
}

function finishInterview(
  l: League,
  player: Player,
  scout: Staff,
  year: number,
  topic: Topic,
  mode: Mode,
) {
  const book = clubBook(l);
  if (!book) throw Error("This club's interview record is damaged.");
  const views = savedLooks(l, player.id, scoutIds(l));
  const dates =
    player.appearances && validAppearances(player.appearances, l.season, l.date)
      ? player.appearances.reduce((n, row) => n + (row[0] === l.season ? row[3].length : 0), 0)
      : 0;
  const tracked = views.length > 0 || dates > 0;
  const note = player.real
    ? "No verified interview response or character assessment is available."
    : "Simulated interview impression: " + impressions[topic][responseBand(l, player, year)];
  const evidence = tracked
    ? [
        views.length
          ? views.length + (views.length === 1 ? " recent scout report" : " recent scout reports")
          : "",
        dates ? dates + (dates === 1 ? " recorded appearance" : " recorded appearances") : "",
      ]
        .filter(Boolean)
        .join(", ") + ". Game and scouting coverage does not establish character."
    : "No independent observations to compare with this interview.";
  const confidence =
    !player.real && views.length >= 2 && skillOf(l, scout, [viewing(player)]) >= 75
      ? "Moderate"
      : "Low";
  const report: Interview = {
    playerId: player.id,
    year,
    date: l.date,
    scoutId: scout.id,
    topic,
    mode,
    note,
    evidence,
    confidence,
  };
  return putBook(l, {
    ...book,
    reports: [...book.reports.filter((r) => r.year >= year - 1), report],
  });
}

export function conductDraftInterview(l: League, playerId: string, topic: Topic) {
  if (!Object.hasOwn(draftInterviewQuestions, topic))
    throw Error("Choose a hockey interview question.");
  const { scout, year, current, reason } = interviewState(l);
  if (reason || !scout) throw Error(reason ?? "No scout is available.");
  const player = l.players[playerId];
  if (!player || !canInterview(l, player, new Set(current.map((r) => r.playerId))))
    throw Error("Choose an eligible prospect your club has not already interviewed this year.");
  return finishInterview(l, player, scout, year, topic, "manual");
}

function delegatedTarget(l: League, year: number, used: ReadonlySet<string>) {
  const short = l.scouting.list
    .map((id) => l.players[id])
    .find((p) => p && canInterview(l, p, used));
  if (short) return short;
  const staff = scoutIds(l);
  const watched = Object.values(l.players).flatMap((p) => {
    if (!availableAtDraft(l, p)) return [];
    const views = savedLooks(l, p.id, staff);
    if (!views.length) return [];
    // Only the club's filed watch estimates can order the staff fallback.
    const rating = views.reduce((n, v) => n + v[2] + 2 * v[3], 0) / views.length;
    return [{ p, rating }];
  });
  const order =
    l.draft?.order ??
    standings(l)
      .reverse()
      .map((r) => r.clubId);
  const picks = l.picks.flatMap((pick) => {
    const position = order.indexOf(pick.original);
    return pick.year === year && pick.owner === l.user && !pick.openingHold && position >= 0
      ? [(pick.round - 1) * order.length + position]
      : [];
  });
  if (!picks.length) return;
  return watched
    .sort((a, b) => b.rating - a.rating || a.p.id.localeCompare(b.p.id))
    .map(({ p }, rank) => ({ p, gap: Math.min(...picks.map((pick) => Math.abs(pick - rank))) }))
    .filter(({ p }) => !used.has(p.id))
    .sort((a, b) => a.gap - b.gap)[0]?.p;
}

/** Daily calendar hook. Staff only start after the manual booking days. */
export function draftInterviewDay(l: League) {
  const dates = window(l.season + 1);
  if (l.date < addDays(dates.closes, 1 - maxInterviews) || l.date > dates.closes) return;
  const { scout, year, current, reason, mode } = interviewState(l);
  if (reason || !scout || mode !== "delegated") return;
  const player = delegatedTarget(l, year, new Set(current.map((r) => r.playerId)));
  if (!player) return;
  const topics = Object.keys(draftInterviewQuestions) as Topic[];
  const topic =
    topics[hash(["interview-topic", l.config.seed, year, player.id].join("/")) % topics.length];
  l.draftInterviewBook = finishInterview(l, player, scout, year, topic, mode).draftInterviewBook;
}
