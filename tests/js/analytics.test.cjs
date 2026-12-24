const test = require("node:test"),
  a = require("node:assert/strict");
test("all-situations rates require a positive denominator and mapped counts", async () => {
  const { rates } = await import("../../src/renderer/models/analytics.mts");
  const values = { toi: 1800, points: 2, shots: 3, fo_taken: 8, fo_won: 5, takeaways: 2, giveaways: 4 };
  const result = rates({ goalie: false, values }).values;
  a.equal(result.points_60, 4);
  a.equal(result.shots_60, 6);
  a.equal(result.hits_60, null);
  a.equal(result.fo_pct, 0.625);
  a.equal(result.net_takeaways, -2);
  a.equal(rates({ goalie: false, values: { ...values, toi: 0 } }).values.points_60, null);
});
test("zero samples, rounded rates, percentile midranks and spreadsheet cells", async () => {
  const { ratio, percentile, cell } = await import("../../src/renderer/models/analytics.mts");
  a.equal(ratio(2, 0), null);
  a.equal(ratio(null, 8), null);
  a.equal(ratio(2, 3).toFixed(3), "0.667");
  a.deepEqual(percentile([1, 2, 2, 4, null], 2), [50, 4]);
  a.deepEqual(percentile([], null), [null, 0]);
  for (const x of ["=2", " +cmd", "\t-9", "@abc"])
    a.ok(cell(x).startsWith("\"'"));
  a.equal(cell('a"b'), '"a""b"');
});
test("schedule isolates preseason and rejects missing dates", async () => {
  const { schedule } = await import("../../src/renderer/models/analytics.mts");
  const game = {
    teams: [1, 2],
    day: "2026-01-02",
    preseason: true,
    result: null,
  };
  a.equal(schedule([game], 1, null, false).length, 0);
  a.equal(schedule([game], 1, "2026-01-01", false).length, 0);
  a.equal(schedule([game], 1, "2026-01-01", true).length, 1);
});
