const test = require("node:test");
const assert = require("node:assert/strict");
const load = (n) => require("../../src/renderer/sim/franchise/" + n + ".mts");
const { createLeague, defaultConfig } = load("create"),
  { openCohorts } = load("cohorts"),
  { czechELJ, czechClubs } = load("czechELJ"),
  { missingLeagueId, clubNames } = load("realLeagues"),
  { backgroundRecorder } = load("backgroundEvidence"),
  { addDays } = load("core");
const { catalogue, seasonView, share } = load("hockeyWorld"),
  { directory } = load("rosterDirectory");
const { eligibleForGroup } = load("czechGroups");
const { pathFor } = load("domesticPath");
const { checkLeague } = load("storage");
const id = missingLeagueId(czechELJ),
  senior = "Extraliga ledniho hokeje";
function fresh(mode = "full") {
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
  l.date = "2027-09-03";
  l.season = 2027;
  l.database = { [id]: mode, [missingLeagueId(senior)]: "full" };
  return l;
}
function view(l) {
  const e = directory(catalogue(l), l).find((e) => e.name === czechELJ);
  return seasonView(l, e);
}
const reload = (l) => checkLeague(JSON.parse(JSON.stringify(l)));
function play(l, end) {
  const record = backgroundRecorder();
  while (l.date < end) {
    l.date = addDays(l.date, 1);
    record(l);
  }
}
test("ELJ group membership is resolved on game 45, with independent reset and carry standings", () => {
  const l = fresh("results");
  l.date = "2028-02-19";
  const early = view(l);
  assert.equal(early.groups, undefined);
  assert.equal(early.fixtures.length, 360);
  assert.equal(early.total, 408);
  play(l, "2028-02-20");
  const first = view(l);
  assert.equal(first.played, 360);
  const seeds = [
    [1, 6, 7, 12],
    [2, 5, 8, 11],
    [3, 4, 9, 10],
    [13, 14, 15, 16],
  ];
  for (const [i, rows] of first.groups.entries()) {
    assert.deepEqual(
      new Set(rows.map((r) => r.id)),
      new Set(seeds[i].map((n) => first.table[n - 1].id)),
    );
    assert.ok(rows.every((r) => r.gp === (i === 3 ? 45 : 0)));
  }
  assert.equal(first.fixtures.filter((g) => g.stage && !g.score).length, 48);
  assert.equal(l.eljHome["2028"].length, 8);
  const done = view({ ...reload(l), date: "2028-03-15" });
  assert.equal(done.played, 408);
  assert.equal(done.people.length, 0);
  assert.deepEqual(done.table, first.table);
  assert.equal(new Set(done.fixtures.map((g) => g.id)).size, 408);
  for (const [i, rows] of done.groups.entries()) {
    for (const row of rows) {
      const games = done.fixtures.filter(
        (g) => (i === 3 || g.stage) && [g.home, g.away].includes(row.id),
      );
      assert.equal(row.gp, i === 3 ? 51 : 6);
      assert.equal(games.length, row.gp);
      const points = games.reduce((n, g) => {
        const win = (g.home === row.id) === g.score[0] > g.score[1];
        return n + (g.finish === "OT" ? (win ? 2 : 1) : win ? 3 : 0);
      }, 0);
      assert.equal(row.pts, points);
      assert.equal(share(row), points / (3 * row.gp));
      for (const other of rows.filter((r) => r.id !== row.id))
        assert.equal(
          games.filter((g) => g.stage && g.home === row.id && g.away === other.id).length,
          1,
        );
    }
  }
  const next = view({ ...l, date: "2028-09-04", season: 2028 });
  for (const [i, team] of czechClubs.entries())
    assert.equal(
      next.fixtures.filter((g) => g.home === id + "/" + i).length,
      l.eljHome["2028"].includes(team) ? 23 : 22,
    );
});
test("ELJ requires 23 distinct first-phase club dates independent of senior cover and other seasons", () => {
  const team = "HC Sparta Praha",
    days = Array.from({ length: 22 }, (_, i) => 70 + i * 4);
  const p = {
    appearances: [
      [2027, czechELJ, team, days],
      [2027, senior, team, [180]],
      [2027, czechELJ, "HC Kometa Brno", [181]],
      [2026, czechELJ, team, [182]],
      [2027, czechELJ, team, [70, 240]],
    ],
  };
  assert.equal(eligibleForGroup(p, 2027, team), false);
  days.push(190);
  assert.equal(eligibleForGroup(p, 2027, team), true);
});
test("ELJ active skater keeps distinct junior and senior minutes through groups and reload", () => {
  const l = fresh(),
    key = "cohort-2028-76ouho";
  play(l, "2028-02-20");
  const first = view(l);
  const gp = first.people.find((r) => r.p?.id === key).line.gp;
  const saved = reload(l);
  play(saved, "2028-03-15");
  const done = view(saved),
    p = saved.players[key],
    line = done.people.find((r) => r.p === p).line;
  assert.equal(line.gp, gp + 6);
  assert.equal(done.played, 408);
  assert.equal(p.appearances.filter((a) => a[1] === senior)[0][3].length, 3);
  const days = p.appearances.flatMap((a) => a[3]);
  assert.equal(new Set(days).size, days.length);
  assert.deepEqual(reload(saved).players[key].appearances, p.appearances);
  assert.ok(!p.clubId && !p.contract && !p.drafted);
  const short = reload(l);
  short.players[key].appearances = short.players[key].appearances.slice(0, 2);
  play(short, "2028-03-15");
  assert.deepEqual(short.players[key].appearances, l.players[key].appearances.slice(0, 2));
});
test("only four verified associations can select a Czech senior skater", () => {
  const paths = czechClubs.map((t) => pathFor(czechELJ, t, 2026)).filter(Boolean);
  assert.deepEqual(
    paths.map((p) => p.junior.team),
    [czechClubs[3], czechClubs[6], czechClubs[7], czechClubs[12]],
  );
  for (const p of paths) assert.ok(clubNames(senior).includes(p.senior.team));
});
