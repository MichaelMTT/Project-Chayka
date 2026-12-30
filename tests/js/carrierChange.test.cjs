const test = require("node:test");
const assert = require("node:assert/strict");
async function setup(seed) {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { setupFor } = await import("../../src/renderer/sim/franchise/lines.mts");
  const league = createLeague({ ...defaultConfig(), seed: 100 });
  const input = setupFor(league, league.schedule[0]);
  input.seed = seed;
  for (const team of input.teams) team.adapts = false;
  return input;
}
for (const [seed, time, id, side] of [
  [7002, 3924.5, "p712", 0],
  [7003, 1204, "p886", 1],
]) {
  test("live change keeps the carrier and changes teammates, seed " + seed, async () => {
    const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
    const input = await setup(seed);
    const log = [
      { at: 0, side: "home", command: { type: "tactics", tactics: { entry: "Dump and chase" } } },
    ];
    async function change(version) {
      const game = await engineFor({ id: "blue-line-live", version }).open(input, log);
      const { frames } = await game.advance(time);
      game.close();
      return frames.slice(-2);
    }
    const [before, lost] = await change("0.17.0");
    const [prior, after] = await change("0.18.0");
    assert.deepEqual(prior, before);
    assert.equal(before.carrier, id);
    assert.equal(lost.carrier, null);
    assert.equal(after.t, time);
    assert.equal(after.carrier, id);
    assert.deepEqual(after.puck, lost.puck);
    const start = side * 6;
    const slot = before.onIce.indexOf(id);
    const expected = lost.onIce.slice(0, 12);
    expected[slot] = id;
    assert.deepEqual(after.onIce.slice(0, 12), expected);
    assert.equal(new Set(after.onIce).size, after.onIce.length);
    assert.deepEqual(
      after.onIce.slice(12),
      lost.onIce.slice(12).filter((p) => p !== id),
    );
    assert.ok(after.onIce.slice(start, start + 6).includes(id));
  });
}
test("a live goalie return waits for the extra attacker to release the puck", async () => {
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const match = new LiveMatch(await setup(7002), true);
  match.setNet(0, true);
  match.phase = "play";
  const team = match.teams[0];
  const carrier = team.ice.find((p) => p.slot === 5);
  assert.ok(carrier);
  match.holder = carrier;
  match.setNet(0, false);
  assert.equal(match.holder, carrier);
  Object.assign(carrier, { x: -18, y: -41, vy: 0 });
  match.exchangeNet(team, false);
  assert.equal(team.pulled, true);
  assert.equal(team.ice.length, 6);
  assert.deepEqual(
    team.ice.map((p) => p.slot),
    [0, 1, 2, 3, 4, 5],
  );
  assert.ok(team.ice.includes(carrier));
  assert.equal(match.leaving.has(carrier), false);
  assert.equal(team.roster.filter((p) => !p.goalie && p.on).length, 6);
});
