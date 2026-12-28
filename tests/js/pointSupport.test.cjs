const test = require("node:test");
const assert = require("node:assert/strict");
test("point shots put a screen and rebound support in front without moving the power play", async () => {
  const { attackSpot } = await import("../../src/renderer/engine/shape.mts");
  const { defaultTactics } = await import("../../src/renderer/sim/engine/contract.mts");
  for (const py of [-15, 15]) {
    const spots = (offence, edge) =>
      [0, 1, 2, 3, 4].map((slot) =>
        attackSpot(
          slot,
          {
            px: 41,
            py,
            side: Math.sign(py),
            zone: 1,
            tactics: { ...defaultTactics, offence },
            count: 5,
            edge,
          },
          true,
        ),
      );
    const point = spots("Point shots", 0);
    assert.ok(point[1][0] >= 80 && Math.abs(point[1][1]) <= 4);
    assert.ok(point.some(([x, y]) => x >= 73 && py * y < 0 && Math.abs(y) > 5));
    assert.deepEqual(spots("Point shots", 1), spots("Cycle", 1));
  }
});

test("selective shooters wait on poor looks but take open chances", async () => {
  const { shotPreference } = await import("../../src/renderer/engine/live.mts");
  const styles = [
    "Work for the best chance",
    "Selective",
    "Balanced",
    "Shoot more",
    "Shoot on sight",
  ];
  const low = styles.map((style) => shotPreference(style, 0.02));
  assert.deepEqual(low, [-0.08, -0.04, 0, 0.03, 0.06]);
  assert.equal(shotPreference("Balanced", 0.15), 0);
  assert.ok(shotPreference(styles[0], 0.15) > shotPreference(styles[1], 0.15));
  assert.ok(shotPreference(styles[1], 0.15) > shotPreference(styles[4], 0.15));
});
