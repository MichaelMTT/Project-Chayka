/**
 * Offline diagnostic only. Run node scripts/faceoffPilot.mjs file.json 2025 2026.
 * Supply an array of {id,year,wins,attempts} for a consistent league, position
 * and strength state, one row per pseudonymous player and season start year.
 * Keep permitted inputs outside Git. No roster reads, writes or ID output.
 */
import { readFileSync } from "node:fs";

const pseudoDraws = 200;
const minHistory = 200;
const minTest = 75;

function checkDraws(wins, attempts) {
  if (!Number.isFinite(wins) || !Number.isFinite(attempts) || wins < 0 || attempts < wins)
    throw new Error("Invalid faceoff counts");
}

/** Exploratory beta prior and approximate 95% interval for latent win rate.
 * Weighted counts treat older draws as fractional evidence. These bounds omit
 * opponent, usage and year-to-year change, so measure held-out coverage too.
 */
export function estimateFaceoffs(wins, attempts, prior = 0.5) {
  checkDraws(wins, attempts);
  if (!Number.isFinite(prior) || prior <= 0 || prior >= 1)
    throw new Error("A non-degenerate training prior is required");
  if (attempts < minHistory) return null;
  const total = attempts + pseudoDraws;
  const probability = (wins + prior * pseudoDraws) / total;
  const variance = (probability * (1 - probability)) / (total + 1);
  const margin = 1.96 * Math.sqrt(variance);
  // live.mts drop(): .0055 per effective point, .004 home edge and
  // 20-80% limits. Compare neutral sides without abilities or deployment.
  // +/-10 is the earlier experimental offset limit, not the game's cap.
  const delta = Math.round((probability - 0.5) / 0.0055);
  const offset = Math.max(-10, Math.min(10, delta));
  return {
    probability,
    low: Math.max(0, probability - margin),
    high: Math.min(1, probability + margin),
    variance,
    mapped: 0.5 + offset * 0.0055,
    offset,
    clipped: delta !== offset,
  };
}

export function faceoffTrials(rows, trainYear, testYear, mode = "conditional") {
  if (mode !== "preseason" && mode !== "conditional") throw new Error("Unknown exposure mode");
  if (!Array.isArray(rows) || !Number.isSafeInteger(trainYear) || testYear !== trainYear + 1)
    throw new Error("Expected a season array and adjacent training and test years");
  const seasons = new Map();
  for (const { id, year, wins, attempts } of rows) {
    if (typeof id !== "string" || !id.trim() || ![year, wins, attempts].every(Number.isSafeInteger))
      throw new Error("Expected string ID, integer season and integer draw counts");
    checkDraws(wins, attempts);
    if (!seasons.has(year)) seasons.set(year, new Map());
    const cohort = seasons.get(year);
    if (cohort.has(id)) throw new Error("Duplicate player-season");
    cohort.set(id, { wins, attempts });
  }
  if (!seasons.has(trainYear) || !seasons.has(testYear))
    throw new Error("Missing requested season");
  // Integer weights in hundredths avoid misclassifying the 200-draw boundary.
  const history = new Map();
  let allWins = 0,
    allDraws = 0;
  for (const [age, weight] of [100, 60, 36].entries()) {
    for (const [id, row] of seasons.get(trainYear - age) ?? []) {
      const h = history.get(id) ?? { wins: 0, attempts: 0, seasons: 0 };
      h.seasons += weight;
      h.wins += weight * row.wins;
      h.attempts += weight * row.attempts;
      allWins += weight * row.wins;
      allDraws += weight * row.attempts;
      history.set(id, h);
    }
  }
  const prior = allWins / allDraws;
  if (!(prior > 0 && prior < 1)) throw new Error("Insufficient peer evidence");
  let eligible = 0,
    lowSample = 0,
    noHistory = 0,
    shortHoldout = 0,
    trials = [];
  // Estimate full-season workload from the whole eligible prior cohort,
  // including centres who do not return. Missing seasons are unobserved.
  let draws = 0,
    seasonsObserved = 0;
  let missingFromScope = 0,
    returningBelowMinimum = 0;
  for (const [id, h] of history) {
    if (h.attempts < 100 * minHistory) continue;
    eligible++;
    const test = seasons.get(testYear).get(id);
    if (!test) missingFromScope++;
    else if (test.attempts < minTest) returningBelowMinimum++;
    draws += h.attempts;
    seasonsObserved += h.seasons;
  }
  const peerWorkload = eligible ? draws / seasonsObserved : null;
  for (const [id, row] of seasons.get(testYear)) {
    if (row.attempts < minTest) {
      shortHoldout++;
      continue;
    }
    const h = history.get(id);
    if (!h?.attempts) {
      noHistory++;
      continue;
    }
    const forecast = estimateFaceoffs(h.wins / 100, h.attempts / 100, prior);
    if (!forecast) {
      lowSample++;
      continue;
    }
    // One eligible peer-season of shrinkage toward ordinary workload.
    // Conditional mode is the retrospective comparator only.
    const workload =
      mode === "preseason" ? (h.attempts + 100 * peerWorkload) / (h.seasons + 100) : row.attempts;
    const variance = forecast.variance * (1 + (h.attempts / 100 + pseudoDraws) / workload);
    trials.push({
      id,
      actual: row.wins / row.attempts,
      exposure: h.attempts / 100,
      workload,
      actualDraws: row.attempts,
      rawRate: h.wins / h.attempts,
      forecast,
      sigma: Math.sqrt(variance),
    });
  }
  return {
    prior,
    eligible,
    lowSample,
    noHistory,
    shortHoldout,
    trials,
    cohort: { eligible, missingFromScope, returningBelowMinimum, evaluated: trials.length },
  };
}

export function evaluateFaceoffs(rows, trainYear, testYear) {
  const { prior, eligible, lowSample, noHistory, shortHoldout, trials } = faceoffTrials(
    rows,
    trainYear,
    testYear,
  );
  const evaluated = trials.length;
  let baseline = 0,
    raw = 0,
    model = 0,
    mapped = 0,
    covered = 0,
    clipped = 0;
  for (const { actual, rawRate, forecast, sigma } of trials) {
    baseline += (prior - actual) ** 2;
    raw += (rawRate - actual) ** 2;
    model += (forecast.probability - actual) ** 2;
    mapped += (forecast.mapped - actual) ** 2;
    clipped += Number(forecast.clipped);
    if (Math.abs(actual - forecast.probability) <= 1.96 * sigma) covered++;
  }
  const rmse = (value) => (evaluated ? 100 * Math.sqrt(value / evaluated) : null);
  return {
    trainYear,
    testYear,
    prior,
    eligible,
    evaluated,
    lowSample,
    noHistory,
    shortHoldout,
    clipped,
    baselineRmse: rmse(baseline),
    rawRmse: rmse(raw),
    modelRmse: rmse(model),
    mappedRmse: rmse(mapped),
    predictiveCoverage95: evaluated ? covered / evaluated : null,
  };
}

if (import.meta.main) {
  try {
    const [, , file, train, test] = process.argv;
    const rows = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    console.log(JSON.stringify(evaluateFaceoffs(rows, Number(train), Number(test))));
  } catch {
    // A parser's error text can include private source rows.
    console.error(
      "Invalid input. Supply local JSON player-season counts and two adjacent season start years.",
    );
    process.exitCode = 1;
  }
}
