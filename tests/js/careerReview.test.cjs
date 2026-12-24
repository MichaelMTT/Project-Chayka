const test = require("node:test"),
  a = require("node:assert/strict");
test("repeated observed changes collapse, ambiguous profiles stay unlinked", async () => {
  const { intervalChanges } = await import("../../src/renderer/models/careerReview.mts");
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
  const { timeline } = await import("../../src/renderer/models/careerReview.mts");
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

test("same-day observations are opt-in, deduplicate reloads and stay out of personal notes", async () => {
  const { unrecorded, intervalChanges, timeline } =
    await import("../../src/renderer/models/careerReview.mts");
  const change = {
    playerId: 0,
    name: "Unverified",
    oldTeam: 1,
    newTeam: 1,
    field: "Salary",
    before: "$10",
    after: "$20",
  };
  const d = {
    controlledTeam: 1,
    baseline: "2026-09-18",
    overview: { year: 2026, simulationDate: "2026-09-18" },
    players: [{ playerId: 0, team: 1, name: "Unverified" }],
    observedChanges: [change, change],
  };
  const first = unrecorded(d, []);
  a.equal(first.length, 1);
  a.equal(intervalChanges(d)[0].p, undefined);
  a.deepEqual(unrecorded({ ...d, version: "reloaded" }, first), []);
  a.equal(
    unrecorded({ ...d, observedChanges: [{ ...change, after: "$30" }] }, first)
      .length,
    1,
  );
  a.equal(unrecorded(d, []).length, 1);
  const row = timeline(first)[0];
  a.equal(row.notes.length, 0);
  a.equal(row.changes.length, 1);
  a.equal(row.high, null);
  a.deepEqual(unrecorded({ ...d, baseline: "2026-10-01" }, []), []);
});
test("reused player IDs and unrelated clubs cannot create incorrect observation links", async () => {
  const { intervalChanges } = await import("../../src/renderer/models/careerReview.mts");
  const p = { playerId: 8, name: "A", team: 1 },
    e = {
      ...p,
      oldTeam: 2,
      newTeam: 1,
      field: "Club",
      before: "B",
      after: "A",
    };
  const d = {
    controlledTeam: 1,
    baseline: "2026-01-01",
    overview: { simulationDate: "2026-01-02" },
    players: [p, { ...p, name: "B" }],
    observedChanges: [e],
  };
  a.equal(intervalChanges(d)[0].p, undefined);
  a.deepEqual(intervalChanges({ ...d, controlledTeam: 3 }), []);
});
