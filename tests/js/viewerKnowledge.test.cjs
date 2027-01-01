const test = require("node:test"),
  assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const { rightsKnowledge: read, savedOpinion } = require(f + "viewerKnowledge.mts");
const { createLeague, defaultConfig } = require(f + "create.mts");
const { updateWatch, proTarget, scoutsFor } = require(f + "worldWatch.mts");
const { scoutDay } = require(f + "scouting.mts");
const { carryReports } = require(f + "cohorts.mts");
const { checkLeague } = require(f + "storage.mts");
function fixture() {
  const l = createLeague({
    ...defaultConfig(),
    seed: 53,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    floor: 0,
  });
  const p = Object.values(l.players).find((x) => x.status === "pool");
  p.status = "rights";
  p.clubId = l.clubs.find((c) => c.id !== l.user).id;
  p.drafted = { year: l.season, round: 1, overall: 7, clubId: p.clubId };
  return { l, p };
}
test("Unsigned prospects need observed evidence, even after acquiring their rights", () => {
  const { l, p } = fixture();
  const day = l.date;
  l.scouting.knowledge[p.id] = 90;
  const row = [day, day, 68, 83, 0, 1, 90, 90];
  const views = { "pro:test": row, future: ["2099-09-10", ...row.slice(1)] };
  l.scouting.views = { [p.id]: views };
  assert.equal(read(l, p).label, "?");
  p.clubId = l.user;
  assert.equal(read(l, p).label, "?");
  views.local = row;
  assert.equal(read(l, p).label, "C");
  row[5] = 2;
  assert.match(read(l, p).label, /^[0-9]+-[0-9]+$/);
  row[5] = 3;
  const saved = read(l, p);
  assert.equal(saved.label, "~68");
  assert.equal(saved.peak, "~83");
  for (const k of Object.keys(p.ratings)) p.ratings[k] = 99;
  p.potential = 99;
  assert.deepEqual(read(l, p), saved);
  l.date = Number(day.slice(0, 4)) + 1 + day.slice(4);
  assert.doesNotMatch(read(l, p).label, /^~/);
  p.firstDeal = { age: 19, season: l.season };
  assert.equal(read(l, p), null);
  delete p.firstDeal;
  p.status = "club";
  assert.equal(read(l, p), null);
});
test("A draft profile uses dated evidence instead of the preliminary board grade", () => {
  const l = createLeague({ ...defaultConfig(), seed: 337 });
  const p = Object.values(l.players).find((x) => x.status === "pool" && x.name === "Chase Brennan");
  assert.equal(p.status, "pool");
  l.scouting.knowledge[p.id] = 65;
  const day = l.date;
  const row = [day, day, 67, 82, 0, 1, 80, 65];
  l.scouting.views = { [p.id]: { "pro:test": row, future: ["2099-10-07", ...row.slice(1)] } };
  assert.equal(savedOpinion(l, p.id), undefined);
  for (const field of ["ratings", "potential"])
    Object.defineProperty(p, field, {
      get() {
        throw new Error("Read hidden prospect " + field);
      },
    });
  assert.equal(savedOpinion(l, p.id), undefined);
  l.scouting.views[p.id].scout = row;
  const observed = savedOpinion(l, p.id);
  assert.equal(observed.date, day);
  assert.equal(observed.coverage, 65);
  assert.deepEqual(observed.v.estimate, [67, 82]);
});

test("A scout's actual rights assignment survives camp and reload without extra looks", () => {
  let { l, p } = fixture();
  const scout = scoutsFor(l)[0];
  l = updateWatch(l, proTarget(l, p), "assign", scout.id);
  for (let i = 0; i < 3; i++) {
    l.date = l.season + "-10-0" + (i + 1);
    scoutDay(l);
    scoutDay(l);
  }
  assert.equal(l.worldWatch[0].completed, l.date);
  assert.equal(l.scouting.views[p.id][scout.id][5], 1);
  const observed = read(l, p);
  assert.match(observed.label, /^[A-E]$/);
  carryReports(l);
  const saved = checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(read(saved, saved.players[p.id]), observed);
});
