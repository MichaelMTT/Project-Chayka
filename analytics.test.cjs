const test = require("node:test"),
  a = require("node:assert/strict");
test("zero samples, rounded rates, percentile midranks and spreadsheet cells", async () => {
  const { ratio, percentile, cell } = await import("./analytics.mts");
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
  const { schedule } = await import("./analytics.mts");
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
