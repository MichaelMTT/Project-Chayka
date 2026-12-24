const test = require("node:test");
const assert = require("node:assert/strict");
test("only recognized gear and ability choices appear", async () => {
  const { equipment } = await import("../../src/renderer/models/equipmentRows.mts");
  const helmet = { value: 23, choices: { 23: "CCM FitLite" } };
  assert.deepEqual(
    equipment({
      helmet,
      unknown: helmet,
      jersey_tuck: { value: 3, choices: { 0: "No tuck" } },
      elite_edges_tier: { value: 2, choices: { 2: "All-Star" } },
    }),
    [
      ["Helmet", "CCM FitLite"],
      ["Elite Edges (experimental)", "All-Star"],
    ],
  );
  assert.deepEqual(
    equipment({ helmet: null, shoulder_pads: { value: 1, choices: null } }),
    [],
  );
});
