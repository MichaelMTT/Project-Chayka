// Run with a UTF-8 capture of goalieControlPanel238.mjs on stdin.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const data = readFileSync(0, "utf8")
  .replace(/^\uFEFF/, "")
  .trim()
  .split(/\r?\n/)
  .map((x) => JSON.parse(x));
assert.equal(data.length, 72);
const sum = (a) => a.reduce((n, x) => n + x, 0);
for (const v of [null, 60, 90]) {
  const rows = data.filter((r) => r.v === v),
    base = data.filter((r) => r.v === null);
  assert.equal(rows.length, 24);
  rows.forEach((r, i) => {
    assert.equal(r.i, i);
    assert.ok(r.n >= r.won && r.n >= r.flips);
  });
  const stats = {};
  for (const k of ["n", "won", "flips", "goals", "attempts", "penalties"]) {
    const pairs = rows.map((r, i) => r[k] - base[i][k]);
    const means = Array.from({ length: 6 }, (_, i) => sum(pairs.slice(4 * i, 4 * i + 4)) / 4);
    const delta = sum(means) / 6;
    stats[k] = [
      sum(rows.map((r) => r[k])),
      delta,
      2.571 * Math.sqrt(sum(means.map((x) => (x - delta) ** 2)) / 30),
    ].map((x) => +x.toFixed(3));
  }
  console.log(JSON.stringify({ v, stats }));
}
