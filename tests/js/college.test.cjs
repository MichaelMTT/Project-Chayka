const test = require("node:test"),
  assert = require("node:assert/strict");
const { collegeRows, withBirthDates } = require("../../src/renderer/sim/franchise/college.mts");
const row = {
  id: 123,
  key: "magisterial:player:123",
  team_id: 44,
  team: "Example College",
  name: "Test Skater",
  position: "F",
  division: "D1",
  sport: "ice-hockey",
  gender: "men",
  listing_status: "listed",
  season: "2027",
  season_label: "2026-27",
  provider: "Magisterial",
  class_year: "Sr.",
};
test("college scouting retains broad roles and unknown facts without granting rights", () => {
  const [p] = collegeRows([
    { ...row, birthDate: "2000-01-01", age: 26, nhlRights: { club: "BOS" } },
  ]);
  assert.equal(p.position, "F");
  assert.equal(p.birth, undefined);
  assert.equal(p.rights, null);
  assert.equal(p.gp, null);
  assert.equal(p.key, row.key);
  assert.equal(collegeRows([{ ...row, position: null }])[0].position, "Unknown");
});
test("duplicate names remain distinct and inconsistent identities fail closed", () => {
  const second = { ...row, id: 124, key: "magisterial:player:124" };
  assert.equal(collegeRows([row, second]).length, 2);
  for (const other of [
    row,
    { ...second, key: row.key },
    { ...second, team: "Different" },
    { ...second, season: "2026" },
    { ...second, division: "D3" },
  ])
    assert.throws(() => collegeRows([row, other]));
});
test("a dated rights source can inform a report but cannot grant an age or offer", () => {
  const right = {
    club: "SEA",
    sources: ["https://www.nhl.com/example"],
    evidenceDate: "2026-12-30",
  };
  const [p] = collegeRows([
    { ...row, rightsStatus: "documented", nhlRights: right, stats: { gp: 2, g: 0, a: 1 } },
  ]);
  assert.deepEqual(p.rights, { club: "SEA", date: right.evidenceDate });
  assert.equal(p.birth, undefined);
  assert.equal(p.goals, 0);
  assert.equal(p.assists, 1);
  assert.ok(!("contract" in p));
});

test("optional local dates preserve precise positions, rights and original rows", () => {
  const rows = collegeRows([{ ...row, position: "C" }]);
  const d = {
    key: row.key,
    teamId: 44,
    season: row.season_label,
    positionPublished: "F",
    source: "https://www.collegehockeynews.com/reports/roster/Example/1",
    birthDate: "2005-03-01",
  };
  assert.deepEqual(withBirthDates(rows, [d]), [{ ...rows[0], birth: d.birthDate }]);
  assert.equal(rows[0].birth, undefined);
  for (const input of [
    [d, d],
    [{ ...d, birthDate: "2003-02-29" }],
    [{ ...d, positionPublished: "G" }],
    [{ ...d, source: "" }],
  ])
    assert.equal(withBirthDates(rows, input)[0].birth, undefined);
  for (const change of [{ key: "wrong" }, { teamId: 55 }, { season: "2025-26" }])
    assert.throws(() => withBirthDates(rows, [{ ...d, ...change }]));
});
