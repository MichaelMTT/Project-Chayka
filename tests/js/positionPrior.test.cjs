const test = require("node:test"),
  assert = require("node:assert/strict");
const { generatedPanel, roleBands } = require("../../scripts/positionPrior.mjs");
test("role families deliberately overlap, with no imputation from private skills", () => {
  const equal = Object.fromEntries(
    ["shooting", "passing", "defence", "physical", "skating", "puck"].map((k) => [k, [70, 90]]),
  );
  const w = roleBands("LW", equal),
    d = roleBands("LD", equal);
  assert.ok(!("Shutdown D" in w) && !("Sniper" in d));
  assert.ok(Object.values(w).every((range) => range[0] === 70 && range[1] === 90));
  assert.equal(roleBands("C", equal)["PK forward"], null);
  assert.deepEqual(roleBands("G", equal), { Goalie: null });
  assert.equal(
    roleBands("LD", { defence: [70, 90], ratings: { physical: 99, skating: 97 } })["Shutdown D"],
    null,
  );
  assert.equal(roleBands("LW", { ...equal, defence: [90, 65] })["Defensive forward"], null);
});
test("whole fictional profiles preserve overall and deterministic draws", () => {
  const get = generatedPanel(9201);
  for (const [position, style] of [
    ["LW", "checker"],
    ["LD", "crease"],
    ["C", "pressure"],
    ["G", "neutral"],
  ]) {
    const result = get(position, 80, 24, style, 11);
    assert.equal(result.ovr, 80);
    assert.deepEqual(result, get(position, 80, 24, style, 11));
    assert.ok(Object.values(result.reference).every(([lo, hi]) => lo <= hi));
  }
  assert.equal(get("LW", 1, 24, "checker", 11), null);
  assert.throws(() => get("LD", 80, 24, "finisher", 11));
  assert.throws(() => get("G", 80, 24, "checker", 11));
});
test("goalie bounds and partial bands never create phantom scores", () => {
  for (const missing of [undefined, null, [, 80], [70, Infinity], [NaN, 80], [-1, 90], [78, 100]])
    assert.equal(roleBands("G", { goaltending: missing }).Goalie, null);
  assert.deepEqual(roleBands("G", { goaltending: [71, 87], shooting: [98, 99] }), {
    Goalie: [71, 87],
  });
  const w = roleBands("RW", { shooting: [85, 91], puck: [72, 80], skating: [75, 80] });
  assert.deepEqual(w.Sniper, [80.4, 86.6]);
  assert.equal(w.Playmaker, null);
});
