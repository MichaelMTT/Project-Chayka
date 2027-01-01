/**
 * Offline rolling-origin check. node scripts/faceoffIntervals.mjs file.json 2026 preseason
 * Supply faceoffPilot rows plus league: "NHL", position: "C", situation:
 * "5on5" from the same regular-season source. Keep permitted data outside Git.
 * Year = season start. Use full prior seasons. In preseason mode, forecast a
 * full season using prior workload at every calibration origin. A partial test
 * season is a stress check only. Default conditional mode uses realized draws.
 * Both score only returning players with >=75 test draws. Neither forecasts
 * participation or adjusts for changes in deployment or opposition.
 */
import { readFileSync } from "node:fs";
import { faceoffTrials } from "./faceoffPilot.mjs";

const alpha = 0.05;
const minCalibration = 60;
const band = (exposure) => (exposure < 600 ? "medium" : "high");

// Width plus a miss penalty. Lower is better. Input is in fractions.
export function intervalScore(low, high, actual) {
  if (
    ![low, high, actual].every(Number.isFinite) ||
    low < 0 ||
    high > 1 ||
    low > high ||
    actual < 0 ||
    actual > 1
  )
    throw new Error("Invalid probability interval");
  return high - low + (2 / alpha) * Math.max(0, low - actual, actual - high);
}

// Finite-sample rank on prior player-seasons. Repeated centres, learning,
// usage shifts and rule changes preclude an exchangeability guarantee.
function quantile(errors) {
  if (errors.length < minCalibration) return null;
  return errors.sort((a, b) => a - b)[Math.ceil((errors.length + 1) * (1 - alpha)) - 1];
}

function calibrate(rows, testYear, years, mode) {
  const normalized = { medium: [], high: [] };
  const peer = [];
  const byYear = [];
  for (const year of [testYear - 2, testYear - 1]) {
    if (!years.has(year) || !years.has(year - 1)) continue;
    const { prior, trials } = faceoffTrials(
      rows.filter((row) => row.year <= year),
      year - 1,
      year,
      mode,
    );
    byYear.push({ year, n: trials.length });
    for (const { actual, exposure, forecast, sigma } of trials) {
      normalized[band(exposure)].push(Math.abs(actual - forecast.probability) / sigma);
      peer.push(Math.abs(actual - prior));
    }
  }
  const pooled = quantile([...normalized.medium, ...normalized.high]);
  const describe = (group) => ({
    n: group.length,
    multiplier: quantile(group) ?? pooled,
    pooled: group.length < minCalibration && pooled !== null,
  });
  return {
    byYear,
    peerMargin: quantile(peer),
    medium: describe(normalized.medium),
    high: describe(normalized.high),
  };
}

// Player-weighted, percentage-point units except for coverage (fraction).
function summarize(trials, prior, calibration, excluded) {
  const n = trials.length;
  function measure(bounds) {
    if (!n) return null;
    let hits = 0,
      width = 0,
      score = 0,
      below = 0,
      above = 0;
    for (const trial of trials) {
      const [centre, half] = bounds(trial);
      const low = Math.max(0, centre - half),
        high = Math.min(1, centre + half);
      if (trial.actual < low) below++;
      else if (trial.actual > high) above++;
      else hits++;
      width += high - low;
      score += intervalScore(low, high, trial.actual);
    }
    return {
      hits,
      below,
      above,
      coverage: hits / n,
      width: (100 * width) / n,
      score: (100 * score) / n,
    };
  }
  const ready = calibration.peerMargin !== null;
  return {
    n,
    meanWorkload: n ? trials.reduce((sum, t) => sum + t.workload, 0) / n : null,
    meanObserved: n ? trials.reduce((sum, t) => sum + t.actualDraws, 0) / n : null,
    // Keep identical denominators. Abstain on the whole stratum if a fold
    // lacks enough earlier observations. Never emit player IDs.
    ...(excluded
      ? {
          crossFit:
            n && trials.every((t) => excluded.get(t.id) != null)
              ? measure((t) => [t.forecast.probability, excluded.get(t.id) * t.sigma])
              : null,
        }
      : {}),
    peer: ready ? measure(() => [prior, calibration.peerMargin]) : null,
    analytic: measure((t) => [t.forecast.probability, 1.96 * t.sigma]),
    calibrated: ready
      ? measure((t) => [t.forecast.probability, calibration[band(t.exposure)].multiplier * t.sigma])
      : null,
  };
}

export function assessIntervals(input, testYear, mode = "conditional", crossFit = false) {
  if (!Array.isArray(input) || !Number.isSafeInteger(testYear))
    throw new Error("Invalid test year or rows");
  const rows = input.filter(
    (r) =>
      r?.league === "NHL" &&
      r.position === "C" &&
      r.situation === "5on5" &&
      r.year >= testYear - 5 &&
      r.year <= testYear,
  );
  const years = new Set(rows.map((r) => r.year));
  if (!years.has(testYear) || !years.has(testYear - 1)) return null;
  const calibration = calibrate(rows, testYear, years, mode);
  const { cohort, trials, prior, eligible, lowSample, noHistory, shortHoldout } = faceoffTrials(
    rows,
    testYear - 1,
    testYear,
    mode,
  );
  // Exclude the subject from all earlier calibration seasons, including
  // fitting peer priors in those folds. Their own forecast retains history.
  const excluded = crossFit ? new Map() : null;
  if (excluded) {
    const earlier = rows.filter((r) => r.year < testYear);
    for (const t of trials) {
      const training = earlier.filter((r) => r.id !== t.id);
      const fold = calibrate(training, testYear, new Set(training.map((r) => r.year)), mode);
      excluded.set(t.id, fold[band(t.exposure)].multiplier);
    }
  }
  const report = (sample) => summarize(sample, prior, calibration, excluded);
  return {
    testYear,
    mode,
    calibration,
    prior,
    eligible,
    lowSample,
    noHistory,
    shortHoldout,
    cohort,
    overall: report(trials),
    medium: report(trials.filter((t) => band(t.exposure) === "medium")),
    high: report(trials.filter((t) => band(t.exposure) === "high")),
  };
}

if (import.meta.main) {
  try {
    const [, , file, year, mode, flag] = process.argv;
    const rows = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    console.log(JSON.stringify(assessIntervals(rows, Number(year), mode, flag === "--cross-fit")));
  } catch {
    console.error(
      "Expected local NHL 5-on-5 centre season counts and a held-out season start year.",
    );
    process.exitCode = 1;
  }
}
