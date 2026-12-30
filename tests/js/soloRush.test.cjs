const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
// Historical players predate slot tracking. Supply only fresh accounting counters,
// preserving the original players, puck, tactics and random stream for the decision.
function resumeCurrent(LiveMatch, previous) {
  const current = new LiveMatch(previous.setup, false);
  const counters = new Map(
    current.teams.flatMap((team) => team.roster.map((p) => [p.id, p.slotTicks])),
  );
  for (const team of previous.teams) for (const p of team.roster) p.slotTicks = counters.get(p.id);
  return Object.assign(current, previous);
}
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

  for (const [seed, entry, tick, id, expected] of [
    [7001, "Carry in", 3543, "p710", "pass"], // moving wide
    [7001, "Carry in", 27938, "p876", "carry"],
    [7002, "Carry in", 15836, "p701", "shot"],
    [7002, "Dump and chase", 14128, "p702", "shot"],
    [7003, "Dump and chase", 30255, "p892", "pass"], // pursuer catches up
  ]) {
    // Replay the original numerical path up to the choice, then exercise the
    // current decision with the identical skaters, puck and random stream.
    const previous = new Prior({ ...structuredClone(input), seed }, false);
    previous.setTactics(0, { ...input.teams[0].tactics, entry });
    previous.run(tick - 1, () => {});
    const match = resumeCurrent(LiveMatch, previous);
    assert.equal(match.holder.id, id);
    const d = match.dir(match.holder.i);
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

test("#218 solo drives reassess in front of the goalie in both directions", async () => {
  const { LiveMatch: Prior } = await import(sim + "engine/frozen/live-0.23.0/live.mts");
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const input = await setup();
  for (const [seed, entry, tick, id, solo] of [
    [7001, "Carry in", 34785, "p709", true],
    [7003, "Dump and chase", 24749, "p701", false],
  ]) {
    // Replay independently so the current decision cannot mutate the control.
    for (const current of [false, true]) {
      const previous = new Prior({ ...structuredClone(input), seed }, false);
      previous.setTactics(0, { ...input.teams[0].tactics, entry });
      previous.run(tick - 1, () => {});
      const game = current ? resumeCurrent(LiveMatch, previous) : previous;
      game.run(tick, () => {});
      const p = game.holder;
      assert.equal(p.id, id);
      const d = game.dir(p.i);
      const foe = game.teams[1 - p.i];
      assert.ok(game.decide > tick && game.decide <= tick + 15);
      game.run(game.decide, () => {});
      assert.equal(game.teams[0].tactics.entry, entry);
      if (!current) {
        assert.ok(p.x * d > 89);
        assert.equal(game.flight?.kind, "pass");
        continue;
      }
      assert.ok((foe.goalie.x - p.x) * d > 4);
      assert.equal(game.alone(p, d, game.teams[p.i], foe), solo);
      if (solo) {
        assert.equal(game.flight?.kind, "shot");
        assert.ok(game.flight.breakaway);
      } else {
        assert.equal(game.flight?.kind, "pass");
      }
    }
  }
});
