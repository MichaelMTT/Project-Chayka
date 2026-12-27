import type { LocalTeam } from "./art.mts";
import { ageOn, clamp } from "./core.mts";
import { trait } from "./form.mts";
import type { Config, Ratings } from "./types.mts";

/**
 * How far real players may be from their ratings at the start of a career, so that two careers are
 * not the same. Generated players differ by seed anyway, and roster files are used as written.
 */
export const variations = {
  Real: { about: "Everyone starts with his real ratings.", skill: 0, ceiling: [0, 0] },
  Slight: {
    about: "Each skill moves by up to 1 point, and what young players will reach by up to 4.",
    skill: 1,
    ceiling: [2, 4],
  },
  Large: {
    about: "Each skill moves by up to 3 points, and what young players will reach by up to 8.",
    skill: 3,
    ceiling: [4, 8],
  },
} as const;
export type Variation = keyof typeof variations;
type Who = { name: string; birth: string };
const of = (c: Config) => variations[c.variation ?? "Real"];
/** From -1 to 1, fixed for one player in one career */
const draw = (c: Config, p: Who, salt: number) =>
  trait(`${c.seed} ${p.name} ${p.birth}`, salt) * 2 - 1;

/** Ratings for this career. A good or bad year touches everything, and each skill has its own luck. */
export function variedRatings(c: Config, p: Who, ratings: Ratings): Ratings {
  const { skill } = of(c);
  if (!skill) return ratings;
  const form = draw(c, p, 201);
  return Object.fromEntries(
    Object.entries(ratings).map(([k, v], i) => [
      k,
      clamp(v + Math.round(clamp(form * 0.8 + draw(c, p, 210 + i) * 0.7, -1, 1) * skill), 5, 99),
    ]),
  ) as Ratings;
}
/** Points added to what a player will probably reach. The younger, the less is certain. */
export function variedCeiling(c: Config, p: Who, date: string): number {
  const [least, most] = of(c).ceiling,
    age = ageOn(p.birth, date);
  if (!most || age >= 27) return 0;
  const reach = least + (most - least) * clamp((25 - age) / 6, 0, 1);
  return Math.round(draw(c, p, 202) * reach);
}
export const varied = (c: Config, teams: LocalTeam[]): LocalTeam[] =>
  teams.map((t) => ({
    ...t,
    players: t.players.map((p) =>
      p.ratings ? { ...p, ratings: variedRatings(c, p, p.ratings) } : p,
    ),
  }));
