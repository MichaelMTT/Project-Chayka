const test = require("node:test");
const assert = require("node:assert/strict");
const dir = "../../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...[
    "create",
    "opening2026",
    "cohorts",
    "world",
    "prospectBoard",
    "prospectRanks",
    "publicProspects",
    "scoutViews",
    "storage",
  ].map((n) => require(dir + n + ".mts")),
);
function career(seed = 2) {
  const a = x.createLeague({ ...x.defaultConfig(), seed, clubs: 8, playoffClubs: 4, games: 28 });
  return x.openCohorts(a);
}
const board = (l) => x.prospectBoard(l, 2027);
const published = (l) =>
  x
    .selectProspectRanks(board(l), 2027, "public-top-100")
    .map((v) => [v.id, v.publicRank, v.publicAsOf]);
const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
test("Public board uses live league results independent of staff, hidden ratings, pick order and input order", () => {
  const l = career();
  assert.deepEqual(published(l), []);
  l.date = "2027-02-01";
  x.playWorld(l);
  const before = JSON.stringify(l);
  const ranks = published(l);
  assert.ok(ranks.length > 40);
  assert.equal(x.publicCoverage(board(l), 2027).source, "career-results");
  assert.equal(JSON.stringify(l), before);
  assert.deepEqual(published(reload(l)), ranks);
  const [id] = ranks[0];
  x.watch(l, l.players[id], "old-scout", 95, 88);
  l.scouting.knowledge[id] = 88;
  l.picks.reverse();
  l.players = Object.fromEntries(Object.entries(l.players).reverse());
  for (const p of Object.values(l.players)) {
    p.potential = 1;
    for (const key of Object.keys(p.ratings)) p.ratings[key] = 1;
  }
  assert.deepEqual(published(l), ranks);
  const score = board(l).find((v) => v.id === id);
  assert.equal(score.orgRank, 1);
  assert.equal(score.observedOn, l.date);
  const line = l.world.stats[id];
  if (l.players[id].position === "G") line.ga = line.sa;
  else line.a = line.g = 0;
  assert.notEqual(board(l).find((v) => v.id === id).publicRank, 1);
  assert.equal(board(l).find((v) => v.id === id).orgRank, 1);
  l.world.date = "2027-02-02";
  assert.deepEqual(published(l), []);
});
test("Thin peer groups, small goalie exposure, cup and unrecorded results stay unranked", () => {
  const l = career(3);
  l.date = "2027-02-01";
  x.playWorld(l);
  const rows = board(l).filter((v) => v.publicRank);
  const goalie = rows.find((r) => r.position === "G");
  assert.ok(goalie);
  const line = l.world.stats[goalie.id];
  for (const patch of [
    { gp: 1 },
    { sa: 149, ga: 0 },
    { ga: undefined },
    { ga: line.sa + 1 },
    { season: 2025 },
    { team: "Unknown cup" },
  ]) {
    l.world.stats[goalie.id] = { ...line, ...patch };
    const row = board(l).find((r) => r.id === goalie.id);
    assert.equal(row.publicRank, null);
    assert.equal(row.publicAsOf, null);
  }
  const samples = [1, 2, 3, 4].map((i) => ({
    id: String(i),
    rate: i,
    age: 17,
    group: "A",
    exposure: 1,
  }));
  const current = new Set(["4"]);
  assert.ok(x.productionScores(samples, current).get("4") > 0);
  for (const bad of [{ rate: NaN }, { age: NaN }, { exposure: Infinity }])
    assert.deepEqual(
      x.productionScores([...samples, { ...samples[0], id: "bad", ...bad }], current),
      x.productionScores(samples, current),
    );
  samples[0].age = 19;
  assert.equal(x.productionScores(samples, current).size, 0);
  samples[0].age = 17;
  samples[0].group = "B";
  assert.equal(x.productionScores(samples, current).size, 0);
});
test("Legacy incomplete results cannot crash the board or create undated ranks", () => {
  const l = career();
  l.date = "2027-02-01";
  x.playWorld(l);
  const [[id]] = published(l);
  l.world.stats[id] = null;
  assert.equal(board(reload(l)).find((r) => r.id === id).publicRank, null);
  for (const date of [undefined, "2026-02-01", "2026-11-31", "2027-01"]) {
    l.world.date = date;
    assert.deepEqual(published(reload(l)), []);
  }
});
test("Supplied 32-club career limits the December snapshot to covered eligible prospects and expires it next season", () => {
  const names = {
    ANA: ["Anaheim", "Ducks"],
    BOS: ["Boston", "Bruins"],
    BUF: ["Buffalo", "Sabres"],
    CGY: ["Calgary", "Flames"],
    CAR: ["Carolina", "Hurricanes"],
    CHI: ["Chicago", "Blackhawks"],
    COL: ["Colorado", "Avalanche"],
    CBJ: ["Columbus Blue", "Jackets"],
    DAL: ["Dallas", "Stars"],
    DET: ["Detroit", "Red Wings"],
    EDM: ["Edmonton", "Oilers"],
    FLA: ["Florida", "Panthers"],
    LA: ["Los Angeles", "Kings"],
    MIN: ["Minnesota", "Wild"],
    MTL: ["Montreal", "Canadiens"],
    NSH: ["Nashville", "Predators"],
    NJD: ["New Jersey", "Devils"],
    NYI: ["New York", "Islanders"],
    NYR: ["New York", "Rangers"],
    OTT: ["Ottawa", "Senators"],
    PHI: ["Philadelphia", "Flyers"],
    PIT: ["Pittsburgh", "Penguins"],
    SJ: ["San Jose", "Sharks"],
    SEA: ["Seattle", "Kraken"],
    STL: ["St. Louis", "Blues"],
    TBL: ["Tampa Bay", "Lightning"],
    TOR: ["Toronto Maple", "Leafs"],
    UT: ["Utah", "Mammoth"],
    VAN: ["Vancouver", "Canucks"],
    VGK: ["Vegas", "Golden Knights"],
    WSH: ["Washington", "Capitals"],
    WPG: ["Winnipeg", "Jets"],
  };
  const teams = new Map();
  for (const [id, { club, ...data }] of x.opening) {
    if (!teams.has(club)) {
      const [city, nickname] = names[club];
      teams.set(club, { look: { city, nickname, short: club }, players: [], current: [] });
    }
    teams
      .get(club)
      .current.push({ ...data, name: id, birth: id.slice(-10), number: 10, nation: "CAN" });
  }
  const config = { ...x.defaultConfig(), seed: 26 };
  const league = x.createLeague(config, undefined, [...teams.values()]);

  const l = x.openCohorts(league);
  assert.equal(l.realCompetitions, true);
  const coverage = (year) => x.publicCoverage(x.prospectBoard(l, year, true), year);
  const count = x.selectProspectRanks(board(l), 2027).length;
  assert.ok(count > 100);
  l.date = "2026-12-30";
  assert.deepEqual(coverage(2027), {
    year: 2027,
    eligible: count,
    covered: 0,
    unranked: count,
    source: null,
    asOf: null,
  });
  assert.deepEqual(published(l), []);
  l.date = "2026-12-31";
  assert.deepEqual(coverage(2027), {
    year: 2027,
    eligible: count,
    covered: 2,
    unranked: count - 2,
    source: "ncaa-d1-snapshot",
    asOf: l.date,
  });
  const rows = board(l);
  assert.deepEqual(x.selectProspectRanks(rows, 2027, "org-top-100"), []);
  assert.equal(
    x.selectProspectRanks(rows, 2027, "all-eligible").filter((r) => r.publicRank === null).length,
    count - 2,
  );
  assert.equal(coverage(2028).covered, 0);
  const ranks = published(l);
  assert.deepEqual(ranks.map(([id]) => l.players[id].name).sort(), [
    "Landon DuPont",
    "Sammy Nelson",
  ]);
  assert.ok(ranks.every((row) => row[2] === l.date));
  assert.ok(board(l).every((row) => row.orgRank === null && row.confidence === null));
  assert.deepEqual(published(reload(l)), ranks);
  l.season++;
  l.date = "2027-10-01";
  assert.equal(coverage(2028).asOf, null);
  assert.equal(coverage(2028).source, null);
  assert.equal(coverage(2028).covered, 0);
  assert.equal(x.prospectBoard(l, 2028).filter((r) => r.publicRank).length, 0);
});
test("Only dated draft opinions support staff ranks, with old scout evidence retained", () => {
  const l = career();
  const { id } = board(l).find((r) => r.eligibility === "eligible");
  const row = () => board(l).find((v) => v.id === id);
  l.scouting.knowledge[id] = 100;
  x.watch(l, l.players[id], "pro:old", 99, 100);
  assert.equal(row().orgRank, null);
  x.watch(l, l.players[id], "former", 65, 10);
  const weak = row();
  assert.equal(weak.orgRank, 1);
  assert.equal(weak.observedOn, l.date);
  l.scouting.knowledge[id] = 10;
  delete l.scouting.views[id]["pro:old"];
  assert.deepEqual(row(), weak);
  l.scouting.views[id].former[0] = "2028-12-01";
  assert.equal(row().orgRank, null);
  l.scouting.views[id].former[0] = "2025-01-01";
  assert.equal(row().observedOn, "2025-01-01");
  assert.equal(row().confidence, "Low");
});
test("Later supplied classes use filed production across moves without borrowing roster or scouting knowledge", () => {
  const l = career();
  l.realCompetitions = true;
  delete l.world;
  l.season = 2027;
  l.date = "2027-12-31";
  const people = Object.values(l.players)
    .filter((p) => p.status === "pool" && ["C", "LW", "RW"].includes(p.position))
    .slice(0, 6);
  assert.equal(people.length, 6);
  const days = Array.from({ length: 9 }, (_, i) => 100 + i);
  for (const [i, p] of people.entries()) {
    p.birth = "2010-03-01";
    p.appearances = [[2027, "USHL", "Waterloo", days, [i, 0]]];
  }
  const [a, , , , e, f] = people;
  a.appearances = [
    [2027, "USHL", "Waterloo", days.slice(0, 4), [3, 1]],
    [2027, "USHL", "Chicago", days.slice(4), [4, 2]],
  ];
  e.appearances[0].pop();
  delete f.appearances;
  const read = (l) => x.prospectBoard(l, 2028, true);
  const rows = read(l);
  assert.deepEqual(x.publicCoverage(rows, 2028), {
    year: 2028,
    eligible: rows.filter((r) => r.eligibility === "eligible").length,
    covered: 4,
    unranked: rows.filter((r) => r.eligibility === "eligible").length - 4,
    asOf: "2027-10-17",
    source: "career-results",
  });
  assert.equal(rows.find((r) => r.id === a.id).publicRank, 1);
  assert.ok(rows.every((r) => !r.orgRank && !r.confidence));
  const ranks = (l) =>
    read(l)
      .filter((r) => r.publicRank)
      .map((r) => [r.id, r.publicRank]);
  const before = ranks(l);
  l.date = "2028-02-01";
  assert.equal(x.publicCoverage(read(l), 2028).asOf, "2027-10-17");
  a.nation = "CAN";
  a.potential = 99;
  assert.deepEqual(ranks(l), before);
  assert.deepEqual(ranks(reload(l)), before);
  a.appearances.push([2027, "OHL", "London", days.map((d) => d + 10), [9, 0]]);
  assert.deepEqual(ranks(l), []);
  a.appearances.pop();
  l.date = "2027-10-15";
  assert.deepEqual(ranks(l), []);
});
