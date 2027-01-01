import { simulationId } from "./careerIdentity.mts";
import { clamp, daysBetween, overall } from "./core.mts";
import { learning } from "./growth.mts";
import type { Confidence, League, Player, ScoutView } from "./types.mts";

// Opinion model in displayed rating points. Coverage is a fraction here.
const model = {
  quality: { from: 40, span: 50 },
  bias: [3, 2],
  blind: [5, 3],
  look: { error: [8, 4], coverage: 0.7, average: 4, days: 45 },
  outlier: { chance: [0.06, 0.05], from: 15, count: 10 },
  now: 0.5,
  halfWidth: { base: 5.5, coverage: 5, quality: 1.5, look: 0.5, extraLooks: 2 },
  combine: { weight: 0.5, halfLife: 180, disagreement: 0.5, age: 6 },
  confidence: {
    base: 15,
    quality: 35,
    coverage: 20,
    look: 8,
    extraLooks: 3,
    disagreement: 2,
    age: 30,
    min: 5,
    max: 95,
    moderate: 45,
    high: 70,
  },
  // Before a visit there is only the public talk: a weak scout's first impression, in a wide range.
  baseline: { rating: 40, now: 7, peak: 16 },
  // Learning lives on a -1 to 1 scale. Save it to two decimal places as an integer.
  learns: { error: [0.55, 0.3], coverage: 0.5, precision: 100, threshold: 0.4 },
  cpu: { coverage: 85, fallback: 60 },
  scale: { min: 30, max: 99 },
} as const;

export const lookDays = model.look.days;
export const cpuScouting = model.cpu;

/** A 32-bit FNV-1a pass with a Murmur3 avalanche. Encode each field separately. */
function hash(fields: readonly (string | number)[]) {
  const key = JSON.stringify(fields);
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) + 0.5;
}

const uniform = (...fields: (string | number)[]) => hash(fields) / 2 ** 32;
export function scoutNormal(...fields: (string | number)[]) {
  const a = uniform(...fields, 0);
  const b = uniform(...fields, 1);
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
}

/** Order for prospects the scouts rate alike. Ids would give them away: a class is made best first. */
export const evenly = (a: string, b: string) =>
  hash([a, "tie"]) - hash([b, "tie"]) || a.localeCompare(b);

export const quality = (rating: number) =>
  clamp((rating - model.quality.from) / model.quality.span, 0, 1);
export const bestAfter = ([base, drop]: readonly [number, number], q: number) => base - drop * q;
export const career = (l: League) => [simulationId(l), l.config.seed];

export function estimate(
  l: League,
  p: Player,
  scout: string,
  rating: number,
  coverage: number,
  looks: number,
) {
  const q = quality(rating),
    c = coverage / 100;
  const key = [...career(l), scout];
  const pair = [...key, p.id];
  const count = Math.min(looks, model.look.average);
  let average = 0;
  for (let i = 0; i < count; i++) average += scoutNormal(...pair, "look", i) / count;
  const error =
    bestAfter(model.bias, q) * scoutNormal(...key, "bias") +
    bestAfter(model.blind, q) * scoutNormal(...pair, "blind") +
    bestAfter(model.look.error, q) * (1 - model.look.coverage * c) * average;
  const odd = model.outlier;
  const extreme =
    uniform(...pair, "outlier") < bestAfter(odd.chance, q)
      ? (uniform(...pair, "direction") < 0.5 ? -1 : 1) *
        (odd.from + Math.floor(odd.count * uniform(...pair, "size")))
      : 0;
  return {
    now: Math.round(overall(p) + model.now * error),
    peak: Math.round(p.potential + error + extreme),
  };
}

/** Refresh an opinion, retaining only the date of the last counted look and the latest observation. */
export function watch(l: League, p: Player, scout: string, rating: number, coverage: number) {
  const players = (l.scouting.views ??= {});
  const views = (players[p.id] ??= {});
  const previous = views[scout];
  const counted = !previous || daysBetween(previous[1], l.date) >= lookDays;
  const looks = (previous?.[5] ?? 0) + Number(counted);
  const { now, peak } = estimate(l, p, scout, rating, coverage, looks);
  const rule = model.learns;
  const by =
    learning(p) +
    (bestAfter(rule.error, quality(rating)) *
      (1 - (rule.coverage * coverage) / 100) *
      scoutNormal(...career(l), scout, p.id, "learns", looks)) /
      Math.sqrt(Math.min(looks, model.look.average));
  views[scout] = [
    l.date,
    counted ? l.date : previous![1],
    now,
    peak,
    Math.round(clamp(by, -1, 1) * rule.precision),
    looks,
    rating,
    coverage,
  ];
}

export function newestView(views: Record<string, ScoutView> | undefined) {
  let newest: string | null = null;
  for (const [watched] of Object.values(views ?? {}))
    if (!newest || watched > newest) newest = watched;
  return newest;
}

/** Shift the full interval back onto the scale when it crosses either end. */
export function scoutRange(centre: number, half: number): [number, number] {
  const { min, max } = model.scale;
  const width = Math.min(Math.round(half * 2), max - min);
  const low = clamp(Math.round(centre - width / 2), min, max - width);
  return [low, low + width];
}

export const boundEstimate = (value: number) => clamp(value, model.scale.min, model.scale.max);

/** Public opinion of a prospect, now and at the peak. It settles as more people have seen them. */
export function publicTalk(l: League, p: Player, coverage = 0, looks = 1) {
  return estimate(l, p, "public", model.baseline.rating, coverage, looks);
}

/** What everyone says about a prospect none of the club's scouts has watched. It can be wrong. */
export function baseline(l: League, p: Player) {
  const half = model.baseline;
  const { now, peak } = publicTalk(l, p);
  return {
    estimate: [now, peak] as [number, number],
    now: scoutRange(now, half.now),
    ceiling: scoutRange(peak, half.peak),
    learns: null,
    confidence: "Low" as const,
    watched: null,
  };
}

export function confidenceWord(score: number): Confidence {
  const c = model.confidence;
  return score < c.moderate ? "Low" : score < c.high ? "Moderate" : "High";
}

/** J26 confidence with one opinion, one visit, no disagreement and no elapsed time. */
export function firstConfidence(rating: number, coverage: number) {
  const c = model.confidence;
  return confidenceWord(c.base + c.quality * quality(rating) + (c.coverage * coverage) / 100);
}

export function learningWord(by: number) {
  const threshold = model.learns.threshold;
  return by > threshold
    ? ("Quickly" as const)
    : by < -threshold
      ? ("Slowly" as const)
      : ("Usual" as const);
}

export const observationWeight = (watched: string, date: string) =>
  2 ** (-Math.max(0, daysBetween(watched, date)) / model.combine.halfLife);
/** Combine saved opinions, including any from scouts who have left the club. */
export function combineViews(
  l: League,
  views: Record<string, ScoutView>,
  watched: string,
  coverage: number,
  tells: boolean,
) {
  const rule = model.combine;
  const freshness = observationWeight(watched, l.date);
  const opinions = Object.values(views).map(([date, , now, peak, learns, looks, rating, seen]) => {
    const q = quality(rating),
      width = model.halfWidth;
    // Relative freshness gives the same weighted averages even for very old opinions.
    return {
      weight: (rule.weight + q) * 2 ** (-daysBetween(date, watched) / rule.halfLife),
      half:
        width.base +
        width.coverage * (1 - seen / 100) +
        width.quality * (1 - q) -
        width.look * Math.min(width.extraLooks, looks - 1),
      now,
      peak,
      learns,
      q,
      looks,
    };
  });
  const total = opinions.reduce((sum, v) => sum + v.weight, 0);
  const mean = (value: (v: (typeof opinions)[number]) => number) =>
    opinions.reduce((sum, v) => sum + value(v) * v.weight, 0) / total;
  const peak = mean((v) => v.peak);
  const disagreement = Math.sqrt(mean((v) => (v.peak - peak) ** 2));
  const half = mean((v) => v.half) + rule.disagreement * disagreement + rule.age * (1 - freshness);
  const c = model.confidence;
  const score = clamp(
    c.base +
      c.quality * mean((v) => v.q) +
      (c.coverage * coverage) / 100 +
      c.look * mean((v) => Math.min(c.extraLooks, v.looks - 1)) -
      c.disagreement * disagreement -
      c.age * (1 - freshness),
    c.min,
    c.max,
  );
  const now = mean((v) => v.now);
  return {
    estimate: [now, peak] as [number, number],
    now: scoutRange(now, model.now * half),
    ceiling: scoutRange(peak, half),
    learns: tells ? learningWord(mean((v) => v.learns) / model.learns.precision) : null,
    confidence: confidenceWord(score),
    watched,
  };
}
