const test = require("node:test");
const assert = require("node:assert/strict");
test("position filters count each player once including secondary positions", async () => {
  const { positions, atPosition, listedPositions } =
    await import("../../src/renderer/sim/franchise/positions.mts");
  const rows = [["C", "LW"], ["RW", "LW"], ["LW"], ["LD", "RD"], ["RD"], ["G"], ["C"]].map(
    ([position, alternate]) => ({ position, alternate }),
  );
  const expected = {
    All: [0, 1, 2, 3, 4, 5, 6],
    F: [0, 1, 2, 6],
    C: [0, 6],
    LW: [0, 1, 2],
    RW: [1],
    W: [0, 1, 2],
    D: [3, 4],
    LD: [3],
    RD: [3, 4],
    G: [5],
  };
  for (const key of positions)
    assert.deepEqual(
      rows.flatMap((r, i) => (atPosition(r, key) ? [i] : [])),
      expected[key],
      key,
    );
  assert.deepEqual(rows.map(listedPositions), ["C/LW", "RW/LW", "LW", "LD/RD", "RD", "G", "C"]);
});
