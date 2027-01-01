const test = require("node:test");
const assert = require("node:assert/strict");
const load = (name) => require("../../src/renderer/sim/franchise/" + name + ".mts");
const { createLeague, defaultConfig } = load("create");
const { checkLeague } = load("storage");
const { backgroundSeason } = load("backgroundRounds");
const { czechClubs, czechELJ } = load("czechELJ");
const { czechDraw } = load("czechDraw");
const { recordHome } = load("czechHome");

const season = 2026;
const limit = "2027-02-20";
const field = () => ({
  id: "czech-home-fixture",
  name: czechELJ,
  clubs: czechClubs.map((name, i) => ({ id: "team/" + ((i * 11) % 16), name, players: [] })),
});
const career = (date = limit) => ({
  ...createLeague({ ...defaultConfig(), seed: 374, clubs: 8, games: 28, playoffClubs: 4 }),
  realCompetitions: true,
  date,
});
function extraHosts(league, draw) {
  const clubs = [...league.clubs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const totals = new Map();
  for (const [round] of draw.dates.entries())
    for (const [home] of draw.pairs(round)) totals.set(home, (totals.get(home) ?? 0) + 1);
  return clubs
    .filter((_, i) => totals.get(i) === 23)
    .map((c) => c.name)
    .sort();
}

test("The Czech checkpoint saves the final standings for next year's 23-home allocation and reload", () => {
  const l = career();
  const f = field();
  const original = extraHosts(f, czechDraw(season, f.clubs));
  const names = new Map(f.clubs.map((club) => [club.id, club.name]));
  const standings = backgroundSeason(l, f).table;
  const expected = standings.slice(0, 8).map((r) => names.get(r.team));
  assert.ok(standings.every((row) => row.gp === 45));
  assert.notDeepEqual([...expected].sort(), original);

  recordHome(l, f);
  assert.deepEqual(l.eljHome, { 2027: expected });
  const saved = reload(l);
  assert.deepEqual(saved.eljHome, l.eljHome);
  assert.deepEqual(extraHosts(f, czechDraw(season, f.clubs, saved.eljHome)), original);
  assert.deepEqual(
    extraHosts(f, czechDraw(season + 1, f.clubs, saved.eljHome)),
    [...expected].sort(),
  );
  assert.deepEqual(extraHosts(f, czechDraw(season + 2, f.clubs, saved.eljHome)), original);

  const following = { ...saved, season: season + 1, date: "2028-02-20" };
  const nextTable = backgroundSeason(following, f).table;
  const withoutAllocation = backgroundSeason({ ...following, eljHome: undefined }, f).table;
  assert.notDeepEqual(nextTable, withoutAllocation);
  recordHome(following, f);
  assert.deepEqual(following.eljHome, {
    2027: expected,
    2028: nextTable.slice(0, 8).map((row) => names.get(row.team)),
  });
  assert.deepEqual(saved.eljHome, { 2027: expected });

  const frozen = l.eljHome;
  recordHome(l, f);
  assert.equal(l.eljHome, frozen);
  assert.equal(l.eljHome["2027"], frozen["2027"]);
});

test("The checkpoint observes Full and Results and leaves Off, other dates and malformed fields alone", () => {
  const f = field();
  const snapshots = [];
  for (const depth of ["full", "results"]) {
    const l = { ...career(), database: { [f.id]: depth } };
    recordHome(l, f);
    snapshots.push(l.eljHome);
  }
  assert.ok(snapshots[0]?.["2027"]);
  assert.deepEqual(snapshots[0], snapshots[1]);
  for (const l of [
    career("2027-02-19"),
    career("2027-02-21"),
    { ...career(), database: {} },
    { ...career(), realCompetitions: false },
  ]) {
    recordHome(l, f);
    assert.equal(l.eljHome, undefined);
  }
  const l = career();
  recordHome(l, { ...f, name: "Some other league" });
  recordHome(l, { ...f, clubs: f.clubs.slice(1) });
  assert.equal(l.eljHome, undefined);
});

test("Malformed or inherited home allocations fall back to the verified opening eight", () => {
  const f = field();
  const expected = extraHosts(f, czechDraw(season + 1, f.clubs));
  const sparse = czechClubs.slice(0, 8);
  delete sparse[0];
  const malformed = [
    czechClubs.slice(0, 7),
    [...czechClubs.slice(0, 7), czechClubs[0]],
    [...czechClubs.slice(0, 7), "Unknown club"],
    [...czechClubs.slice(0, 7), null],
    sparse,
    27,
  ];
  for (const value of malformed) {
    assert.deepEqual(extraHosts(f, czechDraw(season + 1, f.clubs, { 2027: value })), expected);
  }
  const inherited = Object.create({ 2027: czechClubs.slice(0, 8) });
  assert.deepEqual(extraHosts(f, czechDraw(season + 1, f.clubs, inherited)), expected);
});

function reload(l) {
  return checkLeague(JSON.parse(JSON.stringify(l)));
}
