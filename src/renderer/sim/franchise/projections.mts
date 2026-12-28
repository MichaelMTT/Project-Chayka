import { ageOf, clamp, overall } from "./core.mts";
import { learnsIn, likely, settled } from "./growth.mts";
import {
  bestAfter,
  career,
  confidenceWord,
  cpuScouting,
  quality,
  scoutNormal,
} from "./scoutViews.mts";
import type { Confidence, League, Player } from "./types.mts";

// Projection errors and widths are in displayed rating points.
const model = {
  youthFrom: 18,
  blind: [5, 3],
  review: [6, 3],
  ownError: 0.5,
  halfWidth: { base: 1.5, youth: 4, quality: 1, other: 1 },
  confidence: { base: 30, quality: 35, maturity: 30, own: 10 },
  learns: { error: [0.55, 0.3], min: -1, max: 1 },
  max: 99,
} as const;

type Projection = {
  range: [number, number];
  confidence: Confidence | null;
  learns: number;
  middle: number;
};

/** The user's staff estimate a player's peak. Camp brings a new review of the same player. */
export function projections(l: League): (p: Player) => Projection {
  const scouts = l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");
  const rating = scouts.length
    ? scouts.reduce((sum, s) => sum + s.rating, 0) / scouts.length
    : cpuScouting.fallback;
  const q = quality(rating);
  const club = [...career(l), `club:${l.user}`];
  const { halfWidth, confidence, learns } = model;
  return (p) => {
    const now = overall(p);
    const age = ageOf(l, p);
    const settledAge = settled(p);
    if (p.status === "retired" || age >= settledAge)
      return { range: [now, now], middle: now, confidence: null, learns: 0 };

    const youth = clamp((settledAge - age) / (settledAge - model.youthFrom), 0, 1);
    const own = p.clubId === l.user;
    const by = own ? model.ownError : 1;
    const key = [...club, p.id];
    const error =
      youth *
      (bestAfter(model.blind, q) * scoutNormal(...key, "blind") +
        bestAfter(model.review, q) * by * scoutNormal(...key, "review", l.season));
    const centre = likely(l, p) + error;
    const half =
      halfWidth.base +
      youth * (halfWidth.youth + halfWidth.quality * (1 - q) + (own ? 0 : halfWidth.other));
    const low = now === model.max ? now : clamp(Math.round(centre - half), now, model.max - 1);
    const high = now === model.max ? now : clamp(Math.round(centre + half), low + 1, model.max);
    return {
      range: [low, high],
      middle: (low + high) / 2,
      confidence: confidenceWord(
        confidence.base +
          confidence.quality * q +
          confidence.maturity * (1 - youth) +
          (own ? confidence.own : 0),
      ),
      learns: clamp(
        learnsIn(p, l.season) +
          bestAfter(learns.error, q) * by * scoutNormal(...key, "learns", l.season),
        learns.min,
        learns.max,
      ),
    };
  };
}
