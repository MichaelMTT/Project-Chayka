const test = require("node:test"),
  assert = require("node:assert/strict");
const player = (playerId = 1, overall = 82) => ({
  name: "Émile",
  position: "C",
  playerId,
  prospectYear: 2027,
  bio: { birth: "2008-09-22", overall, attributes: { Speed: 80 } },
});
test("classes exclude unknown years and sort missing ratings last, age follows simulation day", async () => {
  const { pool, years, ageOn } = await import("./scoutModel.mts");
  const rows = [player(2, null), player(), { ...player(), prospectYear: null }];
  assert.deepEqual(years(rows), [2027]);
  assert.deepEqual(pool(rows, 2028), []);
  assert.equal(pool(rows, 2027)[0].playerId, 1);
  assert.equal(ageOn(player(), "2026-09-21"), 17);
  assert.equal(ageOn(player(), "2026-09-22"), 18);
  assert.equal(ageOn(player(), null), null);
});
