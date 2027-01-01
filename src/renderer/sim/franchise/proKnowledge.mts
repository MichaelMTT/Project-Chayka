import { mainOf } from "./affiliate.mts";
import { clamp, daysBetween, group } from "./core.mts";
import { seasonDates } from "./create.mts";
import { lookDays } from "./scoutViews.mts";
import type { League, Player, SeasonLine } from "./types.mts";

type ProKnowledge = {
  label: string;
  peak: string;
  confidence: "Low" | "Moderate";
  date: string | null;
  midpoint: number | null;
  range: [number, number] | null;
};

const unknown: ProKnowledge = {
  label: "?",
  peak: "?",
  confidence: "Low",
  date: null,
  midpoint: null,
  range: null,
};

/**
 * Provisional role priors in displayed OVR points. Ice time indicates deployment;
 * production and save percentage are noisy, context-dependent observations.
 * This is a public estimate on the game's scale, without transition calibration.
 */
function observed(line: SeasonLine, position: Player["position"]) {
  const minutes = line.toi / 60 / line.gp;
  if (!Number.isSafeInteger(line.gp) || line.gp <= 0 || !(minutes > 0 && minutes <= 70))
    return null;
  if (position === "G") {
    const shots = line.sa;
    if (
      !Number.isSafeInteger(shots) ||
      shots <= 0 ||
      !Number.isSafeInteger(line.ga) ||
      line.ga < 0 ||
      line.ga > shots
    )
      return null;
    const effectiveness = clamp((1 - line.ga / shots - 0.905) * 150, -5, 7);
    const usage = clamp((minutes - 45) * 0.09, -2, 2);
    return { midpoint: 81 + effectiveness + usage, games: Math.min(line.gp, shots / 20) };
  }
  if (!Number.isSafeInteger(line.g) || line.g < 0 || !Number.isSafeInteger(line.a) || line.a < 0)
    return null;
  const points = (line.g + line.a) / line.gp;
  const defense = group(position) === "D";
  const usage = clamp((minutes - (defense ? 19 : 15)) * 0.55, -4, 4);
  const production = clamp((points - (defense ? 0.3 : 0.45)) * 8, -4, 8);
  return { midpoint: (defense ? 79 : 77) + usage + production, games: line.gp };
}

const validDate = (date: string) =>
  typeof date === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;

// Legacy pro slots stored an exact rating and a latent projection. Only the
// observation metadata is safe: it can narrow the public range, never move it.
function review(l: League, p: Player, viewer: string, current: SeasonLine | undefined) {
  if (current?.season !== l.season || current.playoffs || !observed(current, p.position))
    return null;
  const saved = l.scouting.views?.[p.id]?.["pro:" + viewer];
  if (!saved) return null;
  const watched = saved[0],
    counted = saved[1],
    looks = saved[5],
    coverage = saved[7];
  if (
    !validDate(watched) ||
    !validDate(counted) ||
    counted > watched ||
    watched > l.date ||
    counted < seasonDates(l.season).open ||
    daysBetween(watched, l.date) >= lookDays * 2 ||
    !Number.isSafeInteger(looks) ||
    looks < 1 ||
    !Number.isFinite(coverage) ||
    coverage < 50 ||
    coverage >= 100
  )
    return null;
  const games = Math.round((10 * coverage) / (100 - coverage));
  return games >= 10 && games <= current.gp ? { date: watched, extra: looks > 1 ? 2 : 1 } : null;
}

/** A display-only view of outside professionals. No game, trade or contract decisions. */
export function proKnowledge(l: League, p: Player, viewer = l.user): ProKnowledge | null {
  const main = mainOf(l);
  const player = main.players[p.id] ?? p;
  if (
    player.status === "pool" ||
    player.status === "rights" ||
    (player.clubId === viewer && !!player.contract) ||
    player.ahlDeal?.clubId === viewer
  )
    return null;
  const current = main.level ? undefined : main.stats[player.id];
  const prior = main.level ? [] : player.career;
  const lines = [
    ...prior.filter((line) => line.season < main.season),
    ...(current?.season === main.season ? [current] : []),
  ];
  let weighted = 0;
  let evidence = 0;
  for (const line of lines) {
    const age = main.season - line.season;
    if (line.playoffs || age > 2) continue;
    const sample = observed(line, player.position);
    if (!sample) continue;
    const weight = Math.min(sample.games, 40) / 2 ** age;
    evidence += weight;
    weighted += weight * sample.midpoint;
  }
  if (evidence < 8) return { ...unknown };

  const midpoint = Math.round(weighted / evidence / 2) * 2;
  const report = review(main, player, viewer, current);
  const half = Math.max(5, Math.ceil(13 - Math.min(evidence, 50) / 8) - (report?.extra ?? 0));
  const range: [number, number] = [midpoint - half, midpoint + half];
  return {
    label: range.join("–"),
    peak: "?",
    confidence: evidence >= 30 || (evidence >= 20 && !!report) ? "Moderate" : "Low",
    date: report?.date ?? null,
    midpoint,
    range,
  };
}
