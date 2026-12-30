const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
async function setup() {
  const { createLeague, defaultConfig } = await import(sim + "franchise/create.mts");
  const { setupFor } = await import(sim + "franchise/lines.mts");
  const league = createLeague({ ...defaultConfig(), seed: 100 });
  const input = setupFor(league, league.schedule[0]);
  for (const team of input.teams) team.adapts = false;
  return input;
}
test("compare the same solo rush decisions before seeded games diverge", async () => {
  const { LiveMatch: Prior } = await import(sim + "engine/frozen/live-0.18.0/live.mts");
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const input = await setup();
  // Play the old choices up to each decision. Only the new match instance is instrumented.
  for (const [seed, entry, tick, id, expected] of [
    [7001, "Carry in", 3543, "p710", "pass"], // moving wide
    [7001, "Carry in", 27938, "p876", "carry"],
    [7002, "Carry in", 15836, "p701", "shot"],
    [7002, "Dump and chase", 14128, "p702", "shot"],
    [7003, "Dump and chase", 30255, "p892", "pass"], // pursuer catches up
  ]) {
    const match = new LiveMatch({ ...structuredClone(input), seed }, false);
    match.setTactics(0, { ...input.teams[0].tactics, entry });
    // Reproduce the historical instant line changes up to this decision too.
    match.deploy = Prior.prototype.deploy;
    match.pass = Prior.prototype.pass;
    // Preserve the original dead-puck motion through the historical setup.
    const { LiveMatch: Whistles } =
      await import("../../src/renderer/sim/engine/frozen/live-0.21.0/live.mts");
    for (const method of ["wait", "skate", "join"]) match[method] = Whistles.prototype[method];
    match.run(tick - 1, () => {});
    for (const method of ["wait", "skate", "join"]) delete match[method];
    assert.equal(match.holder.id, id);
    const d = match.dir(match.holder.i);
    delete match.deploy;
    delete match.pass;
    match.run(tick, () => {});
    assert.equal(match.flight?.kind ?? "carry", expected, id);
    if (expected === "carry") {
      assert.equal(match.holder.id, id);
      assert.ok(match.aim[0] > match.holder.x * d);
    } else if (expected === "shot") {
      assert.equal(match.flight.breakaway, true);
    } else {
      assert.ok((match.flight.from.x - match.flight.at.x) * d > 6);
    }
  }
});
test("an arriving support skater or closing defender keeps the pass available", async () => {
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const match = new LiveMatch(await setup(), false);
  const [t, foe] = match.teams;
  const [p, support] = t.ice;
  for (const q of [...t.ice, ...foe.ice]) Object.assign(q, { x: 45, vx: 16 });
  Object.assign(p, { x: 70, vx: 18 });
  assert.ok(match.alone(p, 1, t, foe));
  Object.assign(support, { x: 63, vx: 26 });
  assert.equal(match.alone(p, 1, t, foe), false);
  support.x = 45;
  Object.assign(foe.ice[0], { x: 63, vx: 26 });
  assert.equal(match.alone(p, 1, t, foe), false);
});
