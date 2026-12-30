const test = require("node:test");
const assert = require("node:assert/strict");
test("engine waves, net angles and shot odds stay accurate across the rink and long games", async () => {
  const { sine, cosine, netAngle, shotProbability } =
    await import("../../src/renderer/engine/stableMath.mts");
  for (const x of [0, -0, 20.712, 2.246, Math.PI / 2, Math.PI, -Math.PI, 524288, -524288, 1e6]) {
    assert.ok(Math.abs(sine(x) - Math.sin(x)) < 5e-11);
    assert.ok(Math.abs(cosine(x) - Math.cos(x)) < 5e-11);
  }
  assert.ok(Object.is(sine(-0), -0));
  assert.ok(Number.isNaN(sine(Infinity)));
  assert.equal(shotProbability(Infinity), 0.7);
  assert.equal(shotProbability(-Infinity), 0.003);
  assert.ok(Number.isNaN(shotProbability(NaN)));
  for (const y of [0, -0, 1e-15, -42, 42])
    for (const x of [0, -0, -11, 189]) {
      assert.ok(Math.abs(netAngle(y, x) - Math.atan2(Math.abs(y), x)) < 2e-15);
    }
  const errors = [0, 0, 0, 0];
  for (let i = -50000; i <= 50000; i++) {
    const x = i * 0.9,
      y = (i % 421) / 10,
      z = i / 5000;
    const delta = [
      Math.abs(sine(x) - Math.sin(x)),
      Math.abs(cosine(x) - Math.cos(x)),
      Math.abs(netAngle(y, x / 250) - Math.atan2(Math.abs(y), x / 250)),
      Math.abs(shotProbability(z) - Math.max(0.003, Math.min(0.7, 1 / (1 + Math.exp(-z))))),
    ];
    for (let k = 0; k < 4; k++) errors[k] = Math.max(errors[k], delta[k]);
  }
  assert.ok(
    errors.every((e) => e < 3e-15),
    errors.join(","),
  );
});
