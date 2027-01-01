const test = require("node:test");
const assert = require("node:assert/strict");
const dir = "../../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...[
    "create",
    "cohorts",
    "world",
    "prospectBoard",
    "prospectRanks",
    "publicProspects",
    "scoutViews",
    "storage",
  ].map((n) => require(dir + n + ".mts")),
);
function career(real = false, seed = 2) {
  const a = x.createLeague({ ...x.defaultConfig(), seed, clubs: 8, playoffClubs: 4, games: 28 });
  if (real) {
    a.realCompetitions = true;
    a.config.nhlRules = true;
  }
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
  const l = career(false, 3);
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
test("College snapshot cannot leak into earlier dates or appear as a new season", () => {
  const l = career(true);
  l.date = "2026-12-30";
  assert.deepEqual(published(l), []);
  l.date = "2026-12-31";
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
