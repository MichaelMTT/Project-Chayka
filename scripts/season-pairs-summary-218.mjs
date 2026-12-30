// Summarize season-pairs-218.mjs JSONL without replaying the games.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const rows = readFileSync(process.argv[2], "utf8")
  .trim()
  .split(/\r?\n/)
  .map((s) => JSON.parse(s));
const mean = (a) => a.reduce((s, n) => s + n, 0) / a.length;
function se(a) {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length * (a.length - 1)));
}
const round = (x) => Number(x.toFixed(5));
function summary(batch, version) {
  const games = batch.map((r) => r.pair[version]);
  const n = games.length;
  const sum = (k) => games.reduce((s, g) => s + g[k], 0);

  for (const g of games) {
    assert.equal(g.tied + g.leading + g.trailing, g.shots);
    assert.equal(g.shots - g.sa, g.score - g.so - g.ga);
    assert.ok(g.ticks - g.otTicks >= 36000);
    assert.ok(g.shots <= g.attempts && g.hd <= g.sa && g.ga <= g.sa);
  }
  const shots = games.map((g) => g.shots).sort((a, b) => a - b);
  const coverage = {};
  for (const g of games)
    for (const [k, v] of Object.entries(g.cover)) {
      const total = (coverage[k] ??= [0, 0, 0, 0]);
      for (let j = 0; j < v.length; j++) total[j] += v[j];
    }
  for (const [k, [count, free, net, pressure]] of Object.entries(coverage)) {
    coverage[k] = { count, free: free / count, net: net / count, pressure: pressure / count };
  }
  const goals = sum("score") - sum("so");
  const shots60 = (sum("shots") * 36000) / sum("ticks");
  const nonTied = sum("ticks") - sum("tiedTicks");
  const pp = sum("pp") / sum("chances");
  return {
    games: n,
    goals: goals / n,
    withShootout: sum("score") / n,
    shots: sum("shots") / n,
    shots60,
    extraRegulationTicks: sum("ticks") - sum("otTicks") - 36000 * n,
    otShots: sum("otShots") / n,
    regulationShots: (sum("shots") - sum("otShots")) / n,
    otGames: games.filter((g) => g.otTicks > 0).length,
    minutes: sum("ticks") / (600 * n),
    goalPercentiles: [0.1, 0.5, 0.9].map(
      (p) => games.map((g) => g.score - g.so).sort((a, b) => a - b)[Math.ceil(n * p) - 1],
    ),
    shotPercentiles: [0.1, 0.5, 0.9].map((p) => shots[Math.ceil(n * p) - 1]),
    atLeast70: shots.filter((v) => v >= 70).length / n,
    attempts: sum("attempts") / n,
    xg: sum("xg") / n,
    xgPerAttempt: sum("xg") / sum("attempts"),
    xgPerGoalieShot: sum("sogXg") / sum("sa"),
    slotShots: sum("slotShots") / n,
    highDanger: sum("hd") / sum("sa"),
    save: 1 - sum("ga") / sum("sa"),
    goalieShots: sum("sa") / (2 * n),
    goalie35: sum("heavy") / (2 * n),
    emptyNetGoals: (goals - sum("ga")) / n,
    ppGoals: sum("pp"),
    chances: sum("chances"),
    pp,
    pk: 1 - pp,
    ppMin: sum("ppTicks") / (600 * n),
    ppShots: sum("ppShots") / n,
    pkShots: sum("shShots") / n,
    ppShots60: (sum("ppShots") * 36000) / sum("ppTicks"),
    evenShots: (sum("shots") - sum("ppShots") - sum("shShots")) / n,
    evenShots60:
      ((sum("shots") - sum("ppShots") - sum("shShots")) * 36000) / (sum("ticks") - sum("ppTicks")),
    pulledMinutes: sum("emptyTicks") / (600 * n),
    pulledShots: sum("pulledShots") / n,
    tiedTime: sum("tiedTicks") / sum("ticks"),
    tiedShots60: (sum("tied") * 18000) / sum("tiedTicks"),
    leadingShots60: (sum("leading") * 36000) / nonTied,
    trailingShots60: (sum("trailing") * 36000) / nonTied,
    backupStarts: batch.reduce((s, r) => s + r.backup, 0) / (2 * n),
    coverage,
  };
}
const pair = (b) => [summary(b, 0), summary(b, 1)];
const seasons = [...new Set(rows.map((r) => r.seed))].sort().map((seed) => {
  const batch = rows.filter((r) => r.seed === seed);
  const [a, b] = pair(batch);
  return {
    seed,
    games: batch.length,
    shots60: [a.shots60, b.shots60],
    save: [a.save, b.save],
    pp: [a.pp, b.pp],
    backup: a.backupStarts,
    lastWeek: Math.max(...batch.map((r) => r.week)),
    shots: [a.shots, b.shots],
    goals: [a.goals, b.goals],
  };
});
assert.deepEqual(
  seasons.map((s) => s.seed),
  [4201, 4202, 4203, 4204, 5201, 5202, 5203, 5204],
);
const intervals = {};
for (const metric of ["shots", "shots60", "goals", "save", "pp"]) {
  const res = (intervals[metric] = {});
  for (const [key, f] of Object.entries({
    prior: (a) => a[0],
    candidate: (a) => a[1],
    change: (a) => a[1] - a[0],
  })) {
    const values = seasons.map((s) => f(s[metric]));
    const m = mean(values);
    // Equal weight per independent season, four per stratum. Conservatively use t(3).
    const error = Math.hypot(se(values.slice(0, 4)), se(values.slice(4))) / 2;
    res[key] = { mean: m, se: error, low: m - 3.18245 * error, high: m + 3.18245 * error };
  }
}
const report = {
  seasons,
  intervals,
  pooled: pair(rows),
  generated: pair(rows.filter((r) => r.seed < 5000)),
  supplied: pair(rows.filter((r) => r.seed > 5000)),
};
console.log(JSON.stringify(report, (_, x) => (typeof x === "number" ? round(x) : x), 2));
