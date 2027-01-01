const test = require("node:test");
const assert = require("node:assert/strict");
const { assessIntervals, intervalScore } = require("../../scripts/faceoffIntervals.mjs");
const { evaluateFaceoffs } = require("../../scripts/faceoffPilot.mjs");
const row = (id, year, wins, attempts = 200) => ({
  id,
  year,
  wins,
  attempts,
  league: "NHL",
  position: "C",
  situation: "5on5",
});
const cohort = (n = 60, attempts = 200) =>
  Array.from({ length: n }, (_, i) => [
    row("pilot-" + i, 2024, attempts / 2, attempts),
    row("pilot-" + i, 2025, 100 + i, 200),
    row("pilot-" + i, 2026, 90 + (i % 20), 200),
  ]).flat();
const assess = (rows) => assessIntervals(rows, 2026);
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9);

test("central 95% interval score rewards sharpness and charges either missed tail", () => {
  near(intervalScore(0.4, 0.6, 0.5), 0.2);
  near(intervalScore(0.4, 0.6, 0.6), 0.2);
  near(intervalScore(0.4, 0.6, 0.39), 0.6);
  near(intervalScore(0.4, 0.6, 0.61), 0.6);
  assert.throws(() => intervalScore(0.6, 0.4, 0.5));
  assert.throws(() => intervalScore(0.4, 0.6, NaN));
});

test("prediction widths use past residuals only, with finite-sample order statistic", () => {
  const rows = cohort();
  const m = assess(rows);
  assert.deepEqual(m.calibration.byYear, [{ year: 2025, n: 60 }]);
  // Prior 50%, actual 50% through 79.5%, rank ceil(61*.95)=58.
  near(m.calibration.peerMargin, 57 / 200);
  near(m.calibration.medium.multiplier, 57 / 200 / Math.sqrt((0.25 / 401) * 3));
  assert.equal(m.calibration.medium.pooled, false);
  assert.equal(m.calibration.high.pooled, true);
  assert.equal(m.overall.n, 60);
  assert.equal(
    m.overall.analytic.coverage,
    evaluateFaceoffs(rows, 2025, 2026).predictiveCoverage95,
  );
  const adverse = assess(rows.map((r) => (r.year === 2026 ? { ...r, wins: 0 } : r)));
  assert.deepEqual(adverse.calibration, m.calibration);
  assert.equal(adverse.prior, m.prior);
  near(adverse.overall.calibrated.width, m.overall.calibrated.width);
  assert.ok(adverse.overall.calibrated.score > m.overall.calibrated.score);
  assert.deepEqual(assess([...rows, row("pilot-1", 2027, 200), row("pilot-1", 2020, 0)]), m);
  assert.ok(!JSON.stringify(m).includes("pilot-"));
});

test("short history, missing scope and sparse holdouts cannot imply calibrated evidence", () => {
  const few = assess(cohort(59));
  assert.equal(few.overall.calibrated, null);
  assert.equal(few.overall.peer, null);
  assert.equal(few.overall.n, 59);
  assert.equal(assessIntervals(cohort(), 2025).overall.calibrated, null);
  assert.equal(assess([]), null);
  for (const external of [
    { league: "SHL" },
    { position: "LW" },
    { situation: "all" },
    { league: undefined },
  ]) {
    const extra = cohort().map((r) => ({ ...r, ...external }));
    assert.equal(assess(extra), null);
    assert.deepEqual(assess([...cohort(), ...extra]), assess(cohort()));
  }
  const results = assess([
    ...cohort(),
    row("short", 2026, 37, 74),
    row("new", 2026, 40, 80),
    row("rare", 2025, 100, 199),
    row("rare", 2026, 40, 80),
  ]);
  assert.deepEqual([results.shortHoldout, results.noHistory, results.lowSample], [1, 1, 1]);
  assert.equal(results.overall.n, 60);
  assert.throws(() => assess([...cohort(), row("pilot-1", 2025, 100)]));
});

test("exposure strata and pooled fallback require actual prior evidence, no floor on widths", () => {
  const high = cohort(60, 800).map((r) => ({
    ...r,
    id: "heavy-" + r.id,
    wins: r.attempts / 2 + (r.year === 2025 ? 3 : r.year === 2026 ? -20 : 0),
  }));
  const scored = assess([...high, ...cohort()]);
  assert.equal(scored.calibration.high.pooled, false);
  assert.ok(scored.calibration.high.multiplier > 0 && scored.calibration.high.multiplier < 1.96);
  assert.ok(scored.calibration.medium.multiplier > 0);
  assert.equal(scored.high.n, 60);
  assert.ok(scored.high.calibrated.width < scored.high.analytic.width);
  // An abrupt shift to 40% in the test season can miss every interval.
  assert.equal(scored.high.calibrated.coverage, 0);
  assert.equal(scored.medium.n, 60);
  const sparse = assess([...high.slice(0, 30), ...cohort()]);
  assert.equal(sparse.calibration.high.pooled, true);
  assert.equal(sparse.calibration.high.n, 10);
});

test("preseason widths ignore future workload and outcomes for a fixed returning cohort", () => {
  const rows = [...cohort(), ...cohort(60, 800).map((r) => ({ ...r, id: "other-" + r.id }))];
  const preseason = (sample) => assessIntervals(sample, 2026, "preseason");
  const doubled = rows.map((r) =>
    r.year === 2026 ? { ...r, wins: 2 * r.wins, attempts: 2 * r.attempts } : r,
  );
  const collapse = doubled.map((r) => (r.year === 2026 ? { ...r, wins: 0 } : r));
  const before = preseason(rows),
    after = preseason(doubled),
    shifted = preseason(collapse);
  assert.deepEqual(before.calibration, after.calibration);
  assert.deepEqual(before.calibration, shifted.calibration);
  for (const group of ["overall", "medium", "high"]) {
    assert.ok(before[group].n > 0);
    assert.equal(before[group].meanWorkload, after[group].meanWorkload);
    assert.equal(before[group].meanObserved * 2, after[group].meanObserved);
    for (const method of ["analytic", "calibrated", "peer"]) {
      assert.deepEqual(before[group][method], after[group][method]);
      assert.equal(before[group][method].width, shifted[group][method].width);
    }
  }
  assert.ok(before.overall.calibrated.score < shifted.overall.calibrated.score);
  // Same perturbation must affect the old conditional-exposure path.
  assert.ok(assess(doubled).overall.calibrated.width < assess(rows).overall.calibrated.width);
  assert.throws(() => assessIntervals(rows, 2026, "typo"));
});

test("preseason workload includes nonreturners and shrinks only observed seasons toward their peer cohort", () => {
  const rows = [
    row("return", 2024, 200, 400),
    row("return", 2025, 100, 200),
    row("absent", 2025, 400, 800),
    row("too-few", 2025, 15, 30),
    row("return", 2026, 40, 80),
  ];
  const result = assessIntervals(rows, 2026, "preseason");
  const peer = (400 * 0.6 + 200 + 800) / (0.6 + 1 + 1);
  const expected = (400 * 0.6 + 200 + peer) / (1.6 + 1);
  near(result.overall.meanWorkload, expected);
  near(result.overall.analytic.width, 200 * 1.96 * Math.sqrt((0.25 / 641) * (1 + 640 / expected)));
  assert.equal(result.eligible, 2);
  assert.equal(result.overall.n, 1);
  assert.equal(result.overall.calibrated, null);
  assert.equal(result.high.meanWorkload, null);
  const foreign = rows.map((r) => ({ ...r, league: "SHL" }));
  assert.deepEqual(assessIntervals([...rows, ...foreign], 2026, "preseason"), result);
});

test("each residual uses only workload and rates available at its own preseason", () => {
  const rows = cohort().map((r) =>
    r.year === 2025 ? { ...r, wins: r.wins * 3, attempts: 600 } : r,
  );
  const result = assessIntervals(rows, 2026, "preseason");
  // Prior is 50% on 200 draws per player. The calibration year had 600
  // draws each. Using 600 for this residual would artificially narrow it.
  near(result.calibration.medium.multiplier, 57 / 200 / Math.sqrt((0.25 / 401) * 3));
  assert.notEqual(result.calibration.medium.multiplier, assess(rows).calibration.medium.multiplier);
  assert.equal(result.calibration.high.pooled, true);
});

test("Preseason coverage separates missing centres, light deployment and newcomers", () => {
  const rows = [
    row("gone", 2025, 110),
    row("light", 2025, 110),
    row("return", 2025, 100),
    row("return", 2026, 102),
    row("light", 2026, 30, 74),
    row("new", 2026, 10, 20),
    row("new2", 2026, 90),
  ];
  const result = assessIntervals(rows, 2026, "preseason");
  assert.deepEqual(result.cohort, {
    eligible: 3,
    missingFromScope: 1,
    returningBelowMinimum: 1,
    evaluated: 1,
  });
  assert.equal(result.shortHoldout, 2);
  assert.equal(result.noHistory, 1);
});

test("Player-excluded preseason folds need independent support and hide identity", () => {
  const run = (rows) => assessIntervals(rows, 2026, "preseason", true);
  const sparse = run(cohort(60));
  assert.ok(sparse.overall.calibrated);
  assert.equal(sparse.overall.crossFit, null);
  const rows = cohort(61);
  const r = run(rows);
  assert.ok(r.overall.crossFit.width > 0);
  assert.equal(JSON.stringify(r).includes("pilot-"), false);
  const changed = run(
    rows.map((x) => (x.year === 2026 ? { ...x, attempts: x.attempts * 2, wins: x.wins * 2 } : x)),
  );
  assert.deepEqual(changed.overall.crossFit, r.overall.crossFit);
  const adverse = run(rows.map((x) => (x.year === 2026 ? { ...x, wins: 0 } : x)));
  assert.equal(adverse.overall.crossFit.width, r.overall.crossFit.width);
  assert.ok(adverse.overall.crossFit.score > r.overall.crossFit.score);
});
