const test = require("node:test");
const assert = require("node:assert/strict");
const load = (n) => require("../../src/renderer/sim/franchise/" + n + ".mts");
const { createLeague, defaultConfig } = load("create"),
  { openCohorts } = load("cohorts"),
  { destination, eligibilityFor } = load("draftEligibility"),
  { finnishClubs, finnishU20, finnishFields } = load("finnishU20"),
  { missingLeagueId } = load("realLeagues"),
  { backgroundRecorder } = load("backgroundEvidence"),
  { addDays } = load("core");
const { catalogue, seasonView, share } = load("hockeyWorld"),
  { directory } = load("rosterDirectory");
const { checkLeague } = load("storage");
const { eligibility } = load("worldEligibility");
const { developmentSeasons } = load("prospectDevelopment");
const { recruitment } = load("worldRecruit");
const { listingTarget, updateWatch, scoutsFor, visitWorld, activeWatch } = load("worldWatch");
const { watch } = load("scoutViews"),
  { savedOpinion } = load("viewerKnowledge");
const id = missingLeagueId(finnishU20),
  key = "cohort-2028-13x2a8p";
function fresh() {
  const l = openCohorts(
    createLeague({
      ...defaultConfig(),
      seed: 375,
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      nhlRules: false,
    }),
  );
  l.realCompetitions = true;
  delete l.world;
  l.database = { [id]: "full", [missingLeagueId("Mestis")]: "full" };
  return l;
}
const open = (l, data = {}) =>
  directory(catalogue(l, data), l).filter((e) => e.name === finnishU20);
const view = (l, data) => seasonView(l, open(l, data)[0]);
const reload = (l) => checkLeague(JSON.parse(JSON.stringify(l)));
test("Finnish U20 scores reconcile in Full and Results, with no directory in Off", () => {
  const l = fresh();
  l.date = "2027-03-07";
  const v = view(l);
  assert.equal(v.total, 396);
  assert.equal(v.played, 396);
  assert.equal(v.fixtures.length, 396);
  assert.equal(v.people.length, 360);
  assert.equal(
    v.table.reduce((n, r) => n + r.pts, 0),
    1188,
  );
  for (const row of v.table) {
    const games = v.fixtures.filter((g) => [g.home, g.away].includes(row.id));
    const points = games.reduce((n, g) => {
      const won = g.score[0] > g.score[1] === (g.home === row.id);
      return n + (g.finish === "OT" ? (won ? 2 : 1) : won ? 3 : 0);
    }, 0);
    assert.equal(row.pts, points);
    assert.equal(share(row), points / 132);
  }
  const results = view({ ...l, database: { [id]: "results" } });
  assert.deepEqual(results.fixtures, v.fixtures);
  assert.deepEqual(results.table, v.table);
  assert.deepEqual(results.people, []);
  assert.deepEqual(open({ ...l, database: {} }), []);
});
test("one Finnish field keeps local IDs, rejects conflicting rows and hides inactive editions", () => {
  const field = {
    id: "demo",
    name: finnishU20,
    clubs: finnishClubs.map((name, i) => ({
      name: i === 0 ? "IFK Helsinki U20" : name,
      id: "club-" + i,
      players: [],
    })),
  };
  const l = {
    ...fresh(),
    unofficialLeagues: true,
    sportsEdition: "edition",
    database: { demo: "full" },
    season: 2027,
    date: "2027-09-04",
  };
  const data = {
    tables: { teams: "", players: "" },
    sports: { edition: "edition", fields: [field], games: {}, images: {} },
  };
  const list = open(l, data);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "demo");
  assert.equal(list[0].teams[0].id, "club-0");
  assert.equal(view(l, data).people.filter((r) => r.p?.id === key).length, 1);
  assert.deepEqual(open({ ...l, sportsEdition: "other" }, data), []);
  assert.deepEqual(finnishFields([field, field]), []);
  for (const row of [{ name: "Unknown" }, { id: "club-1" }, { players: [{ id: "unknown" }] }])
    assert.deepEqual(
      finnishFields([{ ...field, clubs: field.clubs.map((c, i) => (i ? c : { ...c, ...row })) }]),
      [],
    );
});
test("Finnish depth ages out without registration, retaining dated scout reports", () => {
  for (const birth of ["2005-12-31", "2006-01-01", "2009-01-01", "2007-02-29", ""])
    assert.ok(eligibility(finnishU20, birth, 2026).hold);
  const l = fresh(),
    e = open(l)[0],
    rows = view(l).people;
  assert.equal(new Set(rows.map((r) => r.id)).size, 360);
  assert.deepEqual(new Set(rows.map((r) => r.birth.slice(0, 4))), new Set(["2007", "2008"]));
  const p = rows.find((r) => r.birth.startsWith("2007"));
  assert.match(p.name, /\(fictional\)$/);
  assert.match(recruitment(l, e, p, {}).reason, /no verified registration/);
  const scout = scoutsFor(l)[0],
    w = updateWatch(l, listingTarget(l, e, p), "assign", scout.id);
  for (let n = 1; n <= 3; n++) {
    w.date = "2026-10-0" + n;
    assert.ok(visitWorld(w, scout));
  }
  const saved = reload(w);
  assert.equal(saved.worldWatch[0].completed, w.date);
  assert.equal(saved.players[p.id], undefined);
  const next = { ...saved, season: 2027, date: "2027-09-04" };
  assert.equal(activeWatch(next, saved.worldWatch[0]), false);
  const retained = view(next).people.filter((x) => rows.some((r) => r.id === x.id));
  assert.ok(retained.length > 120);
  for (const r of retained) {
    const old = rows.find((x) => x.id === r.id);
    assert.equal(r.name, old.name);
    assert.equal(r.birth, old.birth);
    assert.ok(r.birth.startsWith("2008"));
  }
});
test("one Finnish draft prospect plays through age-out with no implicit Mestis assignment", () => {
  let l = fresh();
  l.season = 2027;
  l.date = "2027-09-03";
  const p = l.players[key],
    before = eligibilityFor(l, p, 2028);
  assert.equal(destination(l, { ...p, real: true }), undefined);
  assert.equal(destination({ ...l, database: { [id]: "results" } }, p), undefined);
  const previous = { ...p, appearances: [[2027, "Mestis", "Hermes", [101], [0, 0]]] };
  assert.notEqual(destination(l, previous)?.league, finnishU20);
  l.scouting.knowledge[key] = 80;
  watch(l, p, "scout", 88, 80);
  const observed = savedOpinion(l, key);
  for (let year = 2027; year <= 2029; year++) {
    l.season = year;
    l.date = year + "-09-03";
    const record = backgroundRecorder();
    while (l.date < year + 1 + "-03-07") {
      l.date = addDays(l.date, 1);
      record(l);
    }
    l = reload(l);
    const q = l.players[key];
    if (year === 2027) assert.equal(eligibilityFor(l, q, 2028), before);
    assert.equal(savedOpinion(l, key).date, observed.date);
    assert.ok(!q.drafted && !q.contract && !q.domestic && !q.clubId);
    assert.equal(destination(l, q)?.league, year === 2029 ? undefined : finnishU20);
    assert.equal(q.appearances.length, Math.min(2, year - 2026));
    for (const [, league, team, days] of q.appearances) {
      assert.equal(league, finnishU20);
      assert.equal(team, "Jokerit U20");
      assert.equal(new Set(days).size, 44);
    }
  }
  assert.deepEqual(
    developmentSeasons(l, l.players[key]).map((s) => s.gp),
    [44, 44],
  );
});
