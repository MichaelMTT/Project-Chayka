const test = require("node:test");
const assert = require("node:assert/strict");

test("neutral-zone coverage accounts for the forward already chasing", async () => {
  const { defendSpot } = await import("../../src/renderer/engine/shape.mts");
  const { defaultTactics } = await import("../../src/renderer/sim/engine/contract.mts");
  const spots = (neutralZone, chaser, py) =>
    [0, 1, 2, 3, 4]
      .filter((i) => i !== chaser)
      .map((i) =>
        defendSpot(i, {
          px: 6,
          py,
          side: Math.sign(py) || 1,
          zone: 0,
          chaser,
          count: 5,
          edge: 0,
          plan: "normal",
          tactics: { ...defaultTactics, neutralZone },
        }),
      );
  for (const side of [-12, 12]) {
    for (const first of [0, 1, 2]) {
      const line = spots("1-3-1", first, side);
      const middle = line.filter(([x]) => x === -12);
      assert.deepEqual(
        middle.map(([, y]) => y).sort((a, b) => a - b),
        [-17, 0, 17].map((y) => y + side * 0.35),
      );
      assert.ok(line.some(([x, y]) => x < -18 && Math.abs(y) < 3));
    }
    const lock = spots("Left wing lock", 1, side);
    assert.deepEqual(
      lock.filter(([x]) => x === -18).map(([, y]) => y),
      [-22, 0, 22],
    );
  }
});
