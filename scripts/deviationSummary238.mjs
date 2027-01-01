import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// Usage: node scripts/deviationPanel238.mjs | node scripts/deviationSummary238.mjs
const data = readFileSync(0, "utf8")
  .trim()
  .split(/\r?\n/)
  .map((line) => JSON.parse(line));
const arms = [
  "stock",
  "speed-",
  "speed+",
  "acceleration-",
  "acceleration+",
  "agility-",
  "agility+",
  "combined-",
  "combined+",
  "check65",
  "check-",
  "check+",
];
assert.equal(data.length, 24 * arms.length);
if (process.argv[2]) {
  const corrected = readFileSync(process.argv[2], "utf8")
    .trim()
    .split(/\r?\n/)
    .map((x) => JSON.parse(x));
  assert.equal(corrected.length, 48);
  for (const [j, row] of corrected.entries()) {
    assert.equal(row.qualityOnly, true);
    const original = data[Math.floor(j / 2) * arms.length + 10 + (j % 2)];
    assert.equal(original.i, row.i);
    assert.equal(original.arm, row.arm);
    assert.ok(!original.qualityOnly);
    Object.assign(original, row);
  }
}
for (const [n, { i, arm, hash, r }] of data.entries()) {
  assert.equal(arm, arms[n % arms.length]);
  if (r.post || r.changes) console.error({ i, arm, post: r.post, changes: r.changes });
  assert.equal(i, Math.floor(n / arms.length));
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(r.tested, r.failed + r.won);
  assert.ok(Object.values(r).every(Number.isFinite));
  r.awayGoals = r.goals - r.homeGoals;
  r.awayShots = r.shots - r.homeShots;
  r.regulation = r.period1 + r.period2 + r.period3;
  r.otherGoals = r.goals - r.regulation;
  assert.ok(r.otherGoals >= 0);
}
const sum = (x) => x.reduce((s, v) => s + v, 0);
const subset = (arm) => data.filter((r) => r.arm === arm).map((x) => x.r);
const base = subset("stock");
function paired(rows, ref, k) {
  const league = Array.from(
    { length: 6 },
    (_, l) => sum(rows.slice(4 * l, 4 * l + 4).map((x, i) => x[k] - ref[4 * l + i][k])) / 4,
  );
  const m = sum(league) / 6,
    h = 2.571 * Math.sqrt(sum(league.map((a) => (a - m) ** 2)) / 30);
  return [m, h].map((v) => +v.toFixed(3));
}
for (const arm of arms) {
  const rows = subset(arm),
    out = { arm };
  for (const k of Object.keys(base[0]))
    out[k] = [+sum(rows.map((r) => r[k])).toFixed(3), ...paired(rows, base, k)];
  console.log(JSON.stringify(out));
}
for (const name of ["speed", "acceleration", "agility", "combined", "check"]) {
  const out = { arm: name + " high-low" };
  for (const k of Object.keys(base[0])) out[k] = paired(subset(name + "+"), subset(name + "-"), k);
  console.log(JSON.stringify(out));
}
