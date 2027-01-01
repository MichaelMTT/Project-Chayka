const test = require("node:test"),
  assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...["core", "create", "cohorts", "scouting", "specialities", "storage", "worldWatch"].map((n) =>
    require(f + n + ".mts"),
  ),
);
const fixture = (seed = 17) =>
  x.openCohorts(
    x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed }),
  );
const scouts = (l) => l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");
const next = (l) => {
  l.date = x.addDays(l.date, 1);
  x.scoutDay(l);
};
const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
test("One route per saved date, including after a priority change and reload", () => {
  let l = fixture(),
    [s] = scouts(l);
  l = x.assignScout(l, s.id, "Defence");
  next(l);
  const first = Object.keys(l.scouting.views);
  assert.equal(first.length, 12);
  assert.ok(x.covered(l, "Defence").some((p) => l.scouting.views[p.id]?.[s.id]));
  l = x.assignScout(reload(l), s.id, "Goalies");
  const before = JSON.stringify(l);
  x.scoutDay(l);
  assert.equal(JSON.stringify(l), before);
  next(l);
  assert.ok(x.covered(l, "Goalies").some((p) => l.scouting.views[p.id]?.[s.id]?.[0] === l.date));
  const old = fixture();
  delete old.scouting.lastRouteDate;
  const copy = reload(old);
  next(copy);
  assert.equal(copy.scouting.lastRouteDate, copy.date);
  copy.scouting.lastRouteDate = "2099-01-01";
  assert.throws(() => reload(copy), /route date/);
});
test("One-click watchlist dispatch respects manual work and records a dated NHL opinion", () => {
  let l = fixture();
  l.phase = "Regular season";
  l.date = "2027-01-02";
  const [a, b] = scouts(l);
  l = x.assignScout(l, a.id, "CAN");
  l = x.setScoutSecondOpinions(l, b.id);
  const pro = Object.values(l.players).find(
    (p) => p.clubId !== l.user && p.status === "club" && p.contract && p.position === "C",
  );
  l.stats[pro.id] = {
    season: l.season,
    playoffs: false,
    gp: 22,
    toi: 22000,
    g: 9,
    a: 14,
    sog: 90,
    fow: 100,
    fol: 90,
  };
  const t = x.proTarget(l, pro);
  l = x.updateWatch(l, t, "add");
  l = x.updateWatch(
    l,
    {
      career: false,
      league: "local-d1",
      club: l.user,
      team: "school",
      name: "Test Winger",
      position: "F",
      birth: "",
      id: "external",
      season: l.season,
    },
    "add",
  );
  assert.equal(x.planWatchRound(l).length, 1);
  l = x.assignWatchRound(l);
  assert.equal(x.findWatch(l, t).scout, scouts(l)[2].id);
  assert.equal(x.planWatchRound(l).length, 0);
  next(l);
  next(l);
  l = reload(l);
  next(l);
  assert.equal(x.findWatch(l, t).completed, l.date);
  assert.equal(l.scouting.proSamples[pro.id].date, l.date);
  assert.equal(Object.keys(l.scouting.knowledge).length, 33);
  l = x.assignWatchRound(l);
  next(l);
  next(l);
  next(l);
  assert.equal(l.worldWatch.find((w) => w.id === "external").completed, l.date);
  assert.ok(!l.players.external);
});
test("Good automatic coverage is competitive with targeted priorities across matched classes", () => {
  const errors = [0, 0, 0],
    visits = [0, 0, 0];
  for (const seed of [3, 17, 26, 42]) {
    const base = fixture(seed);
    const targets = x
      .prospects(base)
      .slice(0, 12)
      .map((p) => p.id);
    for (const i of [0, 1, 2]) {
      let l = structuredClone(base);
      for (const s of scouts(l)) s.rating = i === 2 ? 45 : 90;
      if (i === 1) {
        for (const id of targets) l = x.shortlist(l, id);
        for (const s of scouts(l).slice(0, 2)) l = x.assignScout(l, s.id, "Shortlist");
      }
      for (let d = 1; d <= 14; d++) next(l);
      for (const p of x.prospects(l)) {
        const report = x.report(l, p);
        assert.ok(report.watched);
        errors[i] += Math.abs((report.ceiling[0] + report.ceiling[1]) / 2 - p.potential);
        if (targets.includes(p.id)) visits[i] += report.known;
      }
    }
  }
  assert.ok(errors[0] > 0 && errors[0] < errors[2]);
  assert.ok(Math.abs(errors[0] - errors[1]) < errors[0] * 0.25);
  assert.ok(visits[1] > visits[0] && visits[1] < 2 * visits[0]);
});

test("Calendar advance uses one saved route a day and respects watch cancellation", async () => {
  const { advance } = await import(f + "season.mts");
  const { quickEngine } = await import("../../scripts/quick.mjs");
  let l = fixture();
  const target = x.proTarget(
    l,
    Object.values(l.players).find((p) => p.status === "club" && p.contract && p.clubId !== l.user),
  );
  l = x.assignWatchRound(x.updateWatch(l, target, "add"));
  l = (await advance(l, quickEngine, "day")).league;
  assert.equal(l.scouting.lastRouteDate, l.date);
  assert.equal(Object.keys(l.scouting.knowledge).length, 11);
  assert.equal(x.findWatch(l, target).visits, 1);
  l = reload(x.updateWatch(l, target, "stop"));
  for (let i = 0; i < 3; i++) l = (await advance(l, quickEngine, "day")).league;
  assert.equal(x.findWatch(l, target).completed, undefined);
  assert.equal(x.findWatch(l, target).scout, undefined);
  assert.equal(Object.keys(l.scouting.knowledge).length, 47);
  assert.equal(l.scouting.proSamples?.[target.id], undefined);
});
