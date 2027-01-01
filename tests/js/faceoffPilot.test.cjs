const test = require("node:test");
const assert = require("node:assert/strict");
const { estimateFaceoffs, evaluateFaceoffs } = require("../../scripts/faceoffPilot.mjs");

const row = (id, year, wins, attempts) => ({ id, year, wins, attempts });
const check = (rows) => evaluateFaceoffs(rows, 2025, 2026);
const base = [
  row("one", 2025, 120, 200),
  row("two", 2025, 80, 200),
  row("one", 2026, 55, 100),
  row("two", 2026, 45, 100),
];

test("draw exposure shrinks toward peers and reduces approximate uncertainty", () => {
  assert.equal(estimateFaceoffs(110, 199), null);
  const a = estimateFaceoffs(120, 200),
    b = estimateFaceoffs(600, 1000);
  assert.equal(a.probability, 0.55);
  assert.ok(a.low < a.probability && a.probability < a.high);
  assert.ok(b.probability > a.probability && b.high - b.low < a.high - a.low);
  assert.equal(estimateFaceoffs(1000, 1000).offset, 10);
  assert.equal(estimateFaceoffs(0, 1000).offset, -10);
});

test("one-step forecasts compare the same held-out players against both baselines", () => {
  const m = check(base);
  assert.equal(m.evaluated, 2);
  assert.equal(m.modelRmse, 0);
  assert.equal(m.predictiveCoverage95, 1);
  for (const error of [m.rawRmse, m.baselineRmse]) assert.ok(Math.abs(error - 5) < 1e-10);
  assert.ok(Math.abs(m.mappedRmse - 0.05) < 1e-10);
  const adverse = check([...base.slice(0, 2), row("one", 2026, 0, 100)]);
  assert.equal(adverse.predictiveCoverage95, 0);
  assert.equal(adverse.prior, m.prior);
  assert.equal(adverse.eligible, m.eligible);
});

test("only three prior seasons contribute, threshold and sparse-data exclusions stay separate", () => {
  const rows = [
    row("a", 2023, 50, 100),
    row("a", 2024, 50, 100),
    row("a", 2025, 52, 104),
    row("b", 2025, 50, 100),
    row("a", 2026, 38, 75),
    row("b", 2026, 50, 100),
    row("c", 2026, 45, 90),
    row("d", 2026, 37, 74),
  ];
  const m = check(rows);
  for (const key of ["evaluated", "eligible", "lowSample", "shortHoldout", "noHistory"])
    assert.equal(m[key], 1);
  assert.deepEqual(check([...rows.reverse(), row("a", 2022, 0, 900), row("a", 2027, 900, 900)]), m);
  assert.equal(check([base[0], row("b", 2026, 50, 100)]).modelRmse, null);
});

test("reject invalid, overlapping, duplicate or ambiguous observations", () => {
  for (const invalid of [
    base[0],
    row("x", 2025, 1, 0),
    row("", 2025, 2, 3),
    row("x", 2025, 0.5, 1),
  ])
    assert.throws(() => check([...base, invalid]));
  assert.throws(() => evaluateFaceoffs(base, 2025, 2025));
  assert.throws(() => check(base.slice(0, 2)));
  assert.throws(() => estimateFaceoffs(NaN, 200));
});
