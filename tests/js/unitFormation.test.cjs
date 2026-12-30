const test = require("node:test");
const assert = require("node:assert/strict");

// In lineup order, not position order. Puck at centre point for the PK.
// These fixtures should be revisited if live.mts changes its unit assignments.
const expected = {
  powerPlay: {
    "1-3-1": [
      [38, 0],
      [62, 25],
      [68, 2],
      [62, -25],
      [83, 1],
    ],
    Umbrella: [
      [37, 0],
      [54, 26],
      [80, 6],
      [54, -26],
      [83, -5],
    ],
    Overload: [
      [38, 8],
      [60, 30],
      [70, 8],
      [84, 20],
      [83, -2],
    ],
  },
  penaltyKill: {
    Box: [
      [-60, 10],
      [-60, -10],
      [-80, -7],
      [-80, 7],
    ],
    Diamond: [
      [-68, 13],
      [-54, 0],
      [-68, -13],
      [-82, 0],
    ],
    Wedge: [
      [-70, 0],
      [-52, 0],
      [-81, -8],
      [-81, 8],
    ],
    Aggressive: [
      [-43, 9],
      [-43, -9],
      [-80, -7],
      [-80, 7],
    ],
  },
};
for (const unit of Object.keys(expected)) {
  test(unit + " places each dressed slot in the selected system, looking up ice", async () => {
    const { defaultTactics, tacticChoices } =
      await import("../../src/renderer/sim/engine/contract.mts");
    const { formation, height, width, origin } =
      await import("../../src/renderer/sim/ui/formation.mts");
    assert.deepEqual(Object.keys(expected[unit]), tacticChoices[unit]);
    for (const choice of tacticChoices[unit]) {
      const markers = formation(unit, Object.freeze({ ...defaultTactics, [unit]: choice }));
      assert.deepEqual(
        markers.map(({ left, top }) => [
          Math.round(origin(unit) - (top * height) / 100),
          Math.round((left * width) / 100 - width / 2),
        ]),
        expected[unit][choice],
        choice,
      );
      for (const { left, top } of markers) {
        assert.ok(left > 0 && left < 100 && top > 0 && top < 100);
      }
    }
  });
}
