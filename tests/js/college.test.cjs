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

test("College offer rechecks club, date, identity, contract and roster before a single transition", () => {
  const load = (n) => require("../../src/renderer/sim/franchise/" + n + ".mts");
  const { createLeague, defaultConfig } = load("create"),
    { signCollege } = load("collegeEntry");
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 221, games: 28 });
  l.realCompetitions = true;
  l.config.nhlRules = true;
  l.season = 2026;
  l.date = "2026-12-30";
  Object.assign(
    l.clubs.find((c) => c.id === l.user),
    { city: "San Jose", nickname: "Sharks" },
  );
  const bio = {
    players:
      "game_id,first_name,last_name,birth_date,position,contract\n27583,Keaton,Verhoeff,2008-06-19,RD,",
  };
  const source = {
    ...row,
    id: 1496186,
    key: "magisterial:player:1496186",
    team_id: 25090,
    team: "University of North Dakota",
    name: "Keaton Verhoeff",
    position: "D",
    rightsStatus: "documented",
    nhlRights: {
      club: "SJS",
      draftPick2026: 9,
      evidenceDate: "2026-12-30",
      contractStatus: "unsigned",
      sources: ["https://www.nhl.com/news/2026-nhl-draft-1st-round-pick-signings-tracker"],
    },
  };
  const [r] = collegeRows([source], bio.players);
  const [, namesake] = collegeRows([source, { ...source, id: row.id, key: row.key }], bio.players);
  const [otherSchool] = collegeRows([{ ...source, team_id: row.team_id }], bio.players);
  for (const mismatch of [namesake, otherSchool]) {
    assert.deepEqual(mismatch.rights, r.rights); // Dated report remains available.
    assert.equal(mismatch.unsignedId, undefined);
    assert.equal(mismatch.birth, undefined);
    assert.throws(() => signCollege(l, mismatch, bio, 1025000));
  }
  const before = JSON.stringify(l);
  const sign = (league = l, p = r, t = bio) => signCollege(league, p, t, 1025000);
  assert.throws(() => sign({ ...l, date: "2027-03-01" }));
  assert.throws(() => sign({ ...l, user: "other" }));
  assert.throws(() => sign(l, { ...r, birth: undefined }));
  assert.throws(() => sign(l, r, { players: bio.players + "2028" }));
  assert.throws(() =>
    sign(
      l,
      collegeRows(
        [{ ...source, nhlRights: { ...source.nhlRights, contractStatus: null } }],
        bio.players,
      )[0],
    ),
  );
  const { league, id } = sign();
  const p = league.players[id];
  assert.equal(p.status, "minors");
  assert.equal(p.contract.entry, true);
  assert.equal(p.contract.minorSalary, 87500);
  assert.equal(p.contract.years, 3);
  assert.equal(p.clubId, l.user);
  assert.throws(() => sign(JSON.parse(JSON.stringify(league))));
  assert.equal(JSON.stringify(l), before);
});

test("D1 scouting requires evidence and three visits by the current club", () => {
  const load = (n) => require("../../src/renderer/sim/franchise/" + n + ".mts");
  const { collegeGrade } = load("collegeEntry"),
    { scoutsFor, updateWatch, visitWorld } = load("worldWatch"),
    { createLeague, defaultConfig } = load("create");
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 221, games: 28 });
  l.season = 2026;
  const r = { ...collegeRows([row])[0], birth: "2005-03-01", gp: 8 };
  for (const diff of [
    { gp: 4 },
    { birth: undefined },
    { position: "G", saves: 82, against: 7 },
    { position: "?" },
  ])
    assert.equal(collegeGrade(l, { ...r, ...diff }), undefined);
  const before = collegeGrade(l, r);
  assert.equal(before.range, undefined);
  const scout = scoutsFor(l)[0];
  const next = updateWatch(l, before.target, "assign", scout.id);
  for (let i = 1; i <= 3; i++) {
    next.date = "2026-10-0" + i;
    assert.ok(visitWorld(next, scout));
    if (i < 3) assert.equal(collegeGrade(next, r).range, undefined);
  }
  const view = collegeGrade(JSON.parse(JSON.stringify(next)), r);
  assert.ok(view.range);
  assert.equal(view.local, before.local);
  assert.equal(collegeGrade({ ...next, user: "other" }, r).range, undefined);
  assert.equal(collegeGrade(next, { ...r, school: 61 }).range, undefined);
});

test("Opening 2026 rights belong to career clubs and cannot be duplicated or restored by reloading (#300)", () => {
  const load = (n) => require("../../src/renderer/sim/franchise/" + n + ".mts");
  const { createLeague, defaultConfig } = load("create"),
    { seedCollege, signCollege } = load("collegeEntry"),
    { openingCollege } = load("college");
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 221, games: 28 });
  l.config.nhlRules = true;
  l.season = 2026;
  l.date = "2026-12-30";
  const club = l.clubs.find((c) => c.id === l.user);
  Object.assign(club, { city: "Vancouver", nickname: "Canucks" });
  assert.equal(seedCollege(l), l);
  l.realCompetitions = true;
  const next = seedCollege(l),
    row = openingCollege().find((x) => x.name === "Caleb Malhotra");
  const p = Object.values(next.players).find((x) => x.name === row.name);
  assert.equal(p.status, "rights");
  assert.equal(p.drafted.overall, 3);
  assert.equal(p.clubId, l.user);
  assert.equal(p.contract, null);
  assert.throws(() => load("market").offerContract(next, p.id, { salary: 1500000, years: 1 }));
  const buyer = l.clubs.find((c) => c.id !== l.user).id;
  p.clubId = buyer;
  assert.throws(() => signCollege(next, row, {}, 1025000));
  // Earlier opening rows used a display-only key and school. The career person ID is stable.
  const legacy = { ...row, key: "opening/" + row.unsignedId, school: 1 };
  const resumed = JSON.parse(JSON.stringify({ ...next, user: buyer }));
  assert.equal(signCollege(resumed, legacy, {}, 1025000).id, p.id);
  const signed = signCollege({ ...next, user: buyer }, row, {}, 1025000);
  assert.equal(signed.id, p.id);
  assert.equal(signed.league.players[p.id].status, "minors");
  assert.equal(signed.league.players[p.id].clubId, buyer);
  const loaded = seedCollege(JSON.parse(JSON.stringify(signed.league)));
  assert.equal(Object.values(loaded.players).filter((x) => x.name === row.name).length, 1);
  assert.throws(() => signCollege(loaded, row, {}, 1025000));
  load("market").release(p);
  assert.equal(seedCollege(next).players[p.id].status, "free");
  assert.throws(() => signCollege(next, row, {}, 1025000));
  assert.equal(seedCollege({ ...l, season: 2027 }).collegeOpening, undefined);
});
