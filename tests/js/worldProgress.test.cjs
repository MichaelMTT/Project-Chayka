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
  const l = { players: { p }, world: { stats: { p: line } } };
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
