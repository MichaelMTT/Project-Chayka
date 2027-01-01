import { availableAtDraft } from "./draftEligibility.mts";
import { addDays, group } from "./core.mts";
import { seasonDates } from "./create.mts";
import { draftPriorities, needs, spotOf, type Spot } from "./draftRoom.mts";
import { standings } from "./records.mts";
import { boardScore, legacyClass, listed, prospects, report } from "./scouting.mts";
import { evenly, publicTalk } from "./scoutViews.mts";
import type { League, Mock, MockPick, Player } from "./types.mts";

/**
 * Mock drafts: who the media, and the user's own staff, expect in the first round. A mock is written
 * from what is known that day and never changes. It uses public opinion or the user's reports, the
 * order of the clubs and who owns the picks. It never looks at another club's board or at a true
 * potential, draws nothing at random and changes nothing about the draft. Sizes are our own design.
 */
export const mockers = ["Media", "Staff"] as const;
export const stages = ["Midseason", "Deadline", "Draft"] as const;
/** Clubs take goalies later than their rating says */
export const GOALIE = 3;

/** The day a version is written. The last one comes when the order is known, before the first pick. */
export const mockDays = (season: number): Record<Mock["stage"], string> => ({
  Midseason: `${season + 1}-01-15`,
  // The day after, so that every trade counts
  Deadline: addDays(seasonDates(season).deadline, 1),
  Draft: seasonDates(season).draft,
});

/** How much the public has seen: coverage, and how often. The first is what pages say about everyone. */
const seen: Record<Mock["stage"], [coverage: number, looks: number]> = {
  Midseason: [0, 1],
  Deadline: [30, 2],
  Draft: [60, 3],
};

/** The clubs whose first-round picks come first. By the standings until the order is set. */
const orderNow = (l: League) =>
  l.draft?.order ??
  standings(l)
    .map((r) => r.clubId)
    .reverse();

/** The first round as one side expects it today */
export function mockRound(
  l: League,
  by: Mock["by"],
  stage: Mock["stage"] = "Midseason",
): MockPick[] {
  const talk = (p: Player) => {
    const { now, peak } = publicTalk(l, p, ...seen[stage]);
    return boardScore(now, peak, null);
  };
  const pool = prospects(l).map((p) => {
    const view = by === "Staff" ? report(l, p) : null;
    return {
      p,
      value: (view?.rank ?? talk(p)) / 2,
      confidence: view?.confidence ?? ("Low" as const),
    };
  });
  const legacy = legacyClass(l);
  const table = needs(l, by);
  const filled = new Map<string, Spot[]>();
  const mine = by === "Staff" ? listed(l) : [];
  const year = l.season + 1,
    taken = new Set<string>();
  return orderNow(l).flatMap((original): MockPick[] => {
    const owner =
      l.picks.find((k) => k.year === year && k.round === 1 && k.original === original)?.owner ??
      original;
    const prior = filled.get(owner) ?? [];
    const priority = draftPriorities(l, owner, table.get(owner)!, prior);
    const mineOnClock = by === "Staff" && owner === l.user;
    let best: Player | undefined;
    // The staff know whom the user wants.
    if (owner === l.user) best = l.players[mine.find((id) => !taken.has(id)) ?? ""];
    if (!best) {
      let top = -Infinity;
      for (const { p, value, confidence } of pool) {
        if (taken.has(p.id)) continue;
        const extra = mineOnClock && legacy ? 0 : priority(spotOf(p), confidence);
        const v = value + extra - (!mineOnClock && group(p.position) === "G" ? GOALIE : 0);
        if (v > top || (v === top && best && evenly(p.id, best.id) < 0)) [best, top] = [p, v];
      }
    }
    if (!best) return [];
    taken.add(best.id);
    const spot = spotOf(best);
    filled.set(owner, [...prior, spot]);
    return [[original, owner, best.id, priority(spot, "High") > 0 ? 1 : 0]];
  });
}

/** Whether the user's staff know anything the media do not */
const staffKnow = (l: League) =>
  Object.keys(legacyClass(l) ? l.scouting.knowledge : (l.scouting.views ?? {})).some(
    (id) => l.players[id] && availableAtDraft(l, l.players[id]),
  );

/** Writes the versions that are due today. Returns whether there are new ones. */
export function writeMocks(l: League): boolean {
  const stage = stages.find((s) => mockDays(l.season)[s] === l.date);
  if (!stage || !prospects(l).length || l.draft?.made.length) return false;
  if (l.scouting.mocks?.some((m) => m.stage === stage)) return false;
  for (const by of mockers)
    if (by === "Media" || staffKnow(l))
      (l.scouting.mocks ??= []).push({ by, stage, date: l.date, picks: mockRound(l, by, stage) });
  return true;
}

export const mocksBy = (l: League, by: Mock["by"]) =>
  (l.scouting.mocks ?? []).filter((m) => m.by === by);

export type Outcome = {
  /** Where the prospect really went. Null for someone nobody took. */
  went: Map<string, { overall: number; clubId: string; round: number }>;
  /** Named someone who went in the first round */
  first: number;
  /** Named the right club for someone in the first round */
  club: number;
  picks: number;
};
/** The mock against the real draft, once its first round is over */
export function outcome(l: League, m: Mock): Outcome | null {
  const year = l.season + 1,
    went: Outcome["went"] = new Map();
  let made = 0;
  for (const p of Object.values(l.players))
    if (p.drafted?.year === year) {
      if (p.drafted.round === 1) made++;
      went.set(p.id, p.drafted);
    }
  if (made < l.clubs.length) return null;
  const real = m.picks.map(([, owner, id]) => ({ owner, at: went.get(id) }));
  const first = real.filter((x) => x.at?.round === 1);
  return {
    went,
    first: first.length,
    club: first.filter((x) => x.at!.clubId === x.owner).length,
    picks: m.picks.length,
  };
}

/** For checkLeague: whether the kept mock drafts are sound */
export function validMocks(v: unknown, l: Pick<League, "date" | "clubs">): boolean {
  if (!Array.isArray(v) || v.length > mockers.length * stages.length) return false;
  const clubs = new Set(l.clubs.map((c) => c.id)),
    seen = new Set<string>();
  return v.every((m) => {
    if (!m || typeof m !== "object" || !mockers.includes(m.by) || !stages.includes(m.stage))
      return false;
    const key = m.by + m.stage;
    if (seen.has(key)) return false;
    seen.add(key);
    return (
      typeof m.date === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(m.date) &&
      m.date <= l.date &&
      Array.isArray(m.picks) &&
      m.picks.length <= clubs.size &&
      m.picks.every(
        (k: unknown) =>
          Array.isArray(k) &&
          k.length === 4 &&
          clubs.has(k[0]) &&
          clubs.has(k[1]) &&
          typeof k[2] === "string" &&
          (k[3] === 0 || k[3] === 1),
      ) &&
      new Set(m.picks.map((k: MockPick) => k[2])).size === m.picks.length
    );
  });
}
