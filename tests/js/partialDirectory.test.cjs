const test = require("node:test");
const assert = require("node:assert/strict");
const load = (file) => require("../../src/renderer/sim/franchise/" + file + ".mts");
const { createLeague, defaultConfig } = load("create");
const { available, catalogue, seasonView } = load("hockeyWorld");
const { directory, options } = load("rosterDirectory");
const { clubNames } = load("realLeagues");
const { listingTarget, updateWatch } = load("worldWatch");
const { recruitment } = load("worldRecruit");
const { checkLeague } = load("storage");
const career = () => ({
  ...createLeague({ ...defaultConfig(), seed: 279, clubs: 8, playoffClubs: 4, games: 28 }),
  realCompetitions: true,
});
const source = (teams, players) => ({
  teams: "team_id,name,league,city\n" + teams.join("\n"),
  players: "game_id,team,league,first_name,last_name,birth_date,position\n" + players.join("\n"),
});
const open = (l, tables, name) =>
  directory(catalogue(l, { tables }), l).find((e) => e.name === name);

test("A single USHL source club retains eligible players and the legacy fallback schedule", () => {
  const l = career();
  const legacy = open(l, undefined, "USHL");
  const data = source(
    [["chi", "Chicago Steel", "USHL", "Chicago"]],
    [
      ["skater", "Chicago Steel", "USHL", "Example", "Junior", "2008-01-01", "C"],
      ["aged", "Chicago Steel", "USHL", "Example", "Graduate", "2001-01-01", "LW"],
    ],
  );
  l.database = { [legacy.id]: "full" };
  const current = open(l, data, "USHL");
  const chosen = options(available(l, { tables: data }), true).filter((e) => e.name === "USHL");
  assert.equal(chosen.length, 1);
  assert.equal(current.id, legacy.id);
  assert.deepEqual(
    current.teams.map((t) => t.id),
    legacy.teams.map((t) => t.id),
  );
  assert.equal(current.teams.length, 16);
  assert.equal(current.teams.find((t) => t.name === "Chicago Steel").city, "Chicago");
  const view = seasonView(l, current);
  const vacancies = view.people.filter((p) => p.id.startsWith("depth/"));
  assert.equal(view.people.length, 320);
  const oldDepth = seasonView(l, legacy).people.filter((p) => p.id.startsWith("depth/"));
  assert.equal(vacancies.length, oldDepth.length - 1);
  const retained = new Map(oldDepth.map((p) => [p.id, [p.name, p.birth, p.position, p.team]]));
  for (const p of vacancies)
    assert.deepEqual([p.name, p.birth, p.position, p.team], retained.get(p.id));
  assert.ok(vacancies.every((p) => p.name.endsWith("(fictional)")));
  assert.equal(view.total, 240);
  const player = view.people.find((p) => p.id === "person/skater");
  const followed = updateWatch(l, listingTarget(l, current, player), "add");
  const restored = checkLeague(JSON.parse(JSON.stringify(followed)));
  assert.equal(restored.worldWatch[0].id, player.id);
  assert.deepEqual(open(restored, data, "USHL"), current);

  l.database = { [legacy.id]: "results" };
  const results = open(l, data, "USHL");
  assert.ok(results.trimmed);
  assert.deepEqual(seasonView(l, results).fixtures, view.fixtures);
  assert.deepEqual(seasonView(l, results).people, []);
  assert.equal(open({ ...l, database: {} }, data, "USHL"), undefined);
});

test("A Mestis partial roster rejects ambiguous and unknown clubs without inferring clearance", () => {
  const l = career();
  const teams = [
    ["h", "Hermes", "Mestis"],
    ["k1", "K-Vantaa", "Mestis"],
    ["k2", "K Vantaa", "Mestis"],
    ["x", "Unknown Team", "Mestis"],
  ];
  const data = source(teams, [
    ["verified", "Hermes", "Mestis", "Example", "Veteran", "1995-08-08", "C"],
    ["ambiguous", "K-Vantaa", "Mestis", "Example", "Ambiguous", "1996-08-08", "C"],
    ["unknown", "Unknown Team", "Mestis", "Example", "Unknown", "1997-08-08", "C"],
  ]);
  for (const unofficialLeagues of [false, true]) {
    const mode = { ...l, unofficialLeagues };
    const entry = open(mode, data, "Mestis");
    assert.deepEqual(new Set(entry.teams.map((t) => t.name)), new Set(clubNames("Mestis")));
    const rows = seasonView(mode, entry).people.filter((p) => p.id.startsWith("person/"));
    assert.deepEqual(
      rows.map((p) => p.id),
      ["person/verified"],
    );
    assert.equal(recruitment(mode, entry, rows[0], data).ready, undefined);
    assert.match(recruitment(mode, entry, rows[0], data).reason, /transfer clearance/);
  }
  const blank = { ...l, unofficialLeagues: true, database: { mestis: "results" } };
  const entry = open(blank, source([], []), "Mestis");
  assert.ok(entry.trimmed);
  assert.equal(entry.teams.length, 9);
  assert.deepEqual(seasonView(blank, entry).people, []);
});

test("A complete USHL source continues to use the source league and club IDs", () => {
  const l = { ...career(), database: { ushl: "full" } };
  const names = clubNames("USHL");
  const data = source(
    names.map((name, i) => [i, name, "USHL"]),
    names.map((name, i) => [i, name, "USHL", "Example", "Player" + i, "2009-01-01", "C"]),
  );
  const entry = open(l, data, "USHL");
  assert.equal(entry.id, "ushl");
  for (const [i, name] of names.entries())
    assert.equal(entry.teams.find((team) => team.name === name).id, "team/" + i);
});

test("A linked partial USHL roster records its fixture and retains the existing NHL rights", () => {
  const { openCohorts } = load("cohorts");
  const { backgroundRecorder } = load("backgroundEvidence");
  const { prospectAssignments } = load("prospectDevelopment");
  const l = openCohorts(career());
  l.database = { "missing:USHL": "full" };
  l.date = l.season + "-10-07";
  const p = Object.values(l.players).find(
    (p) => p.status === "pool" && p.nation === "USA" && !p.real && p.birth.startsWith("2009"),
  );
  assert.ok(p);
  const owner = l.clubs[1].id;
  Object.assign(p, {
    status: "rights",
    clubId: owner,
    drafted: { year: l.season, clubId: owner, round: 2, overall: 34 },
  });
  const split = p.name.lastIndexOf(" ");
  const data = {
    teams: "team_id,name,league\nlink,Chicago Steel,USHL",
    players:
      "game_id,team,league,first_name,last_name,birth_date,position,career_id,career_player_id,career_season\n" +
      [
        "linked",
        "Chicago Steel",
        "USHL",
        p.name.slice(0, split),
        p.name.slice(split + 1),
        p.birth,
        p.position,
        l.id,
        p.id,
        l.season,
      ].join(","),
  };
  const assignment = prospectAssignments(l, data)(p);
  assert.equal(assignment.leagueId, "missing:USHL");
  assert.equal(assignment.club, "Chicago Steel");
  const observe = backgroundRecorder({ tables: data });
  observe(l);
  observe(l);
  const viewed = seasonView(l, open(l, data, "USHL")).people.filter((row) => row.p?.id === p.id);
  assert.equal(viewed.length, 1);
  assert.equal(viewed[0].line.gp, 1);
  assert.equal(viewed[0].p.clubId, owner);
  assert.equal(viewed[0].p.status, "rights");
  l.database["missing:USHL"] = "results";
  assert.equal(prospectAssignments(l, data)(p), null);
});

test("QMJHL partial and complete sources preserve the saved field and season eligibility", () => {
  const names = clubNames("QMJHL");
  for (const count of [1, 2, names.length]) {
    const clubs = names.slice(0, count);
    const data = source(
      clubs.map((name, i) => [i, name, "QMJHL"]),
      clubs.map((name, i) => [
        i,
        name,
        "QMJHL",
        "Example",
        "Player" + i,
        i ? "2008-02-01" : "2006-02-01",
        "LD",
      ]),
    );
    for (const unofficialLeagues of [false, true]) {
      const native = count === names.length || (unofficialLeagues && count >= 2);
      const id = native ? "qmjhl" : "missing:QMJHL";
      const l = { ...career(), unofficialLeagues, database: { [id]: "full" } };
      const entry = open(l, data, "QMJHL");
      assert.equal(entry.id, id);
      assert.equal(entry.teams.length, native ? count : names.length);
      assert.equal(entry.teams.find((t) => t.name === names[0]).id, native ? "team/0" : id + "/0");
      const listed = (e) =>
        e.field.clubs.flatMap((c) => c.players).filter((p) => p.id.startsWith("person/"));
      assert.equal(listed(entry).length, count);
      const player = seasonView(l, entry).people.find((r) => r.id === "person/0");
      assert.match(recruitment(l, entry, player, data).reason, /watchlist/);
      const restored = checkLeague(JSON.parse(JSON.stringify(l)));
      assert.deepEqual(open(restored, data, "QMJHL"), entry);
      const next = open({ ...restored, season: l.season + 1 }, data, "QMJHL");
      assert.deepEqual(
        listed(next),
        listed(entry).filter((p) => p.id !== player.id),
      );
    }
  }
});
