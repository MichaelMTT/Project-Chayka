const assert = require("node:assert/strict");
const test = require("node:test");
const fixture = require("./replayLineup.cjs");

async function shortHanded(ot, calls) {
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const { completeUnits } = await import("../../src/renderer/sim/franchise/unitLines.mts");
  const setup = fixture(7002);
  for (const side of setup.teams) side.lines = completeUnits(side.lines);
  if (ot) setup.rules.overtime = { skaters: ot, shootout: true };
  const game = new LiveMatch(setup, true);
  const [home] = game.teams;
  const reserves = home.roster.filter((p) => !p.on && !p.goalie);
  for (const [i, minutes] of calls.entries()) {
    game.penalise(
      reserves[i],
      undefined,
      minutes === 4 ? "High-sticking" : "Tripping",
      minutes,
      false,
    );
  }
  // Penalties carried over with a tenth left in the first assessment.
  home.box.list[0].left = 0.1;
  if (ot) {
    game.period = 3;
    game.openPeriod();
  } else game.stop({ x: 0, y: 0 }, 5);
  return { game, home, reserves };
}

for (const ot of [0, 3, 4]) {
  const format = ot ? ot + "-a-side OT" : "regulation";
  test(
    format + " retains the kill and the queued even unit through the first half of a double minor",
    async () => {
      const {
        game,
        home,
        reserves: [p],
      } = await shortHanded(ot, [4]);
      const strength = ot ? "3v4" : "4v5";
      const unit = ot ? "fourOnFour" : "forwards";
      game.queueUnit(0, { unit, index: 0 });
      game.run(90, () => {});
      assert.equal(game.phase, "play");
      assert.equal(home.box.list.length, 1);
      assert.equal(home.box.short, 1);
      assert.equal(game.state().strength, strength);
      assert.equal(game.state().units[0].special, "pk");
      assert.equal(p.on, false);
      assert.equal(home.queued.unit, unit);
      assert.ok(!game.events.some((e) => e.deployed));
      assert.ok(game.states.every((s) => s.strength === strength));
      // Finish the remaining minor while play continues.
      home.box.list[0].left = 0.1;
      game.run(91, () => {});
      assert.equal(game.state().strength, ot ? "4v4" : "5v5");
      assert.ok(p.on && p.y === 41);
      assert.equal(home.ice.filter((q) => q === p).length, 1);
    },
  );
  test(format + " keeps two men short when the waiting third penalty starts", async () => {
    const { game, home } = await shortHanded(ot, [2, 2, 2]);
    const before = home.ice.map((p) => p.id);
    game.drop();
    game.tick = 1;
    game.play();
    assert.equal(home.box.short, 2);
    assert.equal(game.state().strength, "3v5");
    assert.deepEqual(
      home.ice.map((p) => p.id),
      before,
    );
  });
  test(
    format +
      " returns the correct skater when a minor ends as another player's second minor starts",
    async () => {
      const {
        game,
        home,
        reserves: [first, second],
      } = await shortHanded(ot, [4, 2]);
      home.box.list[2].left = 0.1;
      game.drop();
      game.tick = 1;
      game.play();
      assert.equal(home.box.short, 1);
      assert.equal(game.state().strength, "4v5");
      assert.ok(!first.on && home.box.has(first.id));
      assert.ok(second.on && second.y === 41);
    },
  );
}
