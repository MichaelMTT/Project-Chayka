const test = require("node:test");
const assert = require("node:assert/strict");
const load = (file) => require("../../src/renderer/sim/franchise/" + file + ".mts");
const { createLeague, defaultConfig } = load("create");
const { catalogue, seasonView } = load("hockeyWorld");
const { directory } = load("rosterDirectory");
const { clubNames } = load("realLeagues");
const { reconcileDepthWatches } = load("depthWatches");
const { checkLeague } = load("storage");
const { activeWatch, assignWatchRound, listingTarget, scoutsFor, updateWatch, visitWorld } =
  load("worldWatch");

const career = (unofficialLeagues) => ({
  ...createLeague({ ...defaultConfig(), seed: 279, clubs: 8, playoffClubs: 4, games: 28 }),
  realCompetitions: true,
  unofficialLeagues,
});
const source = (teams, players) => ({
  tables: {
    teams: "team_id,name,league\n" + teams.join("\n"),
    players: "game_id,team,league,first_name,last_name,birth_date,position\n" + players.join("\n"),
  },
});
const open = (l, data, name) => directory(catalogue(l, data), l).find((e) => e.name === name);
const empty = source([], []);
const fixtures = [
  [false, "QMJHL", "Halifax Mooseheads", "2008-01-01"],
  [true, "QMJHL", "Halifax Mooseheads", "2008-01-01"],
  [false, "USHL", "Chicago Steel", "2008-01-01"],
  [true, "USHL", "Chicago Steel", "2008-01-01"],
  [false, "Mestis", "Hermes", "1995-08-08"],
  [true, "Mestis", "Hermes", "1995-08-08"],
];

for (const [unofficial, league, club, birth] of fixtures) {
  test(`${league} ${unofficial ? "optional" : "standard"} displaced watch archives its review`, () => {
    const l = career(unofficial);
    const prior = open(l, empty, league);
    l.database = { [prior.id]: "full" };
    const data = source(
      [["club", club, league]],
      [["goalie", club, league, "Example", "Goalie", birth, "G"]],
    );
    const changed = open(l, data, league);
    const roster = seasonView(l, changed).people;
    const before = seasonView(l, prior).people;
    const displaced = before.find(
      (r) => r.id.startsWith("depth/") && !roster.some((p) => p.id === r.id),
    );
    const retained = before.find(
      (r) => r.id.startsWith("depth/") && roster.some((p) => p.id === r.id && p.name === r.name),
    );
    const oldTarget = listingTarget(l, prior, displaced);
    const keptTarget = listingTarget(l, prior, retained);
    const newTarget = listingTarget(
      l,
      changed,
      roster.find((p) => p.id === "person/goalie"),
    );
    const scout = scoutsFor(l)[0];
    let followed = updateWatch(l, oldTarget, "assign", scout.id);
    assert.equal(visitWorld(followed, scout), true);
    followed = updateWatch(followed, keptTarget, "add");
    const [old, kept] = followed.worldWatch;
    assert.equal(reconcileDepthWatches(followed, {}), followed);
    assert.equal(reconcileDepthWatches(followed, empty), followed);
    const results = { ...followed, database: { [prior.id]: "results" } };
    assert.equal(reconcileDepthWatches(results, data), results);
    const off = { ...followed, database: {} };
    assert.equal(reconcileDepthWatches(off, data), off);

    const revised = reconcileDepthWatches(followed, data);
    assert.equal(followed.worldWatch[0].scout, scout.id);
    assert.equal(revised.players, followed.players);
    const [archived, untouched] = revised.worldWatch;
    const { scout: assigned, ...history } = old;
    assert.equal(assigned, scout.id);
    assert.deepEqual(archived, { ...history, unavailable: true });
    assert.equal(archived.visits, 1);
    assert.equal(untouched, kept);
    assert.equal(activeWatch(revised, archived), false);
    assert.equal(visitWorld(revised, scout), false);
    for (const action of ["add", "assign", "stop"])
      assert.throws(() => updateWatch(revised, oldTarget, action, scout.id), /archived/);

    const loaded = checkLeague(JSON.parse(JSON.stringify(revised)));
    assert.deepEqual(loaded.worldWatch, revised.worldWatch);
    assert.equal(reconcileDepthWatches(loaded, data), loaded);
    assert.equal(reconcileDepthWatches(loaded, empty), loaded);
    const returningData = source(
      [["club", club, league]],
      [["wing", club, league, "Example", "Winger", birth, "RW"]],
    );
    const returning = open(loaded, returningData, league);
    const returningRow = seasonView(loaded, returning).people.find((r) => r.id === displaced.id);
    assert.deepEqual(listingTarget(loaded, returning, returningRow), oldTarget);
    assert.equal(reconcileDepthWatches(loaded, returningData), loaded);
    // The freed scout can be assigned deliberately. Neither the replacement
    // nor the surviving player inherits the old player's scouting notes.
    const dispatched = assignWatchRound(loaded);
    assert.equal(dispatched.worldWatch.find((w) => w.id === kept.id).visits, 0);
    assert.equal(
      dispatched.worldWatch.some((w) => w.id === newTarget.id),
      false,
    );
    assert.deepEqual(
      dispatched.worldWatch.find((w) => w.id === archived.id),
      archived,
    );
  });
}

test("An unchanged complete source keeps its active fictional watch and any completed review", () => {
  const l = career(false);
  const clubs = clubNames("USHL");
  const data = source(
    clubs.map((name, i) => [i + 1, name, "USHL"]),
    clubs.map((name, i) => [i + 1, name, "USHL", "Example", "Skater" + i, "2008-01-01", "C"]),
  );
  const entry = open(l, data, "USHL");
  const row = seasonView(l, entry).people.find((p) => p.id.startsWith("depth/"));
  const t = listingTarget(l, entry, row);
  const scout = scoutsFor(l)[0];
  const assigned = updateWatch(l, t, "assign", scout.id);
  assert.equal(reconcileDepthWatches(assigned, data), assigned);
  for (let i = 1; i <= 3; i++) {
    assigned.date = assigned.season + "-10-0" + i;
    assert.equal(visitWorld(assigned, scout), true);
  }
  assert.equal(reconcileDepthWatches(assigned, data), assigned);
  assert.equal(assigned.worldWatch[0].visits, 3);
  assert.equal(assigned.worldWatch[0].completed, assigned.date);
});
