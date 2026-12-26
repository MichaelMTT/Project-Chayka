const test = require("node:test");
const assert = require("node:assert/strict");

test("power play shot regions follow home changes of end and exclude other strengths", async () => {
  const { counts } = await import("../../scripts/powerPlayLab.mjs");
  const shot = { type: "shot", side: "home", strength: "5v4", period: 1, x: 35, y: 8 };
  const row = counts({
    final: { teams: [{ ppChances: 4, ppGoals: 2 }] },
    events: [
      shot,
      { ...shot, period: 2, x: -35, y: -8 },
      { ...shot, type: "goal", period: 2, x: -76, y: 3 },
      { ...shot, type: "goal", strength: "5v3" },
      { ...shot, type: "pass" },
      { ...shot, side: "away" },
      { ...shot, y: undefined },
    ],
  });
  assert.deepEqual(row, { opportunities: 4, goals: 2, attempts: 3, point: 2, inside: 1, right: 2 });
});
