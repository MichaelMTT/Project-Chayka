const test = require("node:test"),
  a = require("node:assert/strict");
test("career keys ignore slot reuse and season resets never accumulate totals", async () => {
  const { journalKey, bests, dueWithin } = await import("../../src/renderer/models/career.mts");
  a.notEqual(journalKey("A"), journalKey("B"));
  const rows = [
    { year: 2026, points: 80 },
    { year: 2026, points: 90 },
    { year: 2027, points: 1 },
  ];
  a.deepEqual(bests(rows), [
    [2026, 90],
    [2027, 1],
  ]);
  a.equal(dueWithin("2026-10-31", "2026-11-01", 1), true);
  a.equal(dueWithin(null, "2026-11-01", 5), false);
});
test("changed class retains missing and renamed prospects pending confirmation", async () => {
  const { follow } = await import("../../src/renderer/models/career.mts");
  const id = JSON.stringify([1, "2000-01-01", "A"]),
    p = { playerId: 1, name: "B", bio: { birth: "2000-01-01" } };
  a.equal(follow(id, [p]).match, undefined);
  a.equal(follow(id, [p, p]).choices.length, 2);
  a.equal(follow(id, []).choices.length, 0);
  a.equal(follow(id, [{ ...p, name: "A" }]).match.name, "A");
});
