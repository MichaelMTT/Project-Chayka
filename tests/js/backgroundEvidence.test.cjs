const test = require("node:test");
const assert = require("node:assert/strict");
async function setup(real = true) {
  const f = "../../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "storage",
        "world",
        "backgroundEvidence",
        "managedAdvance",
        "rosterDirectory",
        "hockeyWorld",
        "draftEligibility",
        "realLeagues",
        "cohorts",
        "backgroundRounds",
        "appearances",
        "backgroundIndex",
      ].map((n) => import(f + n + ".mts")),
    )),
  );
  const l = x.openCohorts(
    x.createLeague({ ...x.defaultConfig(), seed: 11, clubs: 8, playoffClubs: 4, games: 28 }),
  );
  if (real) {
    l.realCompetitions = true;
    delete l.world;
  }
  return { x, l };
}
test("Linked Full careers file only dated appearances, including a return and a missed assignment", async () => {
  const { x, l } = await setup();
  const entry = x.options([], true).find((e) => e.name === "USHL");
  const dates = x.roundDates(l.season, entry.teams.length, 2 * (entry.teams.length - 1));
  const p = Object.values(l.players).find((p) => p.status === "pool" && p.position !== "G");
  p.birth = "2008-05-08";
  const [a, b] = entry.teams.map((t) => t.name);
  const assign = (team) => {
    p.worldOrigin = { id: "person/test", league: "USHL", team, date: l.date };
  };
  assign(a);
  l.database = { [entry.id]: "results" };
  l.date = dates[0];
  x.backgroundRecorder()(l);
  assert.equal(p.appearances, undefined);
  l.database = { [entry.id]: "full" };
  const observe = x.backgroundRecorder();
  const play = (i) => {
    l.date = dates[i];
    observe(l);
    observe(l);
  };
  play(1);
  assign(b);
  play(2);
  p.status = "minors";
  p.clubId = l.user;
  play(3);
  p.status = "pool";
  p.clubId = null;
  assign(a);
  play(4);
  assert.deepEqual(
    p.appearances?.map(([y, league, team, ds]) => [
      y,
      league,
      team,
      ds.map((d) => x.addDays(y + "-07-01", d)),
    ]),
    [1, 2, 4].map((i) => [l.season, "USHL", i === 2 ? b : a, [dates[i]]]),
  );
  const reload = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(reload.players[p.id].appearances, p.appearances);
  reload.players[p.id].appearances[0][3].push(0);
  assert.throws(() => x.checkLeague(reload), /appearance/);
});
test("Generated games keep played dates on calendar advance, save and repeated reads", async () => {
  const { x, l } = await setup(false);
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const next = (await x.managedAdvance(l, quickEngine, "month")).league;
  const players = Object.values(next.players).filter((p) => p.appearances);
  assert.ok(players.length > 10);
  for (const p of players)
    assert.equal(p.appearances.flatMap((s) => s[3]).length, next.world.stats[p.id].gp);
  const opened = x.checkLeague(JSON.parse(JSON.stringify(next)));
  for (const p of players) {
    const line = next.world.stats[p.id],
      row = p.appearances[0];
    assert.deepEqual(x.recordedLine(p, next.season, row[1], row[2], row[2]), line);
  }
  x.playWorld(opened);
  for (const p of players) assert.deepEqual(opened.players[p.id].appearances, p.appearances);
});

test("Never backdate an upgraded career from the current generated roster", async () => {
  const { x, l } = await setup(false);
  delete l.world;
  l.date = l.season + "-12-02";
  x.playWorld(l);
  assert.ok(Object.keys(l.world.stats).length > 0);
  for (const p of Object.values(l.players))
    for (const [y, , , days] of p.appearances ?? [])
      for (const d of days) assert.equal(x.addDays(y + "-07-01", d), l.date);
});

test("Supplied-mode calendar files Full evidence without changing results or private knowledge", async () => {
  const { x, l } = await setup();
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const next = (await x.managedAdvance(l, quickEngine, "month", x.backgroundRecorder())).league;
  const baseline = (await x.managedAdvance(l, quickEngine, "month")).league;
  const opened = x.checkLeague(JSON.parse(JSON.stringify(next)));
  const links = Object.values(opened.players).filter((p) => p.appearances);
  assert.ok(links.length > 10);
  for (const p of links) {
    assert.deepEqual(p.appearances, next.players[p.id].appearances);
    delete next.players[p.id].appearances;
  }
  assert.deepEqual(JSON.parse(JSON.stringify(next)), JSON.parse(JSON.stringify(baseline)));
});

test("A different linked league on an idle or Results-only day cannot alternate clubs", async () => {
  const { x, l } = await setup();
  const p = Object.values(l.players).find((p) => p.status === "pool");
  Object.assign(p, {
    real: true,
    position: "C",
    name: "Example Player",
    birth: "2008-05-08",
    worldOrigin: {
      id: "person/test",
      league: "USHL",
      team: x.clubNames("USHL")[0],
      date: "2026-09-01",
    },
  });
  const names = x.clubNames("WHL");
  const tables = {
    teams: ["team_id,name,league", ...names.map((t, i) => [i + 1, t, "WHL"].join(","))].join("\n"),
    players: [
      "game_id,first_name,last_name,birth_date,position,league,team,career_id,career_player_id,career_season",
      ...names.map((t, i) =>
        [
          i + 1,
          "Example",
          i ? "Skater" + String.fromCharCode(65 + i) : "Player",
          p.birth,
          "C",
          "WHL",
          t,
          ...(i ? ["", "", ""] : [l.id, p.id, l.season]),
        ].join(","),
      ),
    ].join("\n"),
  };
  const source = x.available(l, { tables }).find((e) => e.name === "WHL");
  assert.ok(source);
  const us = x.options([], true).find((e) => e.name === "USHL");
  const days = x.roundDates(l.season, us.teams.length, 2 * (us.teams.length - 1));
  const whl = x.roundDates(l.season, names.length, 2 * (names.length - 1));
  l.database = { [source.id]: "results", [us.id]: "full" };
  const observe = x.backgroundRecorder({ tables });
  l.date = days.find((date) => !whl.includes(date));
  assert.ok(l.date);
  observe(l);
  assert.equal(p.appearances, undefined);
  l.database[source.id] = "full";
  const both = x.backgroundRecorder({ tables });
  l.date = whl.find((date) => date > l.date && !days.includes(date));
  both(l);
  assert.equal(p.appearances, undefined);
  delete p.worldOrigin;
  l.date = whl.find((date) => date > l.date);
  both(l);
  assert.equal(p.appearances[0][1], "WHL");
  assert.equal(p.appearances[0][3].length, 1);
});

test("Simulated scoring follows the fixture club across a move, return, rollover and reload", async () => {
  const { x, l } = await setup();
  const p = Object.values(l.players).find((p) => p.status === "pool" && p.position !== "G");
  const entry = x.options([], true).find((e) => e.name === "USHL");
  l.database = { [entry.id]: "full" };
  p.birth = "2008-05-08";
  const [a, b] = entry.teams.map((t) => t.name);
  const dates = x.roundDates(l.season, entry.teams.length, 2 * (entry.teams.length - 1));
  const observe = x.backgroundRecorder(),
    expected = new Map();
  const entryNow = () => x.directory([entry], l).find((e) => e.name === "USHL");
  for (const [i, date] of dates.entries()) {
    l.date = date;
    const team = i < 10 || i >= 20 ? a : b;
    p.worldOrigin = { id: "person/test", league: "USHL", team, date };
    const field = entryNow().field;
    const one = x.backgroundSeason(l, x.eligibleBackground(l, field), true).stats.get(p.id);
    assert.ok(one);
    const t = expected.get(team) ?? [0, 0, 0];
    t[0] += one.gp;
    t[1] += one.g;
    t[2] += one.a;
    expected.set(team, t);
    observe(l);
    observe(l);
    const current = x.seasonView(l, entryNow()).people.find((r) => r.id === p.id).line;
    if (t[0]) assert.deepEqual([current.gp, current.g, current.a], t);
    else assert.equal(current, undefined);
  }
  assert.equal(p.appearances.length, 3);
  assert.ok([...expected.values()].some(([, g, a]) => g + a > 0));
  const restored = x.checkLeague(JSON.parse(JSON.stringify(l)));
  const q = restored.players[p.id];
  for (const [team, t] of expected) {
    const s = x.recordedLine(q, l.season, "USHL", team, team);
    assert.deepEqual([s.gp, s.g, s.a], t);
  }
  const before = structuredClone(q.appearances);
  restored.season++;
  restored.date = restored.season + "-10-07";
  observe(restored);
  assert.deepEqual(q.appearances.slice(0, 3), before);
  assert.equal(q.appearances[3]?.[0], restored.season);
  assert.equal(q.appearances[3][3].length, 1);
  assert.equal(x.recordedLine(q, restored.season, "USHL", b, b), undefined);
});

test("Old dates do not become scoreless games and damaged goalie totals are rejected", async () => {
  const { x, l } = await setup();
  const p = Object.values(l.players).find((p) => p.position === "G");
  l.date = "2026-11-01";
  p.appearances = [[2026, "WHL", "A", [100]]];
  x.appearance(p, 2026, l.date, "WHL", "A", [0, 0, 31, 2, 1]);
  assert.equal(p.appearances.length, 2);
  assert.deepEqual(x.recordedLine(p, 2026, "WHL", "A", "A"), {
    season: 2026,
    team: "A",
    gp: 1,
    g: 0,
    a: 0,
    sa: 31,
    ga: 2,
    w: 1,
  });
  const saved = x.checkLeague(JSON.parse(JSON.stringify(l)));
  saved.players[p.id].appearances[1][4][3] = 32;
  assert.throws(() => x.checkLeague(saved), /appearance/);
});
