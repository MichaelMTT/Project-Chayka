const test = require("node:test");
const assert = require("node:assert/strict");

test("penalty killers leave defenders high and provide distinct rush outlets", async () => {
  const { attackSpot } = await import("../../src/renderer/engine/shape.mts");
  const { defaultTactics, tacticChoices } =
    await import("../../src/renderer/sim/engine/contract.mts");
  for (const py of [-18, 18]) {
    const depth = {};
    for (const penaltyKill of tacticChoices.penaltyKill) {
      const read = {
        px: 60,
        py,
        side: Math.sign(py) || 1,
        zone: 1,
        count: 4,
        edge: -1,
        tactics: { ...defaultTactics, penaltyKill },
      };
      const spots = [0, 1, 3, 4].map((i) => attackSpot(i, read, true));
      assert.equal(new Set(spots.map(String)).size, 4);
      assert.ok(spots[2][0] < 25 && spots[3][0] < 25);
      depth[penaltyKill] = spots[0][0];
    }
    assert.ok(depth.Aggressive > depth.Box);
  }
});
