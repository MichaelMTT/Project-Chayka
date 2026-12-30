const test = require("node:test");
const assert = require("node:assert/strict");

test("roster JSON excludes hidden ceilings while career saves and explicit imports keep them", async () => {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { rosterFileFrom, readRosterFile, leagueFromFile } =
    await import("../../src/renderer/sim/franchise/importer.mts");
  const { checkLeague } = await import("../../src/renderer/sim/franchise/storage.mts");
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 149 });
  const players = Object.values(l.players).filter((p) =>
    ["club", "minors", "free"].includes(p.status),
  );
  const target = players.find(
    (p) => p.status === "club" && p.clubId !== l.user && p.potential < 99,
  );
  target.name = "Scouting Export Test";
  const before = JSON.stringify(l);
  const file = JSON.parse(JSON.stringify(rosterFileFrom(l)));
  assert.equal(JSON.stringify(l), before, "export cannot change the career or RNG");
  assert.equal(file.players.length, players.length);
  for (const kind of ["club", "minors", "free"]) {
    assert.ok(
      players.some((p) => p.status === kind),
      kind,
    );
  }
  assert.ok(file.players.every((row) => !Object.hasOwn(row, "potential")));
  target.potential = 99;
  assert.equal(JSON.stringify(rosterFileFrom(l)), JSON.stringify(file));
  assert.equal(checkLeague(JSON.parse(JSON.stringify(l))).players[target.id].potential, 99);

  const start = () => {
    const checked = readRosterFile(JSON.stringify(file), "roster.json");
    assert.deepEqual(checked.errors, []);
    return leagueFromFile(l.config, checked, file.clubs[0].short);
  };
  const read = (league) => Object.values(league.players).find((p) => p.name === target.name);
  const generated = start();
  assert.deepEqual(read(generated).ratings, target.ratings);
  assert.ok(Number.isFinite(read(generated).potential));
  assert.equal(read(start()).potential, read(generated).potential);
  file.players.find((p) => p.name === target.name).potential = 99;
  const explicit = start();
  assert.equal(read(explicit).potential, 99);
  assert.equal(explicit.rng, generated.rng);
});
