const test = require("node:test"),
  assert = require("node:assert/strict");
const { D1, D3 } = require("../../src/renderer/sim/franchise/collegeData.mts");
const { directory, options } = require("../../src/renderer/sim/franchise/rosterDirectory.mts");
const { activeWatch, validWatch } = require("../../src/renderer/sim/franchise/worldWatch.mts");
const l = { season: 2026, user: "a", players: {}, database: {} };
test("Built-in school and player directory available without an art folder", () => {
  const rows = [...D1, ...D3];
  assert.equal(new Set(rows.map((x) => x.key)).size, 4583);
  assert.deepEqual(
    directory([], l).map((e) => [
      e.name,
      e.teams.length,
      e.teams.reduce((s, t) => s + t.players, 0),
    ]),
    [
      ["NCAA", 62, 1716],
      ["NCAA D3", 99, 2867],
    ],
  );
  assert.equal(rows.filter((x) => x.birth || x.unsignedId || x.rights).length, 6);
  assert.equal(rows.filter((x) => x.rights).length, 4);
  assert.equal(D1.find((x) => x.name === "Caleb Malhotra").rights.club, "VAN");
  assert.ok(D3.every((x) => !x.rights && !x.birth));
  for (const row of rows) assert.ok(!/https?:|avatar|headshot|api_key/i.test(JSON.stringify(row)));
});
test("Both divisions support scouting without an inferred birthday or draft status", () => {
  for (const [league, rows] of [
    ["local-d1", D1],
    ["local-d3", D3],
  ]) {
    const row = rows.find((x) => !x.birth);
    const w = {
      id: row.key,
      position: row.position,
      name: row.name,
      birth: "",
      league,
      team: String(row.school),
      club: l.user,
      season: l.season,
      career: false,
    };
    assert.ok(validWatch([w]));
    assert.ok(activeWatch(l, w));
  }
});
test("Regular competition depth is stable, distinct and never replaces a listed player", () => {
  const real = { id: "person/a", name: "Existing skater", birth: "2003-03-01", position: "C" };
  const e = {
    name: "Mestis",
    country: "FIN",
    id: "test",
    teams: [{ id: "a" }, { id: "b" }],
    field: {
      name: "Mestis",
      clubs: [
        { id: "a", name: "Hermes", players: [real] },
        { id: "b", name: "IPK", players: [] },
      ],
    },
  };
  const input = [e, { name: "IIHF World Championship", tournament: true }, { name: "NCAA" }];
  const first = directory(input, l);
  assert.equal(first.length, 3);
  assert.deepEqual(first[0], directory(input, l)[0]);
  const all = first[0].field.clubs.flatMap((c) => c.players);
  assert.equal(all.length, 40);
  assert.equal(new Set(all.map((x) => x.id)).size, 40);
  assert.equal(all[0], real);
  assert.ok(all.slice(1).every((x) => x.name.endsWith("(fictional)")));
  assert.equal(e.field.clubs[1].players.length, 0);
});

test("Missing registered club sets are playable as fictional depth, with preset exclusions respected", () => {
  const { missing } = require("../../src/renderer/sim/franchise/hockeyWorld.mts");
  const opts = options([], true);
  for (const [name, size] of [
    ["Mestis", 9],
    ["USHL", 16],
  ]) {
    const item = missing(name);
    assert.equal(opts.find((e) => e.name === name).teams.length, size);
    assert.ok(!directory([item], l).some((e) => e.name === name));
    const entry = directory([item], { ...l, database: undefined })[0];
    assert.equal(entry.field.clubs.flatMap((c) => c.players).length, size * 20);
    assert.ok(entry.teams.every((t) => t.players === 20));
  }
});
