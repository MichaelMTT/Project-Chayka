const assert = require("node:assert/strict");
const test = require("node:test");

test("M24 numbers tied players in input order with one rating read per player", async () => {
  const { fixNumbers } = await import("../../src/renderer/sim/franchise/create.mts");
  let reads = 0;
  const players = [68, 90, 72, 90, 80].map((goaltending, id) => ({
    id,
    number: 35,
    position: "G",
    get ratings() {
      reads++;
      return { goaltending };
    },
  }));
  // Recorded on c353416. The first 90 keeps 35 and the second gets the first draw.
  const actual = { rng: 24 };
  fixNumbers(actual, players, [1, 30]);
  assert.deepEqual(
    players.map((p) => [p.id, p.number]),
    [
      [0, 52],
      [1, 35],
      [2, 10],
      [3, 34],
      [4, 95],
    ],
  );
  assert.equal(actual.rng, 567894497);
  assert.equal(reads, players.length);
});

test("M24 grouped rosters preserve active player order and strength on every visit", async () => {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { activeRosters, roster } = await import("../../src/renderer/sim/franchise/core.mts");
  const { strength, rosterStrength } = await import("../../src/renderer/sim/franchise/lift.mts");
  const l = createLeague({ ...defaultConfig(), seed: 24, clubs: 8, playoffClubs: 4, games: 28 });
  function check() {
    const grouped = activeRosters(l);
    for (const { id } of l.clubs) {
      const own = grouped.get(id);
      assert.deepEqual(
        own.map((p) => p.id),
        roster(l, id).map((p) => p.id),
      );
      assert.equal(rosterStrength(own), strength(l, id));
    }
  }
  check();
  const id = l.clubs[0].id;
  roster(l, id)[0].status = "minors";
  roster(l, id, "minors").at(-1).status = "club";
  check();
});
