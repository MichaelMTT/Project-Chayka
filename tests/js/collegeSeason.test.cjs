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
