const test = require("node:test");
const assert = require("node:assert/strict");
const load = (name) => require("../../src/renderer/sim/franchise/" + name + ".mts");
const { makePlayer } = load("create");
const { appearance } = load("appearances");
const { canRegister, pathFor, readyForCover, roleMinutes } = load("domesticPath");
const { swedenU20 } = load("swedenU20");

const season = 2026;
const modo = pathFor(swedenU20, "MoDo Hockey U20", season);
const timra = pathFor(swedenU20, "Timrå IK U20", season);
const matchDays = ["09-04", "09-09", "09-14", "09-19", "09-25", "10-02", "10-11", "11-01"];
function junior(position = "C", birth = "2009-10-20") {
  return {
    ...makePlayer({ serial: 0, rng: 374 }, position, 55, 17, "2026-09-03"),
    id: "cohort-2028-domestic",
    nation: "SWE",
    status: "pool",
    birth,
  };
}
function sample(p, points, { path = modo, games = 8, year = season } = {}) {
  for (const [i, date] of matchDays.slice(0, games).entries())
    appearance(p, year, year + "-" + date, path.junior.league, path.junior.team, [
      0,
      Number(i < points),
    ]);
  return p;
}

test("Only the two evidenced same-association pathways repeat from the 2026–27 simulation", () => {
  assert.deepEqual(modo, {
    association: "MoDo Hockey",
    junior: { league: swedenU20, team: "MoDo Hockey U20" },
    senior: { league: "HockeyAllsvenskan", team: "MoDo" },
  });
  assert.deepEqual(timra, {
    association: "Timrå IK",
    junior: { league: swedenU20, team: "Timrå IK U20" },
    senior: { league: "SHL", team: "Timrå IK" },
  });
  assert.deepEqual(pathFor(swedenU20, modo.junior.team, 2035), modo);
  for (const [league, team, year] of [
    [swedenU20, modo.junior.team, 2025],
    [swedenU20, modo.junior.team, 2026.5],
    [swedenU20, "Brynäs IF U20", 2026],
    [swedenU20, "MoDo U20", 2026],
    ["SHL", timra.junior.team, 2026],
  ])
    assert.equal(pathFor(league, team, year), undefined);
});

test("Registration accepts ordinary fictional Swedish cohorts and unsigned rights without pro history", () => {
  for (const birth of ["2007-01-01", "2008-12-31", "2009-12-31"]) {
    assert.ok(canRegister(junior("C", birth), season));
  }
  const p = junior("LW");
  p.status = "rights";
  p.clubId = "new-owner";
  p.drafted = { year: 2026, clubId: "previous-owner", round: 2, overall: 34 };
  assert.ok(canRegister(p, season));
  for (const patch of [
    { status: "rights", clubId: null },
    { drafted: null },
    { firstDeal: { age: 18, season: 2026 } },
    { career: [{}] },
    { minors: [{}] },
    { totals: { affiliate: { gp: 1 } } },
    { contract: { salary: 1000000, years: 1, entry: true } },
  ])
    assert.equal(canRegister({ ...p, ...patch }, season), false);
  for (const patch of [
    { birth: "2006-12-31" },
    { birth: "2010-01-01" },
    { birth: "2009-02-29" },
    { birth: "2009-13-01" },
    { nation: "FIN" },
    { position: "G" },
    { real: true },
    { estimatedBirth: true },
    { id: "p123" },
    { id: "cohort-other" },
    { worldOrigin: { league: swedenU20 } },
    { abroad: {} },
    { ahlDeal: {} },
    { status: "club" },
    { status: "free" },
  ])
    assert.equal(canRegister({ ...junior(), ...patch }, season), false);
});

test("Cover requires 8 measured same-club junior games by November 1 and a role-specific rate", () => {
  assert.ok(readyForCover(sample(junior("C"), 5), modo, season));
  assert.ok(readyForCover(sample(junior("RD"), 4, { path: timra }), timra, season));
  assert.equal(readyForCover(sample(junior("C"), 4), modo, season), false);
  assert.equal(readyForCover(sample(junior("RD"), 3), modo, season), false);
  assert.equal(readyForCover(sample(junior("C"), 7, { games: 7 }), modo, season), false);
  assert.equal(readyForCover(sample(junior("C"), 8, { year: 2025 }), modo, season), false);
  assert.equal(readyForCover(sample(junior("C"), 8), timra, season), false);
  const unsupported = { ...modo, senior: { ...modo.senior, team: "Other association" } };
  assert.equal(readyForCover(sample(junior("C"), 8), unsupported, season), false);

  const unmeasured = sample(junior(), 8);
  unmeasured.appearances[0].splice(4, 1);
  assert.equal(readyForCover(unmeasured, modo, season), false);

  const crossesCutoff = sample(junior(), 5);
  appearance(crossesCutoff, season, "2026-11-02", swedenU20, modo.junior.team, [1, 0]);
  assert.equal(readyForCover(crossesCutoff, modo, season), false);

  const younger = sample(junior("C", "2009-11-02"), 8);
  assert.equal(canRegister(younger, season), true);
  assert.equal(readyForCover(younger, modo, season), false);
  assert.equal(readyForCover(sample(junior("C", "2009-11-01"), 5), modo, season), true);
});

test("Cover and the modeled role budgets never inspect hidden ability", () => {
  const p = sample(junior(), 7);
  const forbidden = () => {
    throw Error("Read hidden ability");
  };
  Object.defineProperties(p, { ratings: { get: forbidden }, potential: { get: forbidden } });
  assert.ok(readyForCover(p, modo, season));
  assert.equal(roleMinutes(p, false), 15);
  assert.equal(roleMinutes(p, true), 9);
  assert.equal(roleMinutes(junior("LD"), false), 18);
  assert.equal(roleMinutes(junior("RD"), true), 11);
  assert.equal(roleMinutes(junior("G"), true), 0);
});
