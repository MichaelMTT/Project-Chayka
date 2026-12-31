const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "lines", "storage"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
const make = (x, seed) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });

test("#204 injury cover reserves a capable centre without moving healthy manual choices", async () => {
  const x = await load();
  for (const row of [0, 2]) {
    const l = make(x, 1),
      club = x.clubOf(l, l.user);
    // Recreate the manual bench with p12 scratched. Best lines now keeps this
    // listed right wing in position instead of playing another LW on the right.
    const saved = JSON.parse(JSON.stringify(x.bestLines(l, club)).replaceAll('"p12"', '"p22"'));
    assert.ok(!saved.forwards.flat().includes("p12"));
    const spare = l.players.p4,
      wing = l.players.p12;
    assert.equal(spare.position, "C");
    assert.ok(spare.ratings.faceoffs > wing.ratings.faceoffs);
    if (row === 2) {
      spare.position = "RW";
      spare.alternate = "C";
    }
    // A manual right-wing swap stays in force during cover and on recovery.
    const a = saved.forwards[0],
      b = saved.forwards[3];
    [a[2], b[2]] = [b[2], a[2]];
    const n = x.setLines(l, saved);
    const out = [a[0], saved.forwards[row][1]];
    for (const id of out)
      n.players[id].injury = { description: "Knee", until: x.addDays(n.date, 10) };
    const r = x.checkLeague(JSON.parse(JSON.stringify(n))),
      c = x.clubOf(r, r.user);
    const before = r.rng;
    const { lines, players } = x.sheetFor(r, c);
    assert.equal(lines.forwards[row][1], spare.id);
    assert.equal(lines.forwards[0][0], wing.id);
    assert.equal(new Set(players.map((p) => p.id)).size, 20);
    assert.deepEqual(x.lineProblems(r, r.user, lines), []);
    assert.deepEqual(c.lines, saved);
    const expected = structuredClone(saved.forwards);
    expected[row][1] = spare.id;
    expected[0][0] = wing.id;
    assert.deepEqual(lines.forwards, expected);
    assert.deepEqual(lines.defence, saved.defence);
    for (const id of out) r.players[id].injury = null;
    assert.deepEqual(x.repairLines(r, c).lines, saved);
    assert.equal(r.rng, before);
  }
});
