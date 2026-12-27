const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(["core", "create", "lines"].map((n) => import(f + n + ".mts")))),
  );

test("a better player who sits out is named, until the lines are set again", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });
  const club = x.clubOf(l, l.user);
  assert.deepEqual(x.sittingOut(l, club), [], "the assistant sets the lines");
  club.lines = x.bestLines(l, club);
  assert.deepEqual(x.sittingOut(l, club), [], "the best lines were saved just now");

  // Someone who sits out becomes the best left wing after the lines were saved.
  const dressed = new Set([...club.lines.forwards.flat(), ...club.lines.defence.flat()]);
  const spare = x
    .roster(l, l.user)
    .find((p) => !dressed.has(p.id) && p.position !== "G" && x.available(l, p));
  assert.ok(spare, "nobody sits out");
  spare.position = "LW";
  for (const k of Object.keys(spare.ratings)) spare.ratings[k] = 92;
  const saved = JSON.stringify(club.lines);
  const [one, ...more] = x.sittingOut(l, club);
  assert.equal(more.length, 0);
  assert.equal(one.player.id, spare.id);
  assert.ok(one.now >= one.is + 3);
  assert.match(one.place, /^at (LW|C|RW|LD|RD) on (line|pair) \d$/);
  assert.ok(dressed.has(one.over.id));
  assert.equal(JSON.stringify(club.lines), saved, "the saved lines stay");

  // Someone who was promised a spot is never the one to make room.
  const { over } = one;
  over.promise = { kind: "powerPlay", clubId: l.user, season: l.season, log: [] };
  assert.notEqual(x.sittingOut(l, club)[0]?.over.id, over.id);
  delete over.promise;

  // Hurt players are not named.
  spare.injury = { description: "Knee", until: x.addDays(l.date, 20) };
  assert.deepEqual(x.sittingOut(l, club), []);
  spare.injury = null;

  club.lines = x.bestLines(l, club);
  assert.deepEqual(x.sittingOut(l, club), []);
});
