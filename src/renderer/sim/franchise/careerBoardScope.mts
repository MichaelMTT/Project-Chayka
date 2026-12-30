import {
  aggregateCareer,
  type CareerDevelopment,
  type CareerDraft,
  type CareerSnapshot,
} from "./careerMetrics.mts";
import type { Overtime } from "./eras.mts";

type Scope = { club?: string; era?: Overtime };
type Story = CareerDevelopment | CareerDraft;

export function careerBoardClubs(s: CareerSnapshot): string[] {
  return [...new Set([s.clubName, ...s.seasons.map((season) => season.clubName)])];
}

const storySeason = (story: Story) =>
  "fromSeason" in story ? story.fromSeason : story.draftYear - 1;

function clubLabel(s: CareerSnapshot, clubId: string, year?: number): string | undefined {
  const rows = s.seasons.filter((r) => r.clubId === clubId);
  return (
    rows.find((r) => r.season === year)?.clubName ??
    rows[0]?.clubName ??
    (clubId === s.clubId ? s.clubName : undefined)
  );
}

/** Even a deleted save can label the story from the credited season rather than the latest club. */
export function careerStoryClub(s: CareerSnapshot | undefined, story: Story): string {
  return (s && clubLabel(s, story.clubId, storySeason(story))) ?? story.clubId.toUpperCase();
}

function storyInScope(s: CareerSnapshot, story: Story, { club, era }: Scope) {
  const year = storySeason(story);
  if (club && clubLabel(s, story.clubId, year) !== club) return false;
  if (!era) return true;
  const row = s.seasons.find((r) => r.season === year && r.clubId === story.clubId);
  return row ? row.era === era : s.seasons.length > 0 && s.seasons.every((r) => r.era === era);
}

/** Presentation only. Retain one summary per save even if the club has two appointments. */
export function careerBoardSnapshot(s: CareerSnapshot, scope: Scope): CareerSnapshot | null {
  const { club, era } = scope;
  if (!club && !era) return s;
  const seasons = s.seasons.filter(
    (r) => (!club || r.clubName === club) && (!era || r.era === era),
  );
  if (!seasons.length && (s.seasons.length || era || club !== s.clubName)) return null;
  return {
    ...s,
    seasons,
    development: s.development.filter((story) => storyInScope(s, story, scope)),
    draft: s.draft.filter((story) => storyInScope(s, story, scope)),
  };
}

const standingsGap = "Some seasons lack complete standings for comparison.";

function missingInScope(s: CareerSnapshot, { club, era }: Scope) {
  const latest = s.seasons.reduce((year, r) => Math.max(year, r.season), -1);
  const tenures = s.tenures ?? [{ clubId: s.clubId, fromSeason: s.startYear }];
  return tenures.some(({ clubId, fromSeason }, i) => {
    if (club && clubLabel(s, clubId, fromSeason) !== club) return false;
    const until = (tenures[i + 1]?.fromSeason ?? latest + 1) - 1;
    const rows = s.seasons.filter(
      (r) => r.clubId === clubId && r.season >= fromSeason && r.season <= until,
    );
    const knownEras = rows.length ? rows : s.seasons;
    if (era && (!knownEras.length || knownEras.some((r) => r.era !== era))) return false;
    return rows.length < until - fromSeason + 1;
  });
}

export function careerBoardTotals(snapshots: CareerSnapshot[], scope: Scope) {
  if (!scope.club && !scope.era) return aggregateCareer(snapshots);
  // Choose the newest copy before projecting, so an older copy cannot revive a filtered-out stint.
  const newest = new Map<string, CareerSnapshot>();
  for (const s of snapshots)
    if (!newest.has(s.careerId) || newest.get(s.careerId)!.date < s.date) newest.set(s.careerId, s);
  const matched = [...newest.values()].flatMap((source) => {
    const view = careerBoardSnapshot(source, scope);
    return view ? [{ source, view }] : [];
  });
  const result = aggregateCareer(matched.map((r) => r.view));
  // The full-career gap check assumes a contiguous timeline. Excluded appointments are intentional.
  const missing =
    matched.some(({ source }) => missingInScope(source, scope)) ||
    result.seasons.some(
      (s) =>
        s.completed && (!s.regular || s.regular.pointsPct === null || s.leaguePointsPct === null),
    );
  if (missing === result.gaps.includes(standingsGap)) return result;
  return {
    ...result,
    gaps: missing ? [standingsGap, ...result.gaps] : result.gaps.filter((g) => g !== standingsGap),
  };
}
