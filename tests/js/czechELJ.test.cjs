const test = require("node:test");
const assert = require("node:assert/strict");
const load = (n) => require("../../src/renderer/sim/franchise/" + n + ".mts");
const { createLeague, defaultConfig } = load("create");
const { openCohorts } = load("cohorts");
const { czechELJ, czechClubs, czechFields } = load("czechELJ");
const { missingLeagueId } = load("realLeagues");
const { catalogue, seasonView } = load("hockeyWorld");
const { directory } = load("rosterDirectory");
const { destination, eligibilityFor } = load("draftEligibility");
const { eligibility } = load("worldEligibility");
const { checkLeague } = load("storage");
const { backgroundRecorder } = load("backgroundEvidence");
const { addDays } = load("core");
const { developmentSeasons } = load("prospectDevelopment");
const { listingTarget, updateWatch, scoutsFor, visitWorld, activeWatch } = load("worldWatch");
const { recruitment } = load("worldRecruit");
const { readyForCover, pathFor } = load("domesticPath");
const senior = "Extraliga ledniho hokeje",
  id = missingLeagueId(czechELJ);
const reload = (l) => checkLeague(JSON.parse(JSON.stringify(l)));
function fresh() {
  const l = openCohorts(
    createLeague({
      ...defaultConfig(),
      seed: 17,
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      nhlRules: false,
    }),
  );
  l.realCompetitions = true;
  delete l.world;
  l.database = { [id]: "full", [missingLeagueId(senior)]: "full" };
  return l;
}
const open = (l, data = {}) => directory(catalogue(l, data), l).filter((e) => e.name === czechELJ);
test("ELJ offers a single simulated first phase and scoutable, unsigned Czech depth", () => {
  const l = fresh(),
    [e] = open(l),
    view = seasonView(l, e);
  assert.equal(e.teams.length, 16);
  assert.equal(view.people.length, 320);
  assert.equal(new Set(view.people.map((p) => p.id)).size, 320);
  assert.match(view.rules, /first phase only/);
  assert.deepEqual(new Set(view.people.map((p) => p.birth.slice(0, 4))), new Set(["2007", "2008"]));
  assert.deepEqual(open({ ...l, database: {} }), []);
  const results = { ...l, database: { [id]: "results" } },
    scores = seasonView(results, open(results)[0]);
  assert.deepEqual(scores.people, []);
  assert.deepEqual(scores.fixtures, view.fixtures);
  const p = view.people.find((x) => x.birth.startsWith("2007"));
  assert.match(p.name, /\(fictional\)$/);
  assert.match(recruitment(l, e, p, {}).reason, /no verified registration/);
  const scout = scoutsFor(l)[0],
    watch = updateWatch(l, listingTarget(l, e, p), "assign", scout.id);
  for (let n = 1; n <= 3; n++) {
    watch.date = "2026-10-0" + n;
    assert.ok(visitWorld(watch, scout));
  }
  const saved = reload(watch);
  assert.equal(saved.worldWatch[0].completed, watch.date);
  assert.equal(saved.players[p.id], undefined);
  const next = { ...saved, season: 2027, date: "2027-09-04" };
  assert.equal(activeWatch(next, saved.worldWatch[0]), false);
  const later = seasonView(next, open(next)[0]).people;
  const returning = later.filter((x) => view.people.some((y) => x.id === y.id));
  assert.ok(returning.length > 100);
  for (const row of returning) {
    const prev = view.people.find((x) => x.id === row.id);
    assert.equal(prev.birth, row.birth);
    assert.equal(prev.name, row.name);
    assert.ok(row.birth.startsWith("2008"));
  }
});
test("one complete empty edition retains its identifiers without accepting ambiguous fields", () => {
  const field = {
    id: "demo",
    name: czechELJ,
    clubs: czechClubs.map((name, i) => ({
      name: i === 12 ? "Sparta Prague U20" : name,
      id: "club-" + i,
      players: [],
    })),
  };
  const l = {
    ...fresh(),
    unofficialLeagues: true,
    sportsEdition: "edition",
    database: { demo: "full" },
  };
  const data = {
    tables: { teams: "", players: "" },
    sports: { edition: "edition", fields: [field], games: {}, images: {} },
  };
  const list = open(l, data);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "demo");
  assert.equal(list[0].teams[12].id, "club-12");
  assert.equal(seasonView(l, list[0]).people.length, 320);
  assert.deepEqual(czechFields([field, field]), []);
  for (const row of [{ name: "Unknown" }, { id: "club-1" }, { players: [{ id: "unknown" }] }])
    assert.deepEqual(
      czechFields([{ ...field, clubs: field.clubs.map((c, i) => (i ? c : { ...c, ...row })) }]),
      [],
    );
});
test("ordinary cohorts only and reversible Sparta cover for generated adults", () => {
  for (const birth of ["2006-12-31", "2009-01-01", "2007-02-29", ""])
    assert.ok(eligibility(czechELJ, birth, 2026).hold);
  for (const birth of ["2007-01-01", "2008-12-31"])
    assert.equal(eligibility(czechELJ, birth, 2026).hold, false);
  let l = { ...fresh(), season: 2027, date: "2027-09-03" };
  const key = "cohort-2028-76ouho",
    p = l.players[key],
    before = eligibilityFor(l, p, 2028);
  const play = (end) => {
    const record = backgroundRecorder();
    while (l.date < end) {
      l.date = addDays(l.date, 1);
      record(l);
    }
  };
  assert.equal(destination({ ...l, database: { [id]: "results" } }, p), undefined);
  assert.equal(destination(l, { ...p, real: true }), undefined);
  play("2027-11-01");
  assert.equal(p.domestic[0].cover, true);
  const path = pathFor(czechELJ, "HC Sparta Praha", 2027);
  assert.equal(readyForCover({ ...p, birth: "2009-11-02" }, path, 2027), false);
  assert.equal(pathFor(czechELJ, "HC Slavia Praha", 2027), undefined);
  play("2027-11-21");
  l = reload(l);
  const q = l.players[key];
  assert.deepEqual(destination(l, q), path.senior);
  play("2027-12-15");
  assert.deepEqual(destination(l, q), path.junior);
  const days = q.appearances.flatMap((a) => a[3]);
  assert.equal(new Set(days).size, days.length);
  const rows = developmentSeasons(l, q);
  assert.equal(rows.length, 2);
  assert.equal(rows.find((r) => r.league === senior).gp, 3);
  assert.equal(eligibilityFor(l, q, 2028), before);
  assert.ok(!q.contract && !q.clubId && !q.drafted);
  assert.deepEqual(reload(l).players[key].appearances, q.appearances);
  delete q.domestic[0].league;
  assert.throws(() => reload(l), /Domestic player/);
});
