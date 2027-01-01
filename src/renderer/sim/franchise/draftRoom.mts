import { ageOf, clubOf, endsIn, group, overall } from "./core.mts";
import { restricted } from "./market.mts";
import { projections } from "./projections.mts";
import { boardScore, legacyClass, prospects, report, TELLS } from "./scouting.mts";
import { boundEstimate, evenly, learningWord } from "./scoutViews.mts";
import type { Confidence, League, Player, Staff } from "./types.mts";

/**
 * The draft room: what each scout thinks alone, and what the club will need. Everything is read
 * from saved opinions and the staff's projections, so nothing here knows a true potential and nothing
 * is saved. CPU picks use public depth with private prospect grades. All sizes are our own design.
 */

// Boards
export type Verdict = {
  /** Place among the prospects this scout has watched */
  rank: number;
  /** One scout's own estimate of the potential */
  peak: number;
  watched: string;
};
export type Split = {
  /** By scout. Someone who has not watched the prospect has no place here. */
  by: Record<string, Verdict>;
  /** Points between the highest and the lowest estimate, once two have watched the prospect */
  apart: number | null;
  /** The scout whose estimate stands alone, above or below the others */
  alone: { scoutId: string; higher: boolean } | null;
};
/** Points between two estimates from which the scouts disagree */
export const DISAGREE = 12;
export const scoutsOf = (l: League): Staff[] =>
  l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");

/** The board of every scout, by prospect */
export function scoutBoards(l: League): Map<string, Split> {
  const out = new Map<string, Split>();
  if (legacyClass(l)) return out;
  const views = l.scouting.views ?? {},
    pool = prospects(l).filter((p) => views[p.id]);
  for (const p of pool) out.set(p.id, { by: {}, apart: null, alone: null });
  for (const s of scoutsOf(l)) {
    const list = pool.flatMap((p) => {
      const v = views[p.id][s.id];
      if (!v) return [];
      const [watched, , now, peak, learns, , , coverage] = v;
      const word = coverage >= TELLS ? learningWord(learns / 100) : null;
      return { id: p.id, watched, peak: boundEstimate(peak), score: boardScore(now, peak, word) };
    });
    list.sort((a, b) => b.score - a.score || evenly(a.id, b.id));
    list.forEach(({ id, watched, peak }, i) => {
      out.get(id)!.by[s.id] = { rank: i + 1, peak, watched };
    });
  }
  for (const x of out.values()) {
    const list = Object.entries(x.by).sort(([, a], [, b]) => b.peak - a.peak);
    if (list.length < 2) continue;
    const peak = (i: number) => list.at(i)![1].peak;
    x.apart = peak(0) - peak(-1);
    if (x.apart < DISAGREE || list.length < 3) continue;
    // Alone means the others are closer to each other than to this scout.
    const above = peak(0) - peak(1),
      below = peak(-2) - peak(-1);
    if (above !== below)
      x.alone = { scoutId: (above > below ? list[0] : list.at(-1)!)[0], higher: above > below };
  }
  return out;
}

// Needs
export const spots = ["C", "W", "D", "G"] as const;
export type Spot = (typeof spots)[number];
export const spotNames: Record<Spot, string> = {
  C: "Centres",
  W: "Wingers",
  D: "Defensemen",
  G: "Goalies",
};
/** Who dresses at each position */
const dress: Record<Spot, number> = { C: 4, W: 8, D: 6, G: 2 };
/** Years until a draft class can help */
export const AHEAD = 3;
/** The rating of someone a club can always find */
const ANYONE = 68;
/** From this age a player is counted a point lower for each year, and from `DONE` not at all */
const AGEING = 31,
  DONE = 38;
/** Age by which a young player is counted at the level the staff project */
const GROWN = 27;
/** Share of the clubs at the bottom that are thin, and at the top that are deep */
const SHARE = 0.25;
export type Need = {
  spot: Spot;
  level: "Thin" | "Fine" | "Deep";
  /** Place among all clubs today, and looking ahead */
  now: number;
  place: number;
  clubs: number;
  why: string[];
};
const owned = (p: Player) => !!p.clubId && ["club", "minors", "rights"].includes(p.status);
/** Whose contract ends this summer and who may then sign anywhere. They count for half. */
const leaving = (l: League, p: Player) =>
  p.status !== "rights" && !restricted(l, p) && endsIn(l, p) <= l.season + 1;

/** The best on the roster today */
const first = (list: Player[], n: number) =>
  list
    .filter((p) => p.status === "club")
    .sort((a, b) => overall(b) - overall(a))
    .slice(0, n);
/** An empty place counts as someone a club can always find. */
const average = (list: Player[], n: number) =>
  (list.reduce((sum, p) => sum + overall(p), 0) + (n - list.length) * ANYONE) / n;
/** What a club will need when this draft class arrives, for every club and position */
export function needs(l: League, by: "Staff" | "Media" = "Staff"): Map<string, Need[]> {
  // Public depth holds young players at their published level. Private staff growth
  // forecasts may inform our board, never a newspaper or an opposing GM.
  const guess = by === "Staff" ? projections(l) : null;
  const selected = new Set(l.draft?.made.map((m) => m.playerId));
  const books = new Map(
    l.clubs.map((c) => [c.id, { C: [], W: [], D: [], G: [] } as Record<Spot, Player[]>]),
  );
  for (const p of Object.values(l.players))
    if (owned(p) && !selected.has(p.id) && !(by === "Media" && p.status === "rights"))
      books.get(p.clubId!)?.[group(p.position) as Spot].push(p);
  /** A rating three years from now, from the chosen perspective */
  const later = (p: Player) => {
    const now = overall(p),
      age = ageOf(l, p),
      then = age + AHEAD;
    if (then >= DONE) return ANYONE;
    const grown =
      guess && age < GROWN ? (guess(p).middle - now) * Math.min(1, AHEAD / (GROWN - age)) : 0;
    const level = now + grown - Math.max(0, then - AGEING + 1);
    return Math.max(ANYONE, leaving(l, p) ? (level + ANYONE) / 2 : level);
  };
  const out = new Map<string, Need[]>(l.clubs.map((c) => [c.id, []]));
  for (const spot of spots) {
    const n = dress[spot];
    const today = l.clubs
      .map((c) => ({ id: c.id, level: average(first(books.get(c.id)![spot], n), n) }))
      .sort((a, b) => b.level - a.level || a.id.localeCompare(b.id))
      .map((c) => c.id);
    const table = l.clubs
      .map((c) => {
        const best = books
          .get(c.id)!
          [spot].map(later)
          .sort((a, b) => b - a)
          .slice(0, n);
        while (best.length < n) best.push(ANYONE);
        return { id: c.id, level: best.reduce((a, b) => a + b, 0) / n };
      })
      .sort((a, b) => b.level - a.level || a.id.localeCompare(b.id));
    const edge = Math.max(1, Math.round(table.length * SHARE));
    table.forEach(({ id }, i) => {
      out.get(id)!.push({
        spot,
        level: i < edge ? "Deep" : i >= table.length - edge ? "Thin" : "Fine",
        now: today.indexOf(id) + 1,
        place: i + 1,
        clubs: table.length,
        why: reasons(l, books.get(id)![spot], n),
      });
    });
  }
  return out;
}
/** What stands out at a position, in plain facts the user can check */
function reasons(l: League, list: Player[], n: number): string[] {
  const now = first(list, n);
  const old = now.filter((p) => ageOf(l, p) >= AGEING).length,
    ends = now.filter((p) => leaving(l, p)).length,
    young = list.filter((p) => ageOf(l, p) < 23).length;
  return [
    ...(now.length < n ? [`Only ${now.length} on the roster`] : []),
    ...(old ? [`${old} of the first ${n} ${old === 1 ? "is" : "are"} ${AGEING} or older`] : []),
    ...(ends ? [`${ends} can leave this summer`] : []),
    young ? `${young} under 23` : "Nobody under 23",
  ];
}
export const needsOf = (l: League, clubId: string) => needs(l).get(clubId)!;
/** Positions where a prospect would fill a gap */
export const thinAt = (list: Need[]) =>
  new Set(list.filter((x) => x.level === "Thin").map((x) => x.spot));
export const spotOf = (p: Player) => group(p.position) as Spot;

/** One close-call allowance per position per draft. Do not count a newly selected
 * prospect as an established roster player, or give their new club sight of the true ceiling. */
export function draftPriorities(l: League, owner: string, list: Need[], covered: Spot[] = []) {
  const picked = new Set(covered);
  for (const pick of l.draft?.made ?? [])
    if (pick.clubId === owner && l.players[pick.playerId])
      picked.add(spotOf(l.players[pick.playerId]));
  const plan = l.config.nhlRules && l.config.clubIdentity ? clubOf(l, owner).plan : "Building";
  const soon = plan === "Contending" ? 0.75 : plan === "Rebuilding" ? 0.25 : 0.5;
  const bonus = new Map<Spot, number>();
  for (const row of list) {
    const now = row.now > row.clubs - Math.max(1, Math.round(row.clubs * SHARE));
    if (!picked.has(row.spot))
      bonus.set(row.spot, (now ? soon : 0) + (row.level === "Thin" ? 1 - soon : 0));
  }
  return (spot: Spot, confidence: Confidence) =>
    (bonus.get(spot) ?? 0) * (confidence === "High" ? 1.5 : confidence === "Moderate" ? 1 : 0.25);
}

/** User's staff ranking before applying a manual shortlist. Keep consensus grades intact. */
export function clubBoard(l: League, list = needsOf(l, l.user)) {
  const priority = draftPriorities(l, l.user, list),
    legacy = legacyClass(l);
  return prospects(l)
    .map((p) => {
      const r = report(l, p);
      const extra = legacy ? 0 : priority(spotOf(p), r.confidence);
      return { id: p.id, value: r.rank / 2 + extra, extra };
    })
    .sort((a, b) => b.value - a.value || (legacy ? 0 : evenly(a.id, b.id)));
}
