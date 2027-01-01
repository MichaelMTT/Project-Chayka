const test = require("node:test");
const assert = require("node:assert/strict");
const {
  neutralReference,
  checkReference,
  compareRoles,
} = require("../../scripts/fictionalReference.mjs");
const day = "2027-01-01";
const rows = Object.entries({
  shooting: 94,
  skating: 75,
  puck: 80,
  physical: 67,
  defence: 64,
  passing: 58,
  faceoffs: 70,
}).map(([skill, low]) => ({ skill, low, high: low + 2, visible: true, date: day }));
test("A fictional reference belongs to a group and never creates an observation", () => {
  const req = {
    population: "synthetic-opening-club",
    position: "C",
    get ratings() {
      throw Error("private");
    },
  };
  const r = neutralReference(req);
  assert.ok(Object.isFrozen(r.bands.faceoffs));
  assert.deepEqual(
    r,
    neutralReference({
      population: req.population,
      position: "C",
      country: "CA",
      id: "irrelevant",
    }),
  );
  assert.equal(neutralReference({ population: "import", position: "C" }), null);
  assert.equal(neutralReference({ population: req.population, position: "F" }), null);
  assert.equal(compareRoles("C", [], day).distinctRole, null);
  assert.deepEqual(
    Object.keys(neutralReference({ population: req.population, position: "G" }).bands),
    ["goaltending"],
  );
  assert.ok(!("leadership" in r.bands));
  const result = checkReference();
  assert.equal(Object.keys(result).length, 32);
  for (const { n, inside, width } of Object.values(result)) {
    assert.ok(n >= 100 && inside > 0 && inside <= n && width > 0);
  }
});
test("Explicit position mismatch and overlapping role fits never prove a preference", () => {
  assert.equal(compareRoles("C", rows, day).distinctRole, "Sniper");
  assert.equal(
    compareRoles(
      "C",
      rows.map((r) => ({ ...r, low: 70, high: 88 })),
      day,
    ).distinctRole,
    null,
  );
  const mixed = rows.map((r) => (r.skill === "faceoffs" ? { ...r, position: "RD" } : r));
  assert.equal(compareRoles("C", mixed, day).roles.find((r) => r.name === "Two-way").fit, null);
  assert.equal(compareRoles("G", [{ ...rows[0], skill: "goaltending" }], day).distinctRole, null);
});
test("Offline projection does not modify a generated career and repeats after validated reload", () => {
  const { createLeague, defaultConfig } = require("../../src/renderer/sim/franchise/create.mts");
  const { checkLeague } = require("../../src/renderer/sim/franchise/storage.mts");
  const league = createLeague({
    ...defaultConfig(),
    seed: 3203,
    clubs: 8,
    games: 84,
    playoffClubs: 4,
  });
  const id = Object.values(league.players).find(
    (p) => p.status === "club" && p.position === "C",
  ).id;
  const before = JSON.stringify(league);
  const project = (l) =>
    compareRoles(
      l.players[id].position,
      rows.map((r) => ({ ...r, date: l.date })),
      l.date,
    );
  const a = project(league);
  assert.equal(JSON.stringify(league) === before, true);
  assert.deepEqual(project(checkLeague(JSON.parse(before))), a);
});
