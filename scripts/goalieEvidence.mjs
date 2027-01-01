/**
 * Offline goalie-year diagnostic, no rating conversion. Pass anonymous regular
 * season rows to node scripts/goalieEvidence.mjs local.json 2026. The CLI
 * prints aggregate scores only. MoneyPuck 5v5 xGoals is an expected-goals
 * model on unblocked attempts. Scaling its residual by recorded shots on goal
 * normalizes workload, not shot-level save probability or isolated ability.
 */
import { readFileSync } from "node:fs";

const minPrior = 300;
const minTest = 150;
const peerShots = 500; // Fixed exploratory prior, not fit on test outcomes.

function cohort(rows, year) {
  const result = new Map();
  for (const r of rows) {
    if (r?.year !== year || r.league !== "NHL" || r.position !== "G" || r.situation !== "5on5")
      continue;
    if (typeof r.id !== "string" || !r.id.trim() || result.has(r.id))
      throw new Error("Missing or duplicate goalie-season identity");
    if (
      !Number.isSafeInteger(r.shots) ||
      !Number.isSafeInteger(r.goals) ||
      r.goals < 0 ||
      r.shots < r.goals
    )
      throw new Error("Invalid recorded workload");
    if (r.xGoals != null && (!Number.isFinite(r.xGoals) || r.xGoals < 0))
      throw new Error("Invalid modeled context");
    result.set(r.id, r);
  }
  return result;
}

// Score equal-weighted returning goalies. Bootstrap paired differences,
// conditional on the fitted prior and returning cohort. Team correlations
// and repeated keepers across years preclude pooling these intervals.
function summarize(pairs) {
  if (!pairs.length) return null;
  const rms = (sample, key) =>
    Math.sqrt(sample.reduce((s, p) => s + (p[key] - p.actual) ** 2, 0) / sample.length);
  const gains = { raw: [], pooled: [], observed: [] };
  let seed = 238;
  if (pairs.length >= 20) {
    for (let i = 0; i < 2000; i++) {
      const sample = Array.from({ length: pairs.length }, () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return pairs[Math.floor((seed / 4294967296) * pairs.length)];
      });
      const model = rms(sample, "shrunk");
      for (const key of Object.keys(gains)) gains[key].push(rms(sample, key) - model);
    }
  }
  const ranges = {};
  for (const [key, list] of Object.entries(gains)) {
    list.sort((a, b) => a - b);
    ranges[key] = list.length ? [list[49], list[1949]] : null;
  }
  return {
    n: pairs.length,
    priorShots: pairs.reduce((s, p) => s + p.shots, 0),
    testShots: pairs.reduce((s, p) => s + p.testShots, 0),
    meanHistoryWeight: pairs.reduce((s, p) => s + p.weight, 0) / pairs.length,
    rmse: Object.fromEntries(
      ["raw", "pooled", "observed", "shrunk"].map((k) => [k, rms(pairs, k)]),
    ),
    gain95: ranges,
  };
}

export function assessGoalies(rows, testYear) {
  if (!Number.isSafeInteger(testYear) || !Array.isArray(rows))
    throw new Error("Invalid year or data");
  const prior = cohort(rows, testYear - 1);
  const held = cohort(rows, testYear);
  // Include nonreturners in the training prior. Never fill missing xG with zero.
  let shots = 0,
    residual = 0,
    goals = 0,
    eligible = 0;
  const keys = [...prior.keys()].sort();
  for (const key of keys) {
    const r = prior.get(key);
    if (!r.shots || r.xGoals == null) continue;
    shots += r.shots;
    goals += r.goals;
    residual += r.xGoals - r.goals;
    if (r.shots >= minPrior) eligible++;
  }
  if (!eligible || !held.size) return null;
  const pooled = (100 * residual) / shots;
  const excluded = { shortTest: 0, noPrior: 0, sparsePrior: 0, noContext: 0 };
  const pairs = [];
  for (const key of [...held.keys()].sort()) {
    const t = held.get(key),
      p = prior.get(key);
    if (t.shots < minTest) {
      excluded.shortTest++;
      continue;
    }
    if (!p) {
      excluded.noPrior++;
      continue;
    }
    if (p.shots < minPrior) {
      excluded.sparsePrior++;
      continue;
    }
    if (p.xGoals == null || t.xGoals == null) {
      excluded.noContext++;
      continue;
    }
    const weight = p.shots / (p.shots + peerShots);
    const raw = (100 * (p.xGoals - p.goals)) / p.shots;
    pairs.push({
      shots: p.shots,
      testShots: t.shots,
      weight,
      actual: (100 * (t.xGoals - t.goals)) / t.shots,
      raw,
      pooled,
      // Observed-only comparator: same shrinkage, credit prior save rate
      // relative to training peers rather than estimated shot quality.
      observed: pooled + weight * 100 * (goals / shots - p.goals / p.shots),
      shrunk: pooled + weight * (raw - pooled),
    });
  }
  return {
    testYear,
    eligible,
    pooled,
    excluded,
    overall: summarize(pairs),
    limited: summarize(pairs.filter((p) => p.shots < 1000)),
    established: summarize(pairs.filter((p) => p.shots >= 1000)),
  };
}

if (import.meta.main) {
  try {
    const rows = JSON.parse(readFileSync(process.argv[2], "utf8").replace(/^\uFEFF/, ""));
    console.log(JSON.stringify(assessGoalies(rows, Number(process.argv[3]))));
  } catch {
    console.error("Expected local anonymous NHL goalie-season JSON and test season start year.");
    process.exitCode = 1;
  }
}
