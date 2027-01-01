const test = require("node:test");
const assert = require("node:assert/strict");
const { assessGoalies } = require("../../scripts/goalieEvidence.mjs");
const row = (id, year, shots, goals, xGoals) => ({
  id,
  year,
  shots,
  goals,
  xGoals,
  league: "NHL",
  position: "G",
  situation: "5on5",
});
const assess = (rows) => assessGoalies(rows, 2026);
const sample = [
  row("a", 2025, 500, 30, 40),
  row("b", 2025, 500, 30, 20),
  row("a", 2026, 200, 12, 14),
  row("b", 2026, 200, 12, 10),
];

test("equal recorded saves can have different modeled context, held-out residual uses shots on goal", () => {
  const r = assess(sample);
  assert.equal(r.overall.meanHistoryWeight, 0.5);
  assert.deepEqual(r.overall.rmse, { raw: 1, pooled: 1, observed: 1, shrunk: 0 });
  assert.equal(r.overall.gain95.pooled, null);
  assert.equal(r.established, null);
  const neutral = assess(sample.map((r) => (r.year === 2026 ? { ...r, xGoals: r.goals } : r)));
  assert.deepEqual(neutral.overall.rmse, { raw: 2, pooled: 0, observed: 0, shrunk: 1 });
});

test("only preceding season enters weights, including non-returners, with stable workload splits", () => {
  const rows = [
    ...sample,
    row("former", 2025, 1000, 60, 80),
    row("c", 2025, 1000, 60, 60),
    row("c", 2026, 150, 10, 10),
  ];
  const result = assess(rows);
  assert.equal(result.pooled, (100 * 20) / 3000);
  assert.equal(result.limited.n, 2);
  assert.equal(result.established.n, 1);
  assert.equal(result.established.meanHistoryWeight, 2 / 3);
  const doubled = assess(
    rows.map((r) =>
      r.year === 2026 ? { ...r, shots: 2 * r.shots, goals: 2 * r.goals, xGoals: 2 * r.xGoals } : r,
    ),
  );
  assert.equal(doubled.overall.testShots, result.overall.testShots * 2);
  assert.deepEqual(doubled.overall.rmse, result.overall.rmse);
  assert.deepEqual(
    result,
    assess([...rows, row("a", 2027, 1000, 0, 900), row("a", 2024, 1000, 0, 900)]),
  );
});

test("exclude short samples and absent xG without imputation or cross-league substitution", () => {
  const rows = [
    ...sample,
    row("low", 2025, 299, 30, 30),
    row("low", 2026, 150, 15, 15),
    row("short", 2026, 149, 1, 10),
    row("unknown", 2025, 300, 12, null),
    row("unknown", 2026, 200, 8, 8),
    row("new", 2026, 150, 20, 16),
  ];
  const result = assess(rows);
  assert.deepEqual(result.excluded, { shortTest: 1, noPrior: 1, sparsePrior: 1, noContext: 1 });
  assert.equal(result.overall.n, 2);
  assert.equal(result.eligible, 2);
  for (const alt of [
    { league: "SHL" },
    { position: "C" },
    { situation: "all" },
    { league: null },
  ]) {
    const extra = sample.map((r) => ({ ...r, ...alt }));
    assert.deepEqual(assess([...rows, ...extra]), result);
    assert.equal(assess(extra), null);
  }
  assert.throws(() => assess([...rows, sample[0]]));
  assert.throws(() => assess([...rows, row("bad", 2025, 200, 201, 5)]));
  assert.throws(() => assess([...rows, row("bad", 2025, 200, 5, -1)]));
});

test("paired bootstrap is deterministic, suppresses tiny cohorts and never emits identifiers", () => {
  const rows = Array.from({ length: 12 }, (_, i) =>
    sample.map((r) => ({ ...r, id: "synthetic-" + i + r.id })),
  ).flat();
  const result = assess(rows);
  assert.deepEqual(result, assess([...rows].reverse()));
  assert.deepEqual(result.overall.gain95.raw, [1, 1]);
  assert.ok(!JSON.stringify(result).includes("synthetic-"));
});
