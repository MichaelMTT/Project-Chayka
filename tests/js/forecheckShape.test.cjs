const test = require("node:test");
const assert = require("node:assert/strict");
test("each forecheck keeps its layers when a different forward pressures the carrier", async () => {
  const { defendSpot } = await import("../../src/renderer/engine/shape.mts");
  const { defaultTactics } = await import("../../src/renderer/sim/engine/contract.mts");
  for (const forecheck of ["1-2-2", "1-1-3", "1-3-1", "2-1-2", "2-3"]) {
    for (const chaser of [0, 1, 2]) {
      const second = forecheck.startsWith("2") ? (chaser + 1) % 3 : undefined;
      const spots = [0, 1, 2, 3, 4]
        .filter((s) => s !== chaser && s !== second)
        .map((s) =>
          defendSpot(s, {
            px: 72,
            py: 14,
            side: 1,
            zone: 1,
            chaser,
            second,
            count: 5,
            edge: 0,
            plan: "normal",
            tactics: { ...defaultTactics, forecheck },
          }),
        );
      const layers = [...new Set(spots.map(([x]) => x))].sort((a, b) => b - a);
      assert.deepEqual(
        layers.map((x) => spots.filter(([d]) => d === x).length),
        forecheck.split("-").slice(1).map(Number),
        forecheck,
      );
      assert.equal(new Set(spots.map(String)).size, spots.length);
    }
  }
});
