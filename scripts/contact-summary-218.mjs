// Summarize contact-218.mjs output without retaining player or game IDs.
import assert from "node:assert/strict";
import fs from "node:fs";
const games = fs.readFileSync(process.argv[2], "utf8").trim().split(/\r?\n/).map(JSON.parse);
assert.equal(games.length, 16);
const grouped = Object.groupBy(games, (g) => g.seed);
assert.equal(Object.keys(grouped).length, 8);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const variance = (a) => a.reduce((s, v) => s + (v - mean(a)) ** 2, 0) / (a.length - 1);
function interval(a) {
  const w = 3.182 * Math.sqrt((variance(a.slice(0, 4)) + variance(a.slice(4))) / 16);
  return [mean(a), mean(a) - w, mean(a) + w];
}
function stats(gs, arm, group) {
  const rows = gs
    .flatMap((g) => g[arm].rows)
    .filter((c) => group === "all" || c.near < 8.5 === (group === "contested"));
  const n = rows.length;
  const total = gs.reduce(
    (s, g) =>
      s +
      (group === "all"
        ? g[arm].eligible
        : group === "contested"
          ? g[arm].contested
          : g[arm].eligible - g[arm].contested),
    0,
  );
  const out = { eligiblePerGame: total / gs.length, marginalPerGame: n / gs.length };
  if (!n) return out;
  out.maxRetries = Math.max(...rows.map((r) => r.miss.retry));
  for (const r of rows) {
    assert.ok(r.draw >= r.low && r.draw < r.high);
    assert.equal(r.catch.sameComplete, 1);
    assert.ok(r.miss.recaught <= r.miss.retry);
  }
  for (const k of ["attempts", "shots"]) {
    out["actualDelta" + k] = 100 * mean(rows.map((r) => (r.success ? r.catch[k] - r.miss[k] : 0)));
    for (const arm of ["catch", "miss"])
      out["recaught" + arm + k] = rows
        .filter((r) => r.miss.recaught)
        .reduce((s, r) => s + r[arm][k], 0);
  }
  out.retryPct = 100 * mean(rows.map((r) => +(r.miss.retry > 0)));
  out.recaughtPct = 100 * mean(rows.map((r) => r.miss.recaught));
  out.sameCompletePct = 100 * mean(rows.map((r) => r.miss.sameComplete));
  out.actualCatchPct = 100 * mean(rows.map((r) => +r.success));
  for (const k of ["held", "loss", "attempts", "shots", "slot", "goals", "xg"]) {
    const scale = k === "held" ? 0.1 : 100;
    for (const a of ["miss", "catch"]) out[a + k] = scale * mean(rows.map((r) => r[a][k]));
    out["delta" + k] = out["catch" + k] - out["miss" + k];
  }
  return out;
}
console.log(
  "group,metric,openingPooled,progressedPooled,openingMean,openingLow,openingHigh,progressedMean,progressedLow,progressedHigh,change,changeLow,changeHigh",
);
for (const group of ["all", "contested", "open"]) {
  const pair = (gs) => ["opening", "season"].map((a) => stats(gs, a, group));
  const [a, b] = pair(games);
  const pairs = Object.values(grouped).map(pair);
  for (const key of Object.keys(a)) {
    const xs = pairs.map(([x]) => x[key]),
      ys = pairs.map(([, y]) => y[key]);
    const values = [
      a[key],
      b[key],
      ...interval(xs),
      ...interval(ys),
      ...interval(ys.map((y, i) => y - xs[i])),
    ];
    console.log(
      [group, key, ...values.map((v) => (Number.isFinite(v) ? v.toFixed(4) : ""))].join(","),
    );
  }
}
