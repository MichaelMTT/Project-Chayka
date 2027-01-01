import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const data = readFileSync(process.argv[2], "utf8")
  .trim()
  .split(/\r?\n/)
  .map((x) => JSON.parse(x));
assert.equal(data.length, 168);
const arms = [
  "stock",
  "speed-",
  "speed+",
  "acceleration-",
  "acceleration+",
  "agility-",
  "agility+",
];
const sum = (x) => x.reduce((a, b) => a + b, 0);
function samples(arm) {
  const s = data.filter((x) => x.arm === arm).sort((a, b) => a.i - b.i);
  assert.equal(s.length, 24);
  return s.map((x, i) => {
    assert.equal(i, x.i);
    assert.ok(x.minutes > 0 && x.challenges > 0 && x.finishes > 0 && x.attempts > 0 && x.looks > 0);
    return {
      hits: ((x.carrier + x.after + x.loose) * 60) / x.minutes,
      carrier: (x.carrier * 60) / x.minutes,
      after: (x.after * 60) / x.minutes,
      loose: (x.loose * 60) / x.minutes,
      shots: (x.shots * 60) / x.minutes,
      attempts: (x.attempts * 60) / x.minutes,
      challenged: (1000 * x.carrier) / x.challenges,
      finished: (1000 * x.after) / x.finishes,
      chosen: (100 * x.chosen) / x.looks,
      onNet: (100 * x.shots) / x.attempts,
    };
  });
}
const base = samples("stock");
for (const arm of arms) {
  const s = samples(arm),
    row = { arm };
  for (const k in base[0]) {
    const paired = s.map((r, i) => r[k] - base[i][k]);
    const means = Array.from({ length: 6 }, (_, l) => sum(paired.slice(4 * l, 4 * l + 4)) / 4);
    const m = sum(means) / 6,
      half = 2.571 * Math.sqrt(sum(means.map((x) => (x - m) ** 2)) / 30);
    row[k] = [sum(s.map((x) => x[k])) / 24, m, half].map((x) => +x.toFixed(3));
  }
  console.log(JSON.stringify(row));
}
