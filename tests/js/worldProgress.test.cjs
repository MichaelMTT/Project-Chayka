const test = require("node:test");
const assert = require("node:assert/strict");
const load = () => import("../../src/renderer/sim/franchise/worldProgress.mts");
const clubs = () => import("../../src/renderer/sim/franchise/worldClubs.mts");
function fixture(team, position = "LD") {
  const line = { team, season: 2026, gp: 15, g: 5, a: 10 };
  const p = {
    id: "p",
    birth: "2008-10-02",
    position,
    status: "rights",
    world: [{ ...line, season: 2025, a: 1 }],
  };
  const l = { season: 2026, players: { p }, world: { stats: { p: line } } };
  return { l, p, line };
}

test("unsigned history joins live and archived lines, matching only saved peers of same age, group, season and league", async () => {
  const { worldProgress, seasonAge } = await load();
  const { worldLeagues: w } = await clubs();
  const { l, p, line } = fixture(w[0].clubs[0]);
  assert.equal(seasonAge(p, 2026), 17);
  for (const id of ["a", "b", "c", "older", "wing", "other", "short"]) {
    l.players[id] = { ...p, id, position: "RD" };
    l.world.stats[id] = { ...line, g: 0, a: 5 };
  }
  l.players.older.birth = "2008-10-01";
  l.players.wing.position = "LW";
  l.world.stats.other.team = w[1].clubs[0];
  l.world.stats.short.gp = 14;
  l.world.stats.c.gp = 30;
  const saved = JSON.stringify(l);
  const r = worldProgress(l, p);
  assert.equal(r.before.count, 5);
  assert.equal(r.before.rate, 0.4);
  assert.equal(r.after.count, 3);
  assert.equal(r.after.gap, 0.75);
  assert.equal(saved, JSON.stringify(l));
  delete l.players.a;
  assert.equal(worldProgress(l, p).after.gap, null);
});

test("prospect comparison checks consecutive seasons, known league and schedule length", async () => {
  const { worldProgress } = await load();
  const { worldLeagues: w } = await clubs();
  const { l, p, line } = fixture(w[1].clubs[0]);
  p.status = "pool";
  line.gp = 9;
  assert.equal(worldProgress(l, p).minGames, 9);
  line.gp = 8;
  assert.match(worldProgress(l, p).reason, /9 GP/);
  line.team = w[0].clubs[0];
  assert.match(worldProgress(l, p).reason, /league/);
  line.team = "Unknown";
  assert.match(worldProgress(l, p).reason, /league/);
  p.world[0].season--;
  assert.match(worldProgress(l, p).reason, /consecutive/);
  delete p.world;
  assert.match(worldProgress(l, p).reason, /consecutive/);
});

test("goalie trends require recorded goals against and shot exposure", async () => {
  const { worldProgress, observedRate } = await load();
  const { worldLeagues: w } = await clubs();
  const { l, p, line } = fixture(w[0].clubs[0], "G");
  Object.assign(p.world[0], { sa: 200, ga: 10 });
  line.sa = 150;
  assert.equal(observedRate(line, true), null);
  line.ga = 15;
  const r = worldProgress(l, p);
  assert.equal(r.before.rate, 0.95);
  assert.equal(r.after.rate, 0.9);
  line.sa = 149;
  assert.match(worldProgress(l, p).reason, /150 shots/);
  line.sa = 0;
  assert.equal(observedRate(line, true), null);
});

test("estimated birth dates and private grades cannot drive an age comparison", async () => {
  const { worldProgress } = await load();
  const { worldLeagues: w } = await clubs();
  const { l, p } = fixture(w[0].clubs[0]);
  for (const field of ["ratings", "potential", "abilities"])
    Object.defineProperty(p, field, {
      get() {
        throw Error("hidden rating read");
      },
    });
  assert.equal(worldProgress(l, p).after.gap, null);
  p.estimatedBirth = true;
  assert.match(worldProgress(l, p).reason, /birth/);
});

test("world rates reject invalid counts for skaters, goalies and peers", async () => {
  const { worldProgress, observedRate } = await load();
  const { worldLeagues: w } = await clubs();
  const { l, p, line } = fixture(w[0].clubs[0], "G");
  Object.assign(p.world[0], { sa: 200, ga: 10 });
  Object.assign(line, { sa: 160, ga: 15 });
  for (const changes of [{ ga: 15.5 }, { sa: 160.5 }, { gp: 15.5 }, { ga: 161 }]) {
    assert.equal(observedRate({ ...line, ...changes }, true), null);
  }
  for (const changes of [{ g: -1 }, { a: 0.5 }, { gp: Infinity }])
    assert.equal(observedRate({ ...line, ...changes }, false), null);
  l.players.q = { ...p, id: "q" };
  l.world.stats.q = { ...line, ga: 15.5 };
  assert.equal(worldProgress(l, p).after.count, 0);
  l.world.stats.q.ga = 15;
  assert.equal(worldProgress(l, p).after.count, 1);
});
test("a future world line cannot enter a saved comparison before camp rollover", async () => {
  const { worldProgress } = await load();
  const { worldLeagues: w } = await clubs();
  const mod = (n) => require("../../src/renderer/sim/franchise/" + n + ".mts");
  const { createLeague, defaultConfig } = mod("create");
  const l = createLeague({ ...defaultConfig(), seed: 274, clubs: 8, games: 28, playoffClubs: 4 });
  l.date = "2027-01-10";
  const p = mod("core")
    .roster(l, l.user)
    .find((q) => q.position === "G");
  const line = { team: w[0].clubs[0], gp: 20, g: 0, a: 0, sa: 160, ga: 15, season: 2026 };
  p.world = [line];
  l.world = { season: 2026, date: l.date, stats: { [p.id]: { ...line, season: 2027 } }, table: {} };
  const saved = mod("storage").checkLeague(mod("upgrade").upgrade(JSON.parse(JSON.stringify(l))));
  const read = () => worldProgress(saved, saved.players[p.id]);
  assert.ok(read().reason);
  saved.season = saved.world.season = 2027;
  saved.date = saved.world.date = "2027-12-15";
  assert.equal(read().after.rate, 145 / 160);
  saved.season = 2028;
  saved.date = "2028-09-20";
  mod("world").playWorld(saved);
  assert.equal(read().after.rate, 145 / 160);
});
