const test = require("node:test"),
  assert = require("node:assert/strict");
const x = Object.assign(
  {},
  ...[
    "create",
    "core",
    "collegePath",
    "collegeSeason",
    "cohorts",
    "storage",
    "market",
    "backgroundEvidence",
    "backgroundRounds",
    "worldWatch",
    "appearances",
  ].map((n) => require("../../src/renderer/sim/franchise/" + n + ".mts")),
);
function setup() {
  const l = x.openCohorts({
    ...x.createLeague({
      ...x.defaultConfig(),
      seed: 27953,
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      floor: 0,
    }),
    realCompetitions: true,
  });
  l.phase = "Training camp";
  l.season = 2027;
  l.date = "2027-09-20";
  delete l.world;
  x.enrollJuniors(l);
  l.database = { "local-d1": "full" };
  l.phase = "Regular season";
  return l;
}
const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
test("only tracked recruits appear on dated D1 lines, with full competition for lineup places", () => {
  const l = setup(),
    before = Object.keys(l.players),
    rng = l.rng;
  const rows = x.collegeProspects(l);
  assert.ok(rows.length > 3);
  rows[0].player.position = "G";
  const { field } = x.campusField(l);
  assert.equal(field.clubs.length, 62);
  assert.ok(field.clubs.every((c) => c.players.length >= 23));
  const dates = x.collegeDates(l.season);
  assert.equal(new Set(dates).size, 32);
  const observe = x.backgroundRecorder();
  for (const date of dates) {
    l.date = date;
    observe(l);
    observe(l);
  }
  const result = x.backgroundSeason(l, field);
  assert.ok(result.table.every((team) => team.gp === 32));
  for (const { player: p, team } of rows) {
    const actual = x.campusLine(l, p),
      expected = result.stats.get(p.id);
    assert.ok(actual?.gp > 0 && actual.gp <= 32);
    assert.deepEqual(actual, expected);
    assert.equal(p.appearances.length, 1);
    assert.equal(p.appearances[0][2], team);
    assert.equal(x.campusSummary(l, p), x.campusSummary(l, reload(l).players[p.id]));
  }
  assert.ok(x.campusLine(l, rows[0].player).sa > 0);
  assert.deepEqual(Object.keys(l.players), before);
  assert.equal(l.rng, rng);
});
test("missing coverage, absences, old careers and professional moves cannot invent or revise earlier games", () => {
  let l = setup();
  const { player: p, team } = x.collegeProspects(l)[0];
  const dates = x.collegeDates(l.season);
  let observe = x.backgroundRecorder();
  for (const [day, db] of [{}, { "local-d1": "results" }].entries()) {
    l.database = db;
    l.date = dates[day];
    observe(l);
  }
  assert.equal(p.appearances, undefined);
  delete l.database;
  p.injury = { until: dates[4] };
  l.date = dates[3];
  observe(l);
  delete p.injury;
  assert.equal(p.appearances, undefined);
  l.date = dates[10];
  observe(l);
  const id = p.id;
  const n = reload(l);
  observe = x.backgroundRecorder();
  observe(n);
  const q = n.players[id];
  assert.deepEqual(q.appearances, p.appearances);
  for (const date of dates.slice(11, 17)) {
    n.date = date;
    observe(n);
  }
  assert.ok(x.campusLine(n, q).gp <= 7);
  const saved = structuredClone(q.appearances);
  Object.assign(q, {
    status: "rights",
    clubId: l.user,
    drafted: { year: 2027, round: 3, overall: 24, clubId: l.user },
  });
  x.sign(n, q, l.user, { salary: 975000, years: 3 });
  for (const date of dates.slice(17)) {
    n.date = date;
    observe(n);
  }
  assert.deepEqual(reload(n).players[id].appearances, saved);
  assert.equal(x.campusLine(n, q), undefined);
  assert.ok(x.lastCollegeLine(n, q).includes(team));
  assert.equal(saved[0][2], team);
});
test("school summaries follow recorded games across seasons and do not reuse the previous season", () => {
  let l = setup();
  const p = x.collegeProspects(l)[0].player;
  const play = x.collegeRecorder();
  for (const d of x.collegeDates(2027)) {
    l.date = d;
    play(l);
  }
  const line = structuredClone(p.appearances);
  const scout = x.scoutsFor(l)[0];
  l = x.updateWatch(l, x.proTarget(l, p), "assign", scout.id);
  for (let i = 0; i < 3; i++) {
    l.date = x.addDays(l.date, 1);
    assert.ok(x.visitWorld(l, scout));
  }
  assert.equal(l.worldWatch[0].summary, x.campusSummary(l, p));
  l.season++;
  assert.equal(x.campusLine(l, p), undefined);
  for (const d of x.collegeDates(2028)) {
    l.date = d;
    play(l);
  }
  assert.equal(p.appearances.length, 2);
  assert.deepEqual(p.appearances[0], line[0]);
  assert.ok(x.campusLine(l, p).gp <= 32);
});

test("D3 schedules 24 distinct opponents, 12 home games and three rotating byes per school", () => {
  const l = setup();
  const { field } = x.campusField(l, "NCAA D3");
  const { dates, pairs } = field.draw;
  assert.equal(field.clubs.length, 99);
  assert.equal(new Set(dates).size, 27);
  assert.deepEqual(dates, x.collegeDates(l.season, "NCAA D3"));
  const schools = field.clubs.map(() => ({ opponents: new Set(), home: 0, byes: [] }));
  for (const r of dates.keys()) {
    const today = new Set();
    for (const [a, b] of pairs(r)) {
      assert.notEqual(a, b);
      schools[a].opponents.add(b);
      schools[b].opponents.add(a);
      schools[a].home++;
      today.add(a);
      today.add(b);
    }
    assert.equal(today.size, 88);
    schools.forEach((school, i) => {
      if (!today.has(i)) school.byes.push(r);
    });
  }
  for (const school of schools) {
    assert.equal(school.home, 12);
    assert.equal(school.opponents.size, 24);
    assert.deepEqual(
      school.byes.map((r) => Math.floor(r / 9)),
      [0, 1, 2],
    );
  }
  assert.deepEqual(pairs(0), x.campusField(reload(l), "NCAA D3").field.draw.pairs(0));
  assert.notDeepEqual(
    pairs(0),
    x.campusField({ ...l, season: l.season + 1 }, "NCAA D3").field.draw.pairs(0),
  );
  const result = x.backgroundSeason({ ...l, date: dates.at(-1) }, field);
  assert.ok(result.table.every((row) => row.gp === 24));
});

test("D3 evidence survives duplicate days and a reload, without changing D1 or player rights", () => {
  let l = setup();
  const control = structuredClone(l);
  l.database["local-d3"] = "full";
  const rng = l.rng;
  const third = "NCAA D3";
  const { field } = x.campusField(l, third);
  const dates = [...new Set([...x.collegeDates(l.season), ...field.draw.dates])].sort();
  let play = x.backgroundRecorder();
  const first = x.backgroundRecorder();
  for (const [i, date] of dates.entries()) {
    l.date = control.date = date;
    first(control);
    play(l);
    if (i === 13) {
      l = reload(l);
      play = x.backgroundRecorder();
    }
    play(l);
  }
  assert.equal(l.rng, rng);
  assert.deepEqual(Object.keys(l.players), Object.keys(control.players));
  const result = x.backgroundSeason(l, field);
  const thirdIds = new Set(x.collegeProspects(l, third).map((r) => r.player.id));
  assert.ok(thirdIds.size);
  for (const p of Object.values(l.players)) {
    const before = control.players[p.id];
    if (thirdIds.has(p.id)) {
      assert.equal(before.appearances, undefined);
      assert.deepEqual(x.campusLine(l, p), result.stats.get(p.id));
      assert.ok(x.campusLine(l, p).gp > 0 && x.campusLine(l, p).gp <= 24);
      assert.equal(p.appearances.length, 1);
      assert.equal(p.appearances[0][1], third);
      assert.match(x.lastCollegeLine(l, p), /Simulated NCAA D3/);
      assert.match(x.campusSummary(l, p), /Simulated NCAA D3/);
      const { appearances, ...rest } = p;
      assert.deepEqual(rest, JSON.parse(JSON.stringify(before)));
    } else assert.deepEqual(p.appearances, before.appearances);
  }
});

test("D3 respects separate full coverage, records no backfill and stops at signing", () => {
  const l = setup(),
    third = "NCAA D3";
  const dates = x.collegeDates(l.season, third);
  const play = x.collegeRecorder();
  const { player: p } = x.collegeProspects(l, third)[0];
  l.database = { "local-d3": "results" };
  for (const d of dates.slice(0, 8)) {
    l.date = d;
    play(l);
  }
  assert.equal(p.appearances, undefined);
  l.database = { "local-d3": "full" };
  for (const d of dates.slice(8, 17)) {
    l.date = d;
    play(l);
  }
  assert.ok(x.campusLine(l, p).gp > 0 && x.campusLine(l, p).gp <= 8);
  assert.ok(x.collegeProspects(l).every((r) => !r.player.appearances));
  const saved = structuredClone(p.appearances);
  Object.assign(p, {
    status: "rights",
    clubId: l.user,
    drafted: { year: 2027, round: 3, overall: 24, clubId: l.user },
  });
  x.sign(l, p, l.user, { salary: 975000, years: 3 });
  for (const d of dates.slice(17)) {
    l.date = d;
    play(l);
  }
  const {
    prospectDevelopment,
  } = require("../../src/renderer/sim/franchise/prospectDevelopment.mts");
  const after = prospectDevelopment(l, p);
  assert.notEqual(after.assignment?.league, third);
  assert.equal(after.rows.find((row) => row.league === third)?.gp, saved[0][3].length);
  assert.match(after.rateNote, /current league/);
  assert.equal(after.change, null);
  assert.deepEqual(reload(l).players[p.id].appearances, saved);
  assert.equal(x.campusLine(l, p), undefined);
  assert.match(x.lastCollegeLine(l, p), /Simulated NCAA D3/);
  l.database = { "local-d1": "full" };
  assert.equal(x.lastCollegeLine(l, p), undefined);
});

test("development uses saved simulated college games without an external directory", () => {
  const {
    prospectDevelopment,
  } = require("../../src/renderer/sim/franchise/prospectDevelopment.mts");
  for (const league of ["NCAA", "NCAA D3"]) {
    const l = setup(),
      key = league === "NCAA" ? "local-d1" : "local-d3";
    l.database = { [key]: "full" };
    const { player: p, team } = x.collegeProspects(l, league)[0];
    p.position = league === "NCAA" ? "LW" : "G";
    const observe = x.backgroundRecorder();
    for (const day of x.collegeDates(l.season, league)) {
      l.date = day;
      observe(l);
    }
    const actual = x.campusLine(l, p);
    assert.ok(actual?.gp);
    const loaded = reload(l),
      q = loaded.players[p.id],
      before = JSON.stringify(loaded);
    const d = prospectDevelopment(loaded, q);
    assert.equal(d.assignment?.club, team);
    assert.equal(d.assignment?.league, league);
    assert.equal(d.rows.length, 1);
    assert.equal(d.rows[0].gp, actual.gp);
    assert.equal(d.rows[0].minutes, null);
    assert.equal(d.rows[0].points, q.position === "G" ? null : actual.g + actual.a);
    assert.equal(d.rows[0].shots, q.position === "G" ? actual.sa : null);
    assert.doesNotMatch(d.rateNote, /No regular-season/);
    assert.equal(JSON.stringify(loaded), before);
    loaded.database[key] = "results";
    assert.deepEqual(prospectDevelopment(loaded, q).rows, []);
    loaded.database[key] = "full";
    q.collegePath.left = loaded.date;
    assert.equal(prospectDevelopment(loaded, q).assignment, null);
    assert.equal(prospectDevelopment(loaded, q).rows[0].gp, actual.gp);
    // A legacy date-only stint cannot prove scoring.
    q.appearances[0].length = 4;
    assert.deepEqual(prospectDevelopment(loaded, q).rows, []);
  }
});
