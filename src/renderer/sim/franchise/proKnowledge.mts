import { unsignedRights } from "./unsignedRights.mts";
import { mainOf } from "./affiliate.mts";
import { clamp, daysBetween, group, overall, roster } from "./core.mts";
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
 * Centering and sensitivity checked against generated 0.35 regular-season games.
 * These priors are still provisional for other engines, eras and real-player imports.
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
    const effectiveness = clamp((1 - line.ga / shots - 0.9) * 75, -4, 5);
    const usage = clamp((minutes - 45) * 0.09, -2, 2);
    return { midpoint: 84 + effectiveness + usage, games: Math.min(line.gp, shots / 20) };
  }
  if (!Number.isSafeInteger(line.g) || line.g < 0 || !Number.isSafeInteger(line.a) || line.a < 0)
    return null;
  return skaterSample(position, line.gp, minutes, line.g + line.a);
}

function skaterSample(position: Player["position"], games: number, minutes: number, total: number) {
  const points = total / games;
  const defense = group(position) === "D";
  const usage = clamp((minutes - (defense ? 19.5 : 15)) * 0.8, -5, 5);
  const production = clamp((points - (defense ? 0.35 : 0.55)) * (defense ? 3 : 4), -4, 5);
  return { midpoint: (defense ? 83 : 82) + usage + production, games };
}

// Final NHL regular-season leaders, released April 17, 2026. Average ice
// time is rounded to seconds. These observations never populate career stats.
// https://www.nhl.com/news/connor-mcdavid-art-ross-nathan-mackinnon-rocket-richard-avalanche-jennings-trophy
// https://www.nhl.com/news/2025-26-nhl-all-star-teams-announced
const leaders = [
  { name: "Connor McDavid", birth: "1997-01-13", gp: 82, points: 138, seconds: 22 * 60 + 59 },
  { name: "Nikita Kucherov", birth: "1993-06-17", gp: 76, points: 130, seconds: 20 * 60 + 20 },
  { name: "Nathan MacKinnon", birth: "1995-09-01", gp: 80, points: 127, seconds: 22 * 60 + 16 },
];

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
  const views = l.scouting.views?.[p.id];
  const saved = views?.["pro:public:" + viewer] ?? views?.["pro:" + viewer];
  if (!saved) return null;
  const watched = saved[0],
    counted = saved[1],
    looks = saved[5],
    skill = saved[6],
    coverage = saved[7];
  if (
    !validDate(watched) ||
    !validDate(counted) ||
    counted > watched ||
    watched > l.date ||
    counted < seasonDates(l.season).open ||
    daysBetween(watched, l.date) >= lookDays * 2 ||
    !Number.isFinite(skill) ||
    skill < 0 ||
    skill > 100 ||
    !Number.isSafeInteger(looks) ||
    looks < 1 ||
    !Number.isFinite(coverage) ||
    coverage < 50 ||
    coverage >= 100
  )
    return null;
  const games = Math.round((10 * coverage) / (100 - coverage));
  return games >= 10 && games <= current.gp
    ? { date: watched, extra: (looks > 1 ? 2 : 1) + (skill >= 80 ? 1 : 0) }
    : null;
}

/** A display-only view of outside professionals. No game, trade or contract decisions. */
export function proKnowledge(l: League, p: Player, viewer = l.user): ProKnowledge | null {
  const main = mainOf(l);
  const player = main.players[p.id] ?? p;
  if (
    player.status === "pool" ||
    unsignedRights(player) ||
    player.status === "retired" ||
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
  const elapsed = main.season - 2025;
  if (
    !main.level &&
    main.source?.kind === "import" &&
    player.real &&
    ["C", "LW", "RW"].includes(player.position) &&
    elapsed >= 1 &&
    elapsed <= 2 &&
    main.date >= "2026-07-01" &&
    !prior.some((line) => line.season === 2025 && !line.playoffs)
  ) {
    const entry = leaders.find((row) => row.name === player.name && row.birth === player.birth);
    if (entry) {
      const sample = skaterSample(player.position, entry.gp, entry.seconds / 60, entry.points);
      evidence = Math.min(sample.games, 40) / 2 ** elapsed;
      weighted = evidence * sample.midpoint;
    }
  }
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
  const half = Math.max(5, Math.ceil(11 - Math.min(evidence, 50) / 10) - (report?.extra ?? 0));
  const range: [number, number] = [midpoint - half, Math.min(99, midpoint + half)];
  return {
    label: range.join("–"),
    peak: "?",
    confidence: evidence >= 30 || (evidence >= 20 && !!report) ? "Moderate" : "Low",
    date: report?.date ?? null,
    midpoint,
    range,
  };
}

// Show coverage beside each positional estimate. Sparse groups do not
// silently inherit known grades from teammates who have played more games.
export function publicUnits(l: League, id: string) {
  const players = roster(l, id);
  return (["F", "D", "G"] as const).map((unit) => {
    const groupPlayers = players.filter((p) => {
      const k = group(p.position);
      return (k === "G" || k === "D" ? k : "F") === unit;
    });
    const bands = groupPlayers.flatMap((p) => {
      if (id === l.user && p.contract) return [[overall(p), overall(p)]];
      const evidence = proKnowledge(l, p)?.range;
      return evidence ? [evidence] : [];
    });
    const mean = (i: number) => Math.round(bands.reduce((sum, b) => sum + b[i], 0) / bands.length);
    const label = !bands.length
      ? "?"
      : id === l.user
        ? String(mean(0))
        : [mean(0), mean(1)].join("–");
    return { unit, label, count: bands.length, total: groupPlayers.length };
  });
}
