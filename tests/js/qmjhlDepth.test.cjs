const test = require("node:test");
const assert = require("node:assert/strict");
const load = (file) => require("../../src/renderer/sim/franchise/" + file + ".mts");
const { directory } = load("rosterDirectory");
const { clubNames } = load("realLeagues");
const { backgroundSeason, roundDates } = load("backgroundRounds");

const formation = [
  "G",
  "G",
  "LD",
  "RD",
  "LD",
  "RD",
  "LD",
  "RD",
  ...Array.from({ length: 4 }, () => ["C", "LW", "RW"]).flat(),
];
const scenarios = [
  { overage: [0, 1, 2, 3, 8], missing: [10], spare: [], depth: ["RW", "RD", "C"] },
  { overage: [1, 2, 3, 8], missing: [], spare: ["LW"], depth: ["C"] },
  { overage: [2, 3, 8], missing: [], spare: ["G"], depth: ["C"] },
  { overage: [2, 3, 8], missing: [], spare: ["LW"], depth: [] },
];
const depthOf = (club) => club.players.filter((p) => p.id.startsWith("depth/"));
const isOverage = (player, season) => Number(player.birth.slice(0, 4)) === season - 20;

function fixture(season) {
  const clubs = clubNames("QMJHL").map((name, i) => {
    const variant = scenarios[i % scenarios.length];
    const row = (position, j, age) => ({
      id: "person/fixture-" + i + "-" + j,
      name: "Example " + i + "-" + j,
      birth: season - age + "-12-31",
      position,
    });
    const players = formation.flatMap((position, j) =>
      variant.missing.includes(j) ? [] : [row(position, j, variant.overage.includes(j) ? 20 : 18)],
    );
    for (const [j, position] of variant.spare.entries())
      players.push(row(position, "spare" + j, 20));
    if (i < 6) players.push(row("LW", "extra", 20));
    return { id: "team/" + i, name, players };
  });
  return {
    id: "qmjhl",
    name: "QMJHL",
    kind: "local",
    group: "Junior",
    country: "CAN",
    teams: clubs.map((club) => ({ id: club.id, name: club.name })),
    field: { id: "qmjhl", name: "QMJHL", clubs },
  };
}

for (const season of [2026, 2027]) {
  test(`QMJHL ${season} depth covers cap-bound positions and keeps each dressing full`, () => {
    const entry = fixture(season);
    const l = { season, config: { seed: 279 }, players: {} };
    const pristine = structuredClone(entry);
    const field = directory([entry], l)[0].field;
    assert.equal(field.clubs.length, 18);
    assert.equal(
      entry.field.clubs.flatMap((c) => c.players).filter((p) => isOverage(p, season)).length,
      88,
    );
    const uncapped = {
      ...entry,
      field: {
        ...entry.field,
        clubs: entry.field.clubs.map((c) => ({
          ...c,
          players: c.players.map((p) =>
            isOverage(p, season) ? { ...p, birth: season - 19 + "-12-31" } : p,
          ),
        })),
      },
    };
    const legacy = directory([uncapped], l)[0].field;
    for (const [i, c] of field.clubs.entries()) {
      const depth = depthOf(c);
      assert.deepEqual(
        depth.map((p) => p.position),
        scenarios[i % scenarios.length].depth,
      );
      const legacyDepth = depthOf(legacy.clubs[i]);
      assert.deepEqual(depth.slice(0, legacyDepth.length), legacyDepth);
      assert.ok(
        depth.every((p) => {
          const age = season - Number(p.birth.slice(0, 4));
          return age >= 16 && age <= 19 && p.name.endsWith("(fictional)");
        }),
      );
      assert.deepEqual(
        c.players.filter((p) => !p.id.startsWith("depth/")),
        entry.field.clubs[i].players,
      );
      assert.equal(new Set(c.players.map((p) => p.id)).size, c.players.length);
    }
    assert.deepEqual(entry, pristine);
    assert.deepEqual(directory([entry], l)[0].field, field);
    const dates = roundDates(season, 18, 34);
    let veteranStartedBehindJuniorGoalies = false;
    for (const date of dates) {
      const { stats } = backgroundSeason({ ...l, date }, field, true);
      for (const [i, c] of field.clubs.entries()) {
        const dressed = c.players.filter((p) => stats.get(p.id).gp);
        const goalies = dressed.filter((p) => p.position === "G");
        assert.equal(dressed.length, 19, c.name + " " + date);
        assert.equal(goalies.length, 1);
        assert.ok(dressed.filter((p) => isOverage(p, season)).length <= 3);
        if (i % scenarios.length === 2 && isOverage(goalies[0], season))
          veteranStartedBehindJuniorGoalies = true;
      }
    }
    assert.ok(veteranStartedBehindJuniorGoalies);
  });
}
