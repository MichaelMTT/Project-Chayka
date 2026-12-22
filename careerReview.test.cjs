const test = require("node:test"),
  a = require("node:assert/strict");
test("repeated observed changes collapse, ambiguous profiles stay unlinked", async () => {
  const { intervalChanges } = await import("./careerReview.mts");
  const p = { name: "One", playerId: 1, team: 2 },
    e = {
      ...p,
      field: "Club",
      oldTeam: 1,
      newTeam: 2,
      before: "A",
      after: "B",
    };
  const d = {
    controlledTeam: 1,
    baseline: "2026-01-01",
    overview: { simulationDate: "2026-01-02" },
    players: [p],
    observedChanges: [e, e],
  };
  a.equal(intervalChanges(d).length, 1);
  a.equal(intervalChanges(d)[0].p, p);
  a.equal(intervalChanges({ ...d, players: [p, p] })[0].p, undefined);
  a.deepEqual(intervalChanges({ ...d, baseline: null }), []);
});
test("upgraded journals preserve absent seasons and separate manual observations", async () => {
  const { timeline } = await import("./careerReview.mts");
  const items = [
    { year: 2028, kind: "Note", text: "Keep" },
    { year: 2025, points: 22 },
    { year: null, kind: "Note" },
  ];
  const t = timeline(items);
  a.equal(t[0].high, null);
  a.equal(t[0].notes[0].text, "Keep");
  a.deepEqual(t[1].gap, [2026, 2027]);
  a.equal(items.length, 3);
});
