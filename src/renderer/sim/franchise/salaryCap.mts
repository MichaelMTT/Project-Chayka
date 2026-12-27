import { clamp, money } from "./core.mts";
import { trait } from "./form.mts";
import type { Config, League } from "./types.mts";

/**
 * How the salary cap moves from year to year. It follows from the seed and the season, so a career
 * always has the same caps, and two careers have different ones. The shares are our own choice.
 */
const kinds = [
  // Up to this draw, and the least and the most growth in percent when the average is 4
  { name: "normal", to: 0.8, from: 2, most: 7 },
  { name: "flat", to: 0.9, from: 0, most: 0 },
  { name: "fall", to: 0.95, from: -4, most: -1 },
  { name: "jump", to: 1, from: 8, most: 11 },
] as const;
/** The growth the ranges above belong to */
const USUAL = 4;
const draw = (c: Config, season: number, salt: number) => trait(`${c.seed} cap ${season}`, salt);
const between = (k: { from: number; most: number }, at: number) => k.from + (k.most - k.from) * at;

/** Percent the cap changes after this season */
export function capChange(c: Config, season: number): number {
  const usual = c.capGrowth ?? 0;
  if (c.capPath !== "Varied" || !usual) return usual;
  const kind = kinds.find((k) => draw(c, season, 301) < k.to)!;
  return (between(kind, draw(c, season, 302)) * usual) / USUAL;
}
const step = (n: number, to: number) => Math.round(n / to) * to;
export const capAfter = (c: Config, percent: number) => step(c.cap * (1 + percent / 100), 100_000);

/** The forecast comes on this day, five months before the cap is set */
export const forecastDay = (season: number) => `${season + 1}-01-15`;
/**
 * What the league expects for next season, or null while nothing is known and once the cap is set.
 * It is a little off in most years, and misses about a third of the unusual ones completely.
 */
export function capForecast(l: League): number | null {
  const c = l.config;
  if (l.date < forecastDay(l.season) || !["Regular season", "Playoffs"].includes(l.phase))
    return null;
  const real = capChange(c, l.season);
  if (c.capPath !== "Varied" || !c.capGrowth) return capAfter(c, real);
  const at = (salt: number) => draw(c, l.season, salt);
  const unusual = at(301) >= kinds[0].to;
  const seen =
    unusual && at(303) < 0.35 ? (between(kinds[0], at(304)) * c.capGrowth) / USUAL : real;
  // Two draws, so that small errors are more common than large ones
  return capAfter(c, seen + ((at(305) + at(306) - 1) * 2 * c.capGrowth) / USUAL);
}
export const forecastText = (l: League, cap: number) =>
  `The league expects a cap of about ${money(cap)} next season, ${compared(l.config.cap, cap)}. It is set after the playoffs and can still be different.`;
const compared = (now: number, then: number) => {
  const by = Math.round((then / now - 1) * 1000) / 10;
  return by ? `${Math.abs(by)}% ${by > 0 ? "more" : "less"} than now` : "the same as now";
};
/** Sets next season's cap and floor. The minimum salary never falls. Returns the text for the news. */
export function moveCap(l: League): string | null {
  const c = l.config,
    percent = capChange(c, l.season);
  if (!c.capGrowth) return null;
  const before = c.cap;
  c.cap = capAfter(c, percent);
  c.floor = Math.min(c.cap, step(c.floor * (1 + percent / 100), 100_000));
  c.minimum = step(c.minimum * (1 + clamp(percent, 0, 100) / 100), 5_000);
  return `The cap is ${money(c.cap)}, ${compared(before, c.cap)}. The floor is ${money(c.floor)} and the minimum salary ${money(c.minimum)}.`;
}
