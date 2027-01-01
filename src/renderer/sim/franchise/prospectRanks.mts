import { evenly } from "./scoutViews.mts";
import type { Confidence } from "./types.mts";

export type ProspectEligibility = "eligible" | "ineligible" | "unknown" | "watchlist-only";

type ProductionSource = "ncaa-d1-snapshot" | "career-results";
type ProspectIdentity = Readonly<{
  id: string;
  name: string;
  position: string | null;
  team: string | null;
  league: string | null;
  year: number;
  eligibility: ProspectEligibility;
}>;

export type ProspectInput = ProspectIdentity &
  Readonly<{
    /** An opinion from actual club observations, with positive coverage. */
    observedOn?: string;
    publicAsOf?: string;
    publicSource?: ProductionSource;
    observedScore?: number | null;
    observedKnowledge?: number | null;
    observedConfidence?: Confidence | null;
    /** An independently modeled public opinion. */
    publicScore?: number | null;
  }>;

export type ProspectRank = ProspectIdentity &
  Readonly<{
    observedOn: string | null;
    publicAsOf: string | null;
    publicSource: ProductionSource | null;
    orgRank: number | null;
    publicRank: number | null;
    confidence: Confidence | null;
    rankMovement: number | null;
  }>;

export type ProspectRankView = "org-top-100" | "public-top-100" | "all-eligible";

function hasKnowledge(input: ProspectInput) {
  const known = input.observedKnowledge ?? 0;
  return Number.isFinite(known) && known > 0 && known <= 100;
}

function ranksOf(
  eligible: readonly ProspectInput[],
  scoreOf: (input: ProspectInput) => number | null | undefined,
) {
  const scored = eligible.flatMap((input) => {
    const score = scoreOf(input);
    return typeof score === "number" && Number.isFinite(score) ? [{ id: input.id, score }] : [];
  });
  scored.sort((a, b) => b.score - a.score || evenly(a.id, b.id));
  return new Map(scored.map(({ id }, index) => [id, index + 1]));
}

/** Project one row per canonical identity and draft year, with no source scores in the result. */
export function rankProspects(inputs: readonly ProspectInput[]): ProspectRank[] {
  const byYear = new Map<number, ProspectInput[]>();
  for (const input of inputs) {
    const year = byYear.get(input.year) ?? [];
    year.push(input);
    byYear.set(input.year, year);
  }

  const ranked: ProspectRank[] = [];
  for (const [year, entries] of byYear) {
    const eligible = entries.filter((input) => input.eligibility === "eligible");
    const org = ranksOf(eligible, (input) => (hasKnowledge(input) ? input.observedScore : null));
    const publicRanks = ranksOf(eligible, (input) => input.publicScore);

    for (const input of entries) {
      const { id, name, position, team, league, eligibility } = input;
      ranked.push({
        id,
        name,
        position,
        team,
        league,
        year,
        eligibility,
        observedOn: hasKnowledge(input) ? (input.observedOn ?? null) : null,
        publicSource: publicRanks.has(id) ? (input.publicSource ?? null) : null,
        publicAsOf: publicRanks.has(id) ? (input.publicAsOf ?? null) : null,
        orgRank: org.get(id) ?? null,
        publicRank: publicRanks.get(id) ?? null,
        confidence: hasKnowledge(input) ? (input.observedConfidence ?? null) : null,
        rankMovement: null,
      });
    }
  }

  return ranked.sort(
    (a, b) =>
      a.year - b.year || (a.orgRank ?? Infinity) - (b.orgRank ?? Infinity) || evenly(a.id, b.id),
  );
}

/** Keep whole-class ranks when switching views. All Eligible includes unranked candidates. */
export function selectProspectRanks(
  ranks: readonly ProspectRank[],
  year: number,
  view: ProspectRankView = "all-eligible",
): ProspectRank[] {
  const eligible = ranks.filter((row) => row.year === year && row.eligibility === "eligible");
  if (view === "all-eligible") return eligible;

  const field = view === "org-top-100" ? "orgRank" : "publicRank";
  return eligible
    .flatMap((row) => {
      const rank = row[field];
      return rank !== null && rank <= 100 ? [{ row, rank }] : [];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ row }) => row);
}

// Use the full board before limiting a view or filtering by team or position.
export function publicCoverage(ranks: readonly ProspectRank[], year: number) {
  const eligible = selectProspectRanks(ranks, year, "all-eligible");
  const covered = eligible.filter((r) => r.publicRank !== null);
  const sources = new Set(covered.map((r) => r.publicSource));
  const dates = new Set(covered.map((r) => r.publicAsOf));
  return {
    year,
    eligible: eligible.length,
    covered: covered.length,
    unranked: eligible.length - covered.length,
    source: sources.size === 1 ? covered[0].publicSource : null,
    asOf: dates.size === 1 ? covered[0].publicAsOf : null,
  };
}
