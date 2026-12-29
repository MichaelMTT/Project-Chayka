const test = require("node:test");
const assert = require("node:assert/strict");
test("roster JSON round-trips current protections without activating future terms", async () => {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { rosterFileFrom, readRosterFile, leagueFromFile } =
    await import("../../src/renderer/sim/franchise/importer.mts");
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });
  const players = Object.values(l.players)
    .filter((p) => p.status === "club")
    .slice(0, 6);
  const clauses = [
    { kind: "NMC" },
    { kind: "NTC", from: l.season },
    { kind: "M-NTC", clubs: l.clubs.slice(1, 3).map((c) => c.id), noMove: true },
    { kind: "M-NTC", size: 4 },
    { kind: "NMC", from: l.season + 1 },
    undefined,
  ];
  players.forEach((p, i) => {
    p.name = "Test Player " + i;
    p.contract.clause = clauses[i];
  });
  players[5].contract.next = { salary: 2000000, years: 2, clause: { kind: "NTC" } };
  players[5].contract.retained = [{ clubId: l.clubs[1].id, amount: 100000, years: 1 }];
  const file = JSON.parse(JSON.stringify(rosterFileFrom(l)));
  assert.equal(file.version, 2);
  const expected = [
    { kind: "NMC" },
    { kind: "NTC" },
    { kind: "M-NTC", size: 2, noMove: true },
    { kind: "M-NTC", size: 4 },
    undefined,
    undefined,
  ];
  const rows = players.map((p) => file.players.find((row) => row.name === p.name));
  assert.deepEqual(
    rows.map((p) => p.clause),
    expected,
  );
  assert.equal(rows[5].next, undefined);
  assert.equal(rows[5].retained, undefined);
  const read = () => readRosterFile(JSON.stringify(file), "roster.json");
  const checked = read();
  assert.deepEqual(checked.errors, []);
  assert.match(checked.notes.join(" "), /without a list of clubs/);
  const league = leagueFromFile(l.config, checked, file.clubs[0].short);
  assert.deepEqual(
    players.map(
      (p) => Object.values(league.players).find((q) => q.name === p.name).contract.clause,
    ),
    expected,
  );
  rows[1].years = 10;
  assert.match(read().notes.join(" "), /Test Player 1.*eight years/);
  rows[0].clause = { kind: "Other" };
  assert.match(read().notes.join(" "), /Test Player 0.*unsupported clause/i);
});
