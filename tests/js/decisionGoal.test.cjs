const test = require("node:test");
const assert = require("node:assert/strict");
const load = import("../../src/renderer/sim/franchise/decisionGoal.mts");
test("the winning goal ignores shot copies and insurance goals, including in a comeback", async () => {
  const { decisionGoal } = await load;
  const events = ["away", "home", "home", "home", "away"].flatMap((side, id) => [
    { id: id * 2, type: "shot", outcome: "goal", side },
    { id: id * 2 + 1, type: "goal", side },
  ]);
  const report = { score: [3, 2], finish: "REG", events };
  assert.deepEqual(decisionGoal(report), { index: 3, event: events[7], shootout: false });
  assert.equal(decisionGoal({ ...report, finish: "TIE", score: [2, 2] }), undefined);
  assert.equal(decisionGoal({ score: [0, 1], finish: "OT", events: [events[1]] }).event.id, 1);
});
test("shootout decision counts successful attempts separately from regulation goals", async () => {
  const { decisionGoal } = await load;
  const attempts = ["saved", "goal", "goal", "goal", "missed", "saved"].map((outcome, id) => ({
    id,
    type: "shootout",
    side: id % 2 ? "away" : "home",
    outcome,
  }));
  const events = [{ type: "goal", side: "away" }, { type: "goal", side: "home" }, ...attempts];
  const report = { score: [1, 2], finish: "SO", events };
  assert.equal(decisionGoal(report).event, attempts[3]);
  assert.equal(decisionGoal(report).shootout, true);
  assert.equal(decisionGoal({ ...report, events: events.slice(0, 2) }), undefined);
});
