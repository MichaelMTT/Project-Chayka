import { activeRosters, clamp, contractSeason } from "./core.mts";
import { trait } from "./form.mts";
import { rosterStrength } from "./lift.mts";
import { standings } from "./records.mts";
import { combinations, placeWinner } from "./postseason.mts";
import type { League, Pick } from "./types.mts";

// Neutral trade units, interpolated between draft slots. See docs/validation/198-pick-valuation.md.
const anchors = [
  [1, 45],
  // Scale the public Perri market landmarks into the game's 45-unit currency.
  [2, 45 * 0.7269],
  [3, 29],
  [5, 24],
  [11, 14.4],
  [14, 45 * 0.2646],
  [21, 9.5],
  [26, 7],
  [32, 6],
];
export const roundValue = (round: number) => [0, 11, 4.4, 2.4, 1.5, 1, 0.7, 0.5][round] ?? 0.5;
function units(round: number, slot: number, size: number) {
  const fraction = slot / Math.max(1, size - 1);
  // Shared round boundaries prevent a later pick gaining value just
  // because the round number changes. Offer sheet compensation is separate.
  if (round !== 1) {
    const edges = [0, 0, 6, 3.05, 1.79, 1.22, 0.84, 0.59, 0.41];
    const start = edges[round];
    if (start === undefined || round >= 8) return 0.4;
    return start + ((edges[round + 1] - start) * (slot + 1)) / size;
  }
  const x = 1 + 31 * fraction;
  for (let i = 1; i < anchors.length; i++) {
    const [end, b] = anchors[i],
      [start, a] = anchors[i - 1];
    if (x <= end) return a + ((b - a) * (x - start)) / (end - start);
  }
  return 6;
}

// Rows are original seeds, columns are final slots. Only the draw rules enter this cache.
const draws = new Map<string, number[][]>();
export function lotteryOdds(size: number, nhl: boolean, blocked: number[] = []) {
  const key = [size, Number(nhl), ...blocked].join(",");
  const cached = draws.get(key);
  if (cached) return cached;
  const seeds = Array.from({ length: size }, (_, i) => i);
  const odds = seeds.map(() => seeds.map(() => 0));
  function draw(order: number[], locked: Set<number>, step: number, prob: number) {
    const hat = nhl
      ? seeds.filter((i) => !locked.has(i) && !blocked.includes(i))
      : order.slice(step);
    if (step === 2 || !hat.length) {
      order.forEach((seed, slot) => (odds[seed][slot] += prob));
      return;
    }
    const weights = hat.map((i, k) => (nhl ? (combinations[i] ?? 5) : 0.8 ** k));
    const sum = weights.reduce((a, b) => a + b, 0);
    hat.forEach((seed, k) => {
      const next = [...order],
        held = new Set(locked);
      if (nhl) placeWinner(next, held, seed, seed, step);
      else next.splice(step, 0, ...next.splice(next.indexOf(seed), 1));
      draw(next, held, step + 1, (prob * weights[k]) / sum);
    });
  }
  draw(seeds, new Set(), 0, 1);
  if (draws.size >= 64) draws.clear();
  draws.set(key, odds);
  return odds;
}

function projection(l: League) {
  const rosters = activeRosters(l);
  // July opens the next draft market. The career still displays the old
  // standings and bracket until camp, but none of those games count again.
  const year = contractSeason(l);
  const season = year === l.season ? l : { ...l, schedule: [], series: [] };
  const rows = standings(season).reverse();
  const power = rows.map((r) => rosterStrength(rosters.get(r.clubId)!));
  const mean = power.reduce((a, b) => a + b, 0) / power.length;
  const sd = Math.sqrt(power.reduce((n, v) => n + (v - mean) ** 2, 0) / power.length) || 1;
  const inside = new Set(season.series.flatMap((s) => s.clubs));
  const field = rows.length - (inside.size || l.config.playoffClubs);
  const nhl = !!l.config.nhlRules;
  const teams = rows.map(({ clubId: id, pts, gp }, i) => {
    const q = clamp(0.55 + (0.05 * (power[i] - mean)) / sd, 0.35, 0.75);
    const left = Math.max(0, l.config.games - gp);
    const expected = pts + (2 * left * (pts / 2 + 20 * q)) / (gp + 20);
    const blocked =
      nhl &&
      (l.lotteryWins ?? []).filter((w) => w.id === id && w.year < year && w.year > year - 5)
        .length >= 2;
    return {
      id,
      expected,
      noise: Math.sqrt(left),
      blocked,
      qualified: Number(inside.has(id)),
      points: 0,
      slots: rows.map(() => 0),
    };
  });
  // Fixed paired normal samples. Neither game seeds nor the eventual draw are consulted.
  const count = teams.some((t) => t.noise) ? 32 : 1;
  for (let j = 0; j < count; j++) {
    for (const t of teams) {
      const k = j - (j % 2);
      const z =
        Math.sqrt(-2 * Math.log(1 - trait(t.id, k))) * Math.cos(2 * Math.PI * trait(t.id, k + 1));
      t.points = t.expected + (j % 2 ? -z : z) * t.noise;
    }
    const order = [...teams].sort((a, b) => a.qualified - b.qualified || a.points - b.points);
    const odds = lotteryOdds(
      field,
      nhl,
      order.slice(0, field).flatMap((t, i) => (t.blocked ? [i] : [])),
    );
    order.forEach((t, i) => {
      if (i >= field) t.slots[i] += 1 / count;
      else odds[i].forEach((v, k) => (t.slots[k] += v / count));
    });
  }
  return new Map(teams.map((t) => [t.id, t.slots]));
}

// Scope the forecast to one evaluation, since schedules and lineups can change in place.
export function neutralPicks(l: League) {
  let forecast: ReturnType<typeof projection> | undefined;
  return (
    k: Pick,
    protectedThrough = 0,
    fallback = 0,
    factor?: (pick: Pick, slot: number) => number,
  ) => {
    const at = (i: number) =>
      units(k.round, i, l.clubs.length) * (k.round === 1 && factor ? factor(k, i) : 1);
    const wait = Math.max(0, k.year - contractSeason(l) - 1);
    const n = l.clubs.length;
    const known =
      wait === 0 && k.year === l.season + 1 ? (l.draft?.order.indexOf(k.original) ?? -1) : -1;
    if (known >= 0) return at(known);
    forecast ??= projection(l);
    const slots = forecast.get(k.original)!;
    const weight = 0.5 ** wait,
      discount = 0.9 ** wait;
    return slots.reduce(
      (total, p, i) =>
        p === 0 && weight === 1
          ? total
          : total +
            (p * weight + (1 - weight) / n) * (i < protectedThrough ? fallback : discount * at(i)),
      0,
    );
  };
}
