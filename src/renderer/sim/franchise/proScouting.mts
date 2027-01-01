import { addDays, daysBetween, group, hit, yearsLeft } from "./core.mts";
import { proSample } from "./attributeEvidence.mts";
import { proKnowledge } from "./proKnowledge.mts";
import { legacyClass } from "./scouting.mts";
import { combineViews, lookDays } from "./scoutViews.mts";
import { sight } from "./specialities.mts";
import type { League, Player, ScoutView } from "./types.mts";

export type ProFilter = {
  role?: "PK" | "D" | "F" | "G";
  shot?: "L" | "R";
  maxHit?: number;
  minMinutes?: number;
  minYears?: number;
};

const eligible = (l: League, p: Player | undefined): p is Player =>
  !!p && !l.level && !!p.clubId && p.clubId !== l.user && p.status === "club" && !!p.contract;
const line = (l: League, p: Player) => {
  const s = l.stats[p.id];
  return s?.season === l.season &&
    !s.playoffs &&
    Number.isSafeInteger(s.gp) &&
    s.gp > 0 &&
    Number.isFinite(s.toi) &&
    s.toi > 0
    ? s
    : null;
};
// Diminishing evidence per additional game. Ten appearances give half coverage.
// One tuple, with coverage carried at full precision so new games can be distinguished.
const exposure = (l: League, p: Player) => {
  const games = line(l, p)?.gp ?? 0;
  return (100 * games) / (games + 10);
};
// Honor old review dates and cooldowns without showing private grades from legacy tuples.
const source = (l: League) => "pro:public:" + l.user;
const priorReview = (l: League, id: string) => {
  const views = l.scouting.views?.[id];
  return views?.[source(l)] ?? views?.["pro:" + l.user];
};

// These are current deployment facts. No scouting estimates or sale decisions enter this list.
export function proTargets(l: League, filters: ProFilter = {}) {
  return Object.values(l.players)
    .flatMap((p) => {
      if (!eligible(l, p)) return [];
      const cost = hit(p),
        years = yearsLeft(p);
      if (
        (filters.shot && filters.shot !== p.shoots) ||
        (filters.maxHit !== undefined && cost >= filters.maxHit) ||
        years < (filters.minYears ?? 0)
      )
        return [];
      const s = line(l, p),
        minutes = s ? s.toi / 60 / s.gp : null;
      const pk =
        s && p.position !== "G" && Number.isFinite(s.pkToi) && s.pkToi >= 0 && s.pkToi <= s.toi
          ? s.pkToi / s.gp
          : null;
      const killer = !!s && s.gp >= 10 && pk !== null && pk >= 60;
      const role = group(p.position);
      if (
        (filters.minMinutes && (minutes === null || minutes < filters.minMinutes)) ||
        (filters.role &&
          (filters.role === "PK"
            ? !killer
            : filters.role === "F"
              ? role !== "C" && role !== "W"
              : role !== filters.role))
      )
        return [];

      return [
        {
          id: p.id,
          name: p.name,
          teamId: p.clubId!,
          position: p.position,
          shot: p.shoots,
          years,
          cost,
          minutes,
          pk,
          killer,
          games: s?.gp ?? 0,
          watched: priorReview(l, p.id)?.[0],
        },
      ];
    })
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
export type ProRow = ReturnType<typeof proTargets>[number];

/** Public comparisons only, from the same filtered set. Retain handedness and the observed PK role. */
export function alternatives(rows: ProRow[], r: ProRow) {
  return rows
    .filter(
      (q) =>
        q.id !== r.id && q.position === r.position && q.shot === r.shot && (!r.killer || q.killer),
    )
    .sort((a, b) => Math.abs(a.cost - r.cost) - Math.abs(b.cost - r.cost))
    .slice(0, 3);
}
/** Compare a public role with the user's listed units, without assuming tactical fit. */
export function roleContext(l: League, r: ProRow) {
  if (!r.killer) return null;
  const units = l.clubs.find((c) => c.id === l.user)?.lines?.penaltyKill;
  if (!units?.length) return "Observed penalty killer. Set your units to compare roles.";
  const side = group(r.position) === "D" ? "D" : "F";
  const peers = new Set(
    units.flat().filter((id) => {
      const p = l.players[id];
      return (
        p?.clubId === l.user &&
        p.status === "club" &&
        p.shoots === r.shot &&
        (side === "D"
          ? group(p.position) === "D"
          : group(p.position) === "C" || group(p.position) === "W")
      );
    }),
  );
  const role =
    (r.shot === "R" ? "right" : "left") + "-shot " + (side === "D" ? "defender" : "forward");
  return peers.size
    ? "Your PK already lists " + peers.size + " " + role + (peers.size === 1 ? "." : "s.")
    : "Your PK has no " + role + ".";
}
export function reviewBlock(l: League, p: Player | undefined) {
  if (!eligible(l, p)) return "Choose an eligible player on another NHL roster.";
  if (legacyClass(l)) return "Reports open after the legacy draft class turns over.";
  if (!l.staff.some((s) => s.clubId === l.user && s.role === "Scout"))
    return "Hire a scout to request a report.";
  return null;
}

const gamesReviewed = (coverage: number) =>
  Math.round((10 * coverage) / Math.max(0.01, 100 - coverage));

// Apply the same evidence rule to new and pre-existing views. Judge credibility
// on the review date so a once-useful range stays visible as a dated opinion.
function supportsPeak(l: League, saved: ScoutView) {
  const [watched, , , , , , , coverage] = saved;
  if (gamesReviewed(coverage) < 10) return false;
  const atReview = l.date === watched ? l : { ...l, date: watched };
  return (
    combineViews(atReview, { [source(l)]: saved }, watched, coverage, false).confidence !== "Low"
  );
}

/** One club opinion, stored in the existing dated J26 view slot for this player.
 * Never write draft coverage. Current-class views expire together at camp. */
export function reviewPro(l: League, id: string): League {
  const p = l.players[id],
    block = reviewBlock(l, p);
  if (block) throw Error(block);
  const key = source(l),
    views = l.scouting.views,
    previous = priorReview(l, id);
  const coverage = exposure(l, p);
  if (previous && (daysBetween(previous[0], l.date) < lookDays || coverage <= previous[7]))
    return l;
  // Save a dated public midpoint. Zero is an unavailable sentinel, never displayed.
  // Without evidence of future improvement, project from the observed role alone.
  const now = proKnowledge(l, p)?.midpoint ?? 0;
  const opinion: ScoutView = [
    l.date,
    l.date,
    now,
    now,
    0,
    // A request without games tracks the cooldown but supplies no prior observation.
    previous && gamesReviewed(previous[7]) > 0 ? previous[5] + 1 : 1,
    sight(l, l.user, 0)(p),
    coverage,
  ];
  const sample = proSample(l, p);
  const prior = l.scouting.proSamples?.[id];
  // Repeat evidence belongs to the observed skill, not to the whole player.
  if (
    sample &&
    prior &&
    prior.club === l.user &&
    prior.season === sample.season &&
    prior.date === views?.[id]?.[key]?.[0] &&
    prior.games < sample.games
  ) {
    const repeated = (["shots", "draws", "saves"] as const).filter((skill) => {
      const before = prior[skill],
        after = sample[skill];
      if (!before || !after || after[0] < before[0] || after[1] - after[0] < before[1] - before[0])
        return false;
      return after[1] > before[1] || prior.repeated?.includes(skill);
    });
    if (repeated.length) sample.repeated = repeated;
  }
  return {
    ...l,
    scouting: {
      ...l.scouting,
      ...(sample ? { proSamples: { ...l.scouting.proSamples, [id]: sample } } : {}),
      views: { ...views, [id]: { ...views?.[id], [key]: opinion } },
    },
  };
}

// Broad scouting judgments in displayed points, never trade engine values.
// An impact player today can be expensive even on an expiring deal.
function costBand(now: number, peak: number, years: number) {
  const grade = now + Math.max(0, peak - now) * (years >= 2 ? 0.4 : 0.15);
  return grade >= 85 ? "Premium" : grade >= 79 ? "Regular" : "Depth";
}

/** Saved evidence only. Price uses today's publicly known contract control.
 * A report is advice for the user. It never feeds the responding club's verdict. */
export function proReport(l: League, id: string) {
  const p = l.players[id],
    key = source(l),
    saved = priorReview(l, id);
  if (!eligible(l, p) || !saved) return null;
  const [watched, , , , , looks, , coverage] = saved;
  const legacy = !l.scouting.views?.[id]?.[key];
  const now = legacy ? 0 : saved[2];
  const view = combineViews(l, { [key]: saved }, watched, coverage, false);
  const age = daysBetween(watched, l.date),
    stale = age >= lookDays * 2;
  const games = gamesReviewed(coverage);
  const newGames = exposure(l, p) > coverage;
  const range: [number, number] | null =
    now > 0 && supportsPeak(l, saved)
      ? [Math.max(now, view.ceiling[0]), Math.max(now, view.ceiling[1])]
      : null;
  const confidence = stale || !range ? "Low" : view.confidence;
  const [low, high] = range?.map((v) => costBand(now, v, yearsLeft(p))) ?? [];
  const estimate = confidence === "Low" ? null : low === high ? low : low + " to " + high;
  const plan = l.clubs.find((c) => c.id === l.user)?.plan;
  const advice = legacy
    ? "Older report. Request a new look after more games."
    : !range
      ? games < 10
        ? "A peak estimate needs at least 10 games at review."
        : "The scouts need more evidence to project a peak."
      : stale
        ? "Refresh this report before offering."
        : confidence === "Low"
          ? "Watch again before setting a price."
          : plan === "Rebuilding" && yearsLeft(p) < 2
            ? "Compare players under longer control."
            : low !== high
              ? "Compare alternatives before paying for upside."
              : "Explore a trade at the projected cost.";
  return {
    watched,
    age,
    stale,
    now: now || null,
    range,
    looks,
    confidence,
    estimate,
    advice,
    next: addDays(watched, lookDays),
    canReview: age >= lookDays && newGames,
    games,
    newGames,
  };
}
