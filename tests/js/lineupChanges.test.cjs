const test = require("node:test");
const assert = require("node:assert/strict");

async function start() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "franchise/create",
        "franchise/core",
        "franchise/lines",
        "franchise/storage",
        "franchise/unitLines",
        "ui/lineupChanges",
      ].map((file) => import("../../src/renderer/sim/" + file + ".mts")),
    )),
  );
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 1 });
  const lines = x.bestLines(l, x.clubOf(l, l.user));
  return { x, l, lines };
}
const spot = (group, unit, at) => ({ group, unit, at });
test("PP1 and PP2 and all two-unit situations exchange the selected spots and survive reload", async () => {
  const { x, l, lines } = await start();
  for (const key of ["powerPlay", "penaltyKill", ...x.shortKeys]) {
    const a = spot(key, 0, 1),
      b = spot(key, 1, 2),
      from = lines[key][0][1],
      to = lines[key][1][2];
    const moved = x.replaceSpot(lines, b, from, a);
    assert.equal(moved[key][0][1], to);
    assert.equal(moved[key][1][2], from);
    assert.equal(lines[key][0][1], from);
    assert.deepEqual(x.replaceSpot(moved, a, from, b), lines);
    assert.deepEqual(x.lineProblems(l, l.user, moved), []);
    const saved = x.checkLeague(JSON.parse(JSON.stringify(x.setLines(l, moved))));
    assert.deepEqual(x.sheetFor(saved, x.clubOf(saved, saved.user)).lines, moved);
  }
});
test("explicit assignments allow double-shifting but a duplicate within either unit blocks the exchange", async () => {
  const { x, l, lines } = await start();
  const a = spot("powerPlay", 0, 0),
    b = spot("powerPlay", 1, 1);
  const same = lines.powerPlay[0][0];
  const both = x.replaceSpot(lines, spot("powerPlay", 1, 0), same);
  assert.equal(both.powerPlay[0][0], same);
  assert.equal(both.powerPlay[1][0], same);
  assert.deepEqual(x.lineProblems(l, l.user, both), []);
  assert.equal(x.replaceSpot(both, b, same, a), null);
  assert.equal(x.replaceSpot(both, a, both.powerPlay[1][1], b), null);
  const within = x.replaceSpot(both, b, same, spot("powerPlay", 1, 0));
  assert.equal(within.powerPlay[1][0], both.powerPlay[1][1]);
  assert.equal(within.powerPlay[1][1], same);
});
test("a healthy scratch dresses everywhere the outgoing skater was assigned", async () => {
  const { x, l, lines } = await start();
  const scratch = x
    .roster(l, l.user)
    .find((p) => p.position === "C" && !lines.forwards.flat().includes(p.id));
  const out = lines.forwards[0][1];
  const moved = x.replaceSpot(lines, spot("forwards", 0, 1), scratch.id);
  assert.deepEqual(x.lineProblems(l, l.user, moved), []);
  assert.deepEqual(
    x.deployments(moved),
    x.deployments(lines).map((row) => row.map((id) => (id === out ? scratch.id : id))),
  );
  assert.equal(x.replaceSpot(lines, spot("threeOnThree", 1, 1), scratch.id), null);
});
test("slot grades show actual skill penalties immediately on swaps and honor alternate positions", async () => {
  const { x, l, lines } = await start();
  const wing = spot("forwards", 0, 0),
    centre = spot("forwards", 0, 1),
    defence = spot("defence", 0, 1);
  const player = l.players[lines.forwards[0][0]];
  const moved = x.replaceSpot(lines, defence, player.id, wing);
  const check = (s, expected, roster = moved) => {
    const p = l.players[x.unitOf(roster, s)[s.at]];
    const grade = x.slotRating(p, s);
    assert.equal(grade.penalty, expected);
    const role =
      s.group === "defence"
        ? ["LD", "RD"][s.at]
        : s.group === "forwards"
          ? ["LW", "C", "RW"][s.at]
          : p.position;
    const adjusted = { ...p.ratings };
    for (const key of grade.affected) adjusted[key] *= 1 - expected / 100;
    assert.equal(grade.rating, x.overallAs(adjusted, role));
    assert.equal(grade.rating, x.fit(p, role));
    assert.equal(grade.affected.includes("physical"), false);
  };
  check(wing, 0, lines);
  check(wing, 8);
  check(defence, 8);
  const restored = x.replaceSpot(moved, wing, player.id, defence);
  check(wing, 0, restored);
  const onDraw = x.replaceSpot(restored, centre, player.id, wing);
  check(centre, 2, onDraw);
  player.alternate = "C";
  check(centre, 0, onDraw);
  check(spot("powerPlay", 0, 0), 0);
});
