import { draftInterviewReservations } from "./draftInterviews.mts";
import { observeDraft, draftOpinion, visitGain } from "./draftVisits.mts";
import { availableAtDraft, rolling } from "./draftEligibility.mts";
import { reviewBlock, reviewPro } from "./proScouting.mts";
import { activeWatch, visitWorld } from "./worldWatch.mts";
import { clubBoard, draftPriorities, needs, spotOf, type Need } from "./draftRoom.mts";
import { settleConditions } from "./conditions.mts";
import { logTrackedSelection, trackedDraftPicks } from "./transactions.mts";
import {
  addDays,
  clamp,
  clubName,
  clubOf,
  daysBetween,
  logMove,
  overall,
  pick,
  roll,
  roster,
  tell,
  group,
  promise,
  quality,
} from "./core.mts";
import { learning } from "./growth.mts";
import { pickLabel } from "./market.mts";
import { standings } from "./records.mts";
import { qualityOf } from "../../engine/curve.mts";
import {
  baseline,
  boundEstimate,
  combineViews,
  confidenceWord,
  cpuScouting,
  estimate,
  firstConfidence,
  evenly,
  learningWord,
  lookDays,
  newestView,
  watch,
} from "./scoutViews.mts";
import { sight, skillOf, viewing } from "./specialities.mts";
import type { Confidence, League, Player, Staff } from "./types.mts";

function noise(id: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}
export type Report = {
  known: number;
  now: [number, number];
  ceiling: [number, number];
  /** How quickly the prospect learns, once the scouts have seen enough to say */
  learns: "Quickly" | "Usual" | "Slowly" | null;
  confidence: Confidence;
  watched: string | null;
  rank: number;
};
/** The starting widths on careers still using the old draft-class rules. */
const unseen = { now: 14, ceiling: 32 };
/** Coverage at which scouts give an opinion on how quickly a prospect learns. */
export const TELLS = 80;
/** Coverage at which a prospect can wait for a follow-up visit. */
export const DONE = 95;
export const legacyClass = (l: League) =>
  l.scouting.views === undefined && Object.keys(l.scouting.knowledge).length > 0;

function legacyReport(p: Player, known: number): Report {
  const range = (value: number, wide: number, salt: number): [number, number] => {
    const width = Math.round(wide * (1 - known / 115) + 1);
    // Below 99, so that a range never closes on the true rating.
    const low = Math.min(98, Math.round(value - width * noise(p.id, salt)));
    return [clamp(low, 30, 99), clamp(low + width, 30, 99)];
  };
  const now = range(overall(p), unseen.now, 1),
    ceiling = range(p.potential, unseen.ceiling, 2);
  const learns = known < TELLS ? null : learningWord(learning(p));
  return ranked(known, {
    estimate: [(now[0] + now[1]) / 2, (ceiling[0] + ceiling[1]) / 2],
    now,
    ceiling,
    learns,
    confidence: confidenceWord(15 + known * 0.6),
    watched: null,
  });
}

/** What a prospect is worth on a board, from a rating now and at the peak */
export const boardScore = (now: number, peak: number, learns: Report["learns"]) =>
  // A quick learner gains a few points until 24, a slow one loses them. No year is certain.
  now * 0.7 + peak * 1.3 + (learns === "Quickly" ? 2 : learns === "Slowly" ? -2 : 0);
/**
 * Ranks on what the scouts think, now and at the peak. The ranges cannot: near 99 they are pushed
 * back onto the scale, so the best prospects would all rank alike.
 */
function ranked(
  known: number,
  { estimate, ...view }: Omit<Report, "known" | "rank"> & { estimate: [number, number] },
): Report {
  return { ...view, known: Math.round(known), rank: boardScore(...estimate, view.learns) };
}

/** What the user's scouts think, using only saved opinions once a prospect has been watched. */
export function report(l: League, p: Player): Report {
  const known = l.scouting.knowledge[p.id] ?? 0;
  if (legacyClass(l)) return legacyReport(p, known);
  const views = l.scouting.views?.[p.id];
  const watched = newestView(views);
  return ranked(
    known,
    watched ? combineViews(l, views!, watched, known, Math.round(known) >= TELLS) : baseline(l, p),
  );
}
export const prospects = (l: League) =>
  Object.values(l.players).filter((p) => availableAtDraft(l, p));
/** The prospects an assignment covers: everyone, the shortlist, one position group or one nation */
export const covered = (l: League, where: string, pool = prospects(l)) =>
  where === "Shortlist"
    ? pool.filter((p) => l.scouting.list.includes(p.id))
    : where === "Everywhere"
      ? pool
      : where === "Forwards" || where === "Defence" || where === "Goalies"
        ? pool.filter(
            (p) =>
              viewing(p) ===
              ({ Forwards: "forwards", Defence: "defensemen", Goalies: "goalies" } as const)[where],
          )
        : pool.filter((p) => p.nation === where);
/** The shortlist is in the user's order. A baseline estimate is not a scout's report. */
function secondOpinionTarget(l: League, scoutId: string) {
  return l.scouting.list
    .map((id) => l.players[id])
    .find((p) => {
      if (!p || !availableAtDraft(l, p)) return false;
      const views = l.scouting.views?.[p.id];
      return views && !Object.hasOwn(views, scoutId) && Object.keys(views).length === 1;
    });
}

function recentSecondOpinions(l: League) {
  const activity = l.scouting.secondOpinionActivity;
  if (activity?.clubId !== l.user) return [];
  const since = addDays(l.date, -6);
  return activity.visits.filter(({ date }) => date >= since);
}

/** A manual assignment always takes priority, including an explicitly chosen Everywhere. */
export function setScoutSecondOpinions(l: League, scoutId: string | null): League {
  const { secondOpinionScout: current, ...scouting } = l.scouting;
  if (scoutId === null) return current?.clubId === l.user ? { ...l, scouting } : l;
  if (!l.staff.some((s) => s.id === scoutId && s.clubId === l.user && s.role === "Scout"))
    throw Error("Choose a scout currently working for your club.");
  if (Object.hasOwn(scouting.assigned, scoutId))
    throw Error("Clear this scout's manual assignment before delegating second opinions.");
  if (current?.clubId === l.user && current.scoutId === scoutId) return l;
  return { ...l, scouting: { ...scouting, secondOpinionScout: { clubId: l.user, scoutId } } };
}

/** Preview the next target and show one consolidated report of completed visits. */
export function scoutSecondOpinions(l: League) {
  const current = l.scouting.secondOpinionScout;
  const scout =
    current?.clubId === l.user
      ? l.staff.find((s) => s.id === current.scoutId && s.clubId === l.user && s.role === "Scout")
      : undefined;
  const visits = recentSecondOpinions(l).map((visit) => ({ ...visit }));
  const status = { scoutId: scout?.id ?? null, nextPlayerId: null, visits };
  if (!scout)
    return {
      ...status,
      reason: "Choose a club scout to use one daily visit for a second opinion.",
    };
  if (legacyClass(l))
    return { ...status, reason: "Second opinions start with the next draft class." };
  if (Object.hasOwn(l.scouting.assigned, scout.id))
    return { ...status, reason: "This scout is following your manual assignment." };
  if (visits.some((visit) => visit.date === l.date))
    return { ...status, reason: "The delegated scouting visit was already used today." };
  const target = secondOpinionTarget(l, scout.id);
  if (!target)
    return {
      ...status,
      reason: "Waiting for a prospect on your watchlist with one report from another scout.",
    };
  return {
    ...status,
    nextPlayerId: target.id,
    reason:
      "The scout can use one daily visit to get another opinion on this prospect from your watchlist.",
  };
}

// Coverage comes first. A shortlist or a specialty can break a near tie,
// but cannot keep the rest of the class out of the rotation.
function route(l: League, pool: Player[], s: Staff, seen: Set<string>, short: Set<string>) {
  const region = new Map<string, { total: number; n: number }>();
  for (const p of pool) {
    const r = region.get(p.nation) ?? { total: 0, n: 0 };
    r.total += l.scouting.knowledge[p.id] ?? 0;
    r.n++;
    region.set(p.nation, r);
  }
  const score = (p: Player) => {
    const k = l.scouting.knowledge[p.id] ?? 0;
    const r = region.get(p.nation)!;
    const last = newestView(l.scouting.views?.[p.id]);
    const their = l.scouting.views?.[p.id]?.[s.id];
    return (
      (!their ? 10 : daysBetween(their[1], l.date) >= lookDays ? 7 : 0) +
      (last ? 0 : 1000) +
      (last && daysBetween(last, l.date) >= lookDays ? 8 : 0) -
      k -
      (0.1 * r.total) / r.n +
      (short.has(p.id) ? 4 : 0) +
      (skillOf(l, s, [viewing(p)]) - s.rating) / 3
    );
  };
  const scores = new Map(pool.map((p) => [p, score(p)]));
  return (list: Player[]) => {
    let top: Player | undefined;
    for (const p of list) {
      if (seen.has(p.id)) continue;
      if (
        !top ||
        scores.get(p)! > scores.get(top)! ||
        (scores.get(p) === scores.get(top) && evenly(p.id, top.id) < 0)
      )
        top = p;
    }
    return top;
  };
}
export function scoutDay(l: League) {
  const pool = prospects(l);
  const legacy = legacyClass(l);
  const routed = !legacy && rolling(l);
  const reservations = draftInterviewReservations(l);
  const interview = reservations.get(l.user);
  if ((routed || interview) && l.scouting.lastRouteDate === l.date) return;
  if (routed || interview) l.scouting.lastRouteDate = l.date;
  const seen = new Set<string>(),
    short = new Set(l.scouting.list);
  if (!legacy && pool.length && !l.draft) observeDraft(l, pool, reservations);
  const open = (p: Player) => (l.scouting.knowledge[p.id] ?? 0) < DONE;
  const due = (p: Player) => {
    const last = newestView(l.scouting.views?.[p.id]);
    return last !== null && daysBetween(last, l.date) >= lookDays;
  };
  const visit = (p: Player, s: Staff) => {
    seen.add(p.id);
    const k = l.scouting.knowledge[p.id] ?? 0;
    const coverage = visitGain(k, s.rating);
    l.scouting.knowledge[p.id] = coverage;
    if (!legacy || p.worldOrigin || p.id.startsWith("cohort-"))
      watch(l, p, s.id, skillOf(l, s, [viewing(p)]), coverage);
  };
  const watchVisit = (s: Staff) => {
    const target = l.worldWatch?.find(
      (w) => w.scout === s.id && !w.completed && w.career && activeWatch(l, w),
    );
    const done = visitWorld(l, s, visit);
    if (done && routed && target && target.visits === 2) {
      const p = l.players[target.id];
      if (p && l.stats[p.id]?.gp && !reviewBlock(l, p)) l.scouting = reviewPro(l, p.id).scouting;
    }
    return done;
  };
  if (!pool.length) {
    if (l.worldWatch?.length)
      for (const s of l.staff) if (s.role === "Scout" && s.clubId === l.user) watchVisit(s);
    return;
  }
  for (const s of l.staff.filter((x) => x.role === "Scout" && x.clubId === l.user)) {
    const where = l.scouting.assigned[s.id] ?? "Everywhere";
    const assigned = covered(l, where, pool);
    let list = assigned.filter(open);
    // Keep the assignment first. Follow-ups are eligible once its unfinished prospects are covered.
    let followUp = false;
    if (!legacy && !list.length) {
      list = assigned.filter(due);
      followUp = list.length > 0;
    }
    if (!list.length) list = pool.filter(open);
    const permission = l.scouting.secondOpinionScout;
    const recent =
      !legacy &&
      permission?.clubId === l.user &&
      permission.scoutId === s.id &&
      !Object.hasOwn(l.scouting.assigned, s.id)
        ? recentSecondOpinions(l)
        : null;
    const priority =
      recent && !recent.some((v) => v.date === l.date) ? secondOpinionTarget(l, s.id) : undefined;
    const reserved = watchVisit(s);
    const select = routed ? route(l, pool, s, seen, short) : null;
    const broad = select ? pool.filter(open) : [];
    const duePool = select && !broad.length ? pool.filter(due) : [];
    for (let i = 0; i < 4 - Number(reserved) - Number(interview === s.id); i++) {
      if (!legacy && !list.length) {
        list = pool.filter(open);
        followUp = !list.length;
        if (followUp) list = pool.filter(due);
      }
      // Old classes retain their usual draw. Rolling classes never roll for a target.
      const ordinary = select
        ? ((i === 0 && where !== "Everywhere" ? select(list) : undefined) ??
          select(broad.length ? broad : duePool))
        : list.length
          ? pick(l, list)
          : undefined;
      const delegated = i === 0 ? priority : undefined;
      const p = delegated ?? ordinary;
      if (!p) break;
      visit(p, s);
      if (delegated && recent)
        l.scouting.secondOpinionActivity = {
          clubId: l.user,
          visits: [...recent, { date: l.date, scoutId: s.id, playerId: p.id }],
        };
      if (followUp) list = list.filter((other) => other !== p);
    }
  }
}
/** Null clears the manual assignment and resumes the ordinary Everywhere coverage. */
export function assignScout(l: League, staffId: string, where: string | null): League {
  const scouting = { ...l.scouting, assigned: { ...l.scouting.assigned } };
  if (where === null) delete scouting.assigned[staffId];
  else {
    scouting.assigned[staffId] = where;
    if (
      scouting.secondOpinionScout?.clubId === l.user &&
      scouting.secondOpinionScout.scoutId === staffId
    )
      delete scouting.secondOpinionScout;
  }
  return { ...l, scouting };
}
export function shortlist(l: League, playerId: string): League {
  const list = l.scouting.list.includes(playerId)
    ? l.scouting.list.filter((x) => x !== playerId)
    : [...l.scouting.list, playerId];
  return { ...l, scouting: { ...l.scouting, list } };
}
/** The shortlist in the user's own order, without prospects who are already drafted */
export const listed = (l: League) =>
  l.scouting.list.filter((id) => l.players[id] && availableAtDraft(l, l.players[id]));
// Only reorder current-year slots. Preserve future and watch-only selections.
function reorder(l: League, ids: string[]) {
  const visible = new Set(ids);
  let next = 0;
  const list = l.scouting.list
    .filter((id) => l.players[id]?.status === "pool")
    .map((id) => (visible.has(id) ? ids[next++] : id));
  return { ...l, scouting: { ...l.scouting, list } };
}
/** Puts a prospect at a place on the user's list. 0 is the first. */
export function rankListed(l: League, playerId: string, place: number): League {
  const list = listed(l);
  if (!list.includes(playerId)) throw Error("That prospect is not on your prospect watchlist.");
  const rest = list.filter((id) => id !== playerId);
  rest.splice(clamp(place, 0, rest.length), 0, playerId);
  return reorder(l, rest);
}
/** Puts the user's list in the order of the scouts. */
export function sortListed(l: League): League {
  const rank = new Map(listed(l).map((id) => [id, report(l, l.players[id]).rank]));
  const list = [...rank.keys()].sort((a, b) => rank.get(b)! - rank.get(a)! || evenly(a, b));
  return reorder(l, list);
}
export const compareLimit = 4;
/** Which range lies wholly above all the others, or -1. Overlapping ranges say nothing yet. */
export const clearlyBest = (ranges: [number, number][]) =>
  ranges.findIndex(([low], i) => ranges.every(([, high], k) => k === i || low > high));

// Draft day
export function openDraft(l: League) {
  const inPlayoffs = new Set(l.series.flatMap((s) => s.clubs));
  const table = standings(l)
    .map((r) => r.clubId)
    .reverse();
  const out = table.filter((id) => !inPlayoffs.has(id)),
    rest = table.filter((id) => inPlayoffs.has(id));
  // Lottery for the first two places, weighted toward the worst records.
  const order: string[] = [];
  const hat = [...out];
  for (let i = 0; i < Math.min(2, out.length); i++) {
    const weights = hat.map((_, k) => 0.8 ** k);
    let n = roll(l) * weights.reduce((a, b) => a + b, 0);
    const at = weights.findIndex((w) => (n -= w) < 0);
    order.push(...hat.splice(Math.max(0, at), 1));
  }
  l.draft = { order: [...order, ...hat, ...rest], made: [] };
  settleConditions(l, "draft");
  const mine = turns(l)
    .filter((t) => t.clubId === l.user)
    .slice(0, 3);
  tell(
    l,
    "Scouting",
    "Draft day",
    mine.length
      ? `Your first picks: ${mine.map((t) => t.overall).join(", ")}.`
      : "You have no picks this year.",
  );
}
export type Turn = {
  overall: number;
  pickId: string;
  clubId: string;
  round: number;
  original: string;
};
export function turns(l: League): Turn[] {
  if (!l.draft) return [];
  const year = l.season + 1;
  let n = 0;
  return Array.from({ length: l.config.draftRounds }, (_, r) =>
    l.draft!.order.map((original) => {
      const k = l.picks.find(
        (x) => x.year === year && x.round === r + 1 && x.original === original,
      )!;
      return { overall: ++n, pickId: k.id, clubId: k.owner, round: r + 1, original };
    }),
  ).flat();
}
export const onClock = (l: League) => (l.draft ? turns(l)[l.draft.made.length] : undefined);
function take(l: League, turn: Turn, p: Player, tracked = trackedDraftPicks(l)) {
  if (turn.clubId === l.user) {
    const {
      ceiling: [low, high],
      confidence,
    } = report(l, p);
    (l.scouting.drafted ??= {})[p.id] = [l.date, low, high, confidence];
  }
  p.clubId = turn.clubId;
  p.status = "rights";
  p.drafted = { year: l.season + 1, round: turn.round, overall: turn.overall, clubId: turn.clubId };
  l.draft!.made.push({
    overall: turn.overall,
    pickId: turn.pickId,
    clubId: turn.clubId,
    playerId: p.id,
  });
  if (tracked.has(turn.pickId)) logTrackedSelection(l, turn, p);
  else if (turn.round === 1 || turn.clubId === l.user)
    logMove(
      l,
      "Draft",
      `${turn.overall}. ${clubName(clubOf(l, turn.clubId))} select ${p.name}`,
      turn.clubId,
    );
}
function clubsChoice(l: League, turn: Turn, table: Map<string, Need[]> | null) {
  const pool = prospects(l);
  const own = table ? [] : roster(l, turn.clubId);
  const priority = table ? draftPriorities(l, turn.clubId, table.get(turn.clubId)!) : null;
  const counts = { C: 0, W: 0, D: 0, G: 0 };
  for (const p of own) counts[group(p.position)]++;
  const books = l.draftVisits?.year === l.season + 1 ? l.draftVisits.clubs : undefined;
  const legacy = !books && legacyClass(l);
  const skill = sight(l, turn.clubId, cpuScouting.fallback);
  let best = pool[0],
    top = -1;
  for (const p of pool) {
    // Every club has its own board.
    const g = group(p.position);
    let thin = counts[g] < (g === "G" ? 2 : 5) ? 1.5 : 0;
    let peak: number,
      now: number,
      extra = 0;
    if (legacy) {
      peak = promise(p);
      now = quality(p);
      extra = (noise(p.id + turn.clubId, 7) - 0.5) * 8;
    } else if (books) {
      const opinion = draftOpinion(l, books[turn.clubId]?.players[p.id]);
      if (priority) thin = priority(spotOf(p), opinion.confidence);
      // All unseen players share a neutral fallback. Only position, need and
      // the independent tie break can distinguish them until a visit.
      peak = qualityOf(opinion.peak);
      now = qualityOf(opinion.now);
    } else {
      const rating = skill(p);
      const view = estimate(l, p, `club:${turn.clubId}`, rating, cpuScouting.coverage, 1);
      if (priority) thin = priority(spotOf(p), firstConfidence(rating, cpuScouting.coverage));
      peak = qualityOf(boundEstimate(view.peak));
      now = qualityOf(boundEstimate(view.now));
    }
    const v = peak * 0.62 + now * 0.38 + thin + extra - (g === "G" ? 3 : 0);
    if (v > top || (priority && v === top && evenly(p.id, best.id) < 0)) [best, top] = [p, v];
  }
  return best;
}
/** Whom the assistant takes for the user: the first one left on the shortlist, or else the scouts' choice */
function assistantsChoice(l: League) {
  const [first] = listed(l);
  if (first) return l.players[first];
  return l.players[clubBoard(l)[0].id];
}
/** Other clubs pick until the user is on the clock or the draft is over. all also picks for the user. */
export function runDraft(l: League, all = false): League {
  const n = structuredClone(l);
  if (!n.draft) throw Error("The draft is not open.");
  // The scouting pool changes on every turn. The pre-draft roster does not.
  let table: Map<string, Need[]> | null = null;
  const tracked = trackedDraftPicks(n);
  for (let t = onClock(n); t && (all || t.clubId !== n.user); t = onClock(n))
    take(
      n,
      t,
      t.clubId === n.user
        ? assistantsChoice(n)
        : clubsChoice(n, t, legacyClass(n) ? null : (table ??= needs(n, "Media"))),
      tracked,
    );
  return n;
}
/** One pick of another club */
export function nextPick(l: League): League {
  const t = onClock(l);
  if (!t) throw Error("The draft is not open.");
  if (t.clubId === l.user) throw Error("You are on the clock.");
  const n = structuredClone(l);
  take(n, t, clubsChoice(n, t, legacyClass(n) ? null : needs(n, "Media")));
  return n;
}
export function draftPlayer(l: League, playerId: string): League {
  const t = onClock(l);
  if (!t || t.clubId !== l.user) throw Error("You are not on the clock.");
  if (!l.players[playerId] || !availableAtDraft(l, l.players[playerId]))
    throw Error("That player is already taken.");
  const n = structuredClone(l);
  take(n, t, n.players[playerId]);
  tell(
    n,
    "Scouting",
    `${n.players[playerId].name} drafted`,
    `${pickLabel(
      n,
      n.picks.find((k) => k.id === t.pickId)!,
    )}, ${t.overall} overall. Offer a contract in Contracts & Cap under Draft rights.`,
    playerId,
  );
  return n;
}
