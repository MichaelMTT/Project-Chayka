const test = require("node:test"),
  assert = require("node:assert/strict");
const { D1, D3 } = require("../../src/renderer/sim/franchise/collegeData.mts");
const { directory, options } = require("../../src/renderer/sim/franchise/rosterDirectory.mts");
const { activeWatch, validWatch } = require("../../src/renderer/sim/franchise/worldWatch.mts");
const l = { season: 2026, user: "a", players: {}, database: {} };
test("Built-in school and player directory available without an art folder", () => {
  const rows = [...D1, ...D3];
  assert.equal(new Set(rows.map((x) => x.key)).size, 4583);
  assert.deepEqual(
    directory([], l).map((e) => [
      e.name,
      e.teams.length,
      e.teams.reduce((s, t) => s + t.players, 0),
    ]),
    [
      ["NCAA", 62, 1716],
      ["NCAA D3", 99, 2867],
    ],
  );
  assert.equal(rows.filter((x) => x.birth || x.unsignedId || x.rights).length, 6);
  assert.equal(rows.filter((x) => x.rights).length, 4);
  assert.equal(D1.find((x) => x.name === "Caleb Malhotra").rights.club, "VAN");
  assert.ok(D3.every((x) => !x.rights && !x.birth));
  for (const row of rows) assert.ok(!/https?:|avatar|headshot|api_key/i.test(JSON.stringify(row)));
});
test("Opening rights resolve to exactly one D1 listing and school per NHL identity", () => {
  const { openingCollege } = require("../../src/renderer/sim/franchise/collegeOpening.mts");
  for (const pick of openingCollege()) {
    const rows = D1.filter((row) => row.unsignedId === pick.unsignedId);
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.equal(row.key, pick.key);
    assert.equal(row.school, pick.school);
    assert.equal(row.name, pick.name);
    assert.equal(row.birth, pick.birth);
    assert.deepEqual(row.rights, pick.rights);
  }
});
test("Both divisions support scouting without an inferred birthday or draft status", () => {
  for (const [league, rows] of [
    ["local-d1", D1],
    ["local-d3", D3],
  ]) {
    const row = rows.find((x) => !x.birth);
    const w = {
      id: row.key,
      position: row.position,
      name: row.name,
      birth: "",
      league,
      team: String(row.school),
      club: l.user,
      season: l.season,
      career: false,
    };
    assert.ok(validWatch([w]));
    assert.ok(activeWatch(l, w));
  }
});
test("Regular competition depth is stable, distinct and never replaces a listed player", () => {
  const real = { id: "person/a", name: "Existing skater", birth: "2003-03-01", position: "C" };
  const e = {
    name: "Mestis",
    country: "FIN",
    id: "test",
    teams: [{ id: "a" }, { id: "b" }],
    field: {
      name: "Mestis",
      clubs: [
        { id: "a", name: "Hermes", players: [real] },
        { id: "b", name: "IPK", players: [] },
      ],
    },
  };
  const input = [e, { name: "IIHF World Championship", tournament: true }, { name: "NCAA" }];
  const first = directory(input, l);
  assert.equal(first.length, 3);
  assert.deepEqual(first[0], directory(input, l)[0]);
  const all = first[0].field.clubs.flatMap((c) => c.players);
  assert.equal(all.length, 40);
  assert.equal(new Set(all.map((x) => x.id)).size, 40);
  assert.equal(all[0], real);
  assert.ok(all.slice(1).every((x) => x.name.endsWith("(fictional)")));
  assert.equal(e.field.clubs[1].players.length, 0);
});

test("Missing registered club sets are playable as fictional depth, with preset exclusions respected", () => {
  const { missing } = require("../../src/renderer/sim/franchise/hockeyWorld.mts");
  const opts = options([], true);
  for (const [name, size] of [
    ["Mestis", 9],
    ["USHL", 16],
  ]) {
    const item = missing(name);
    assert.equal(opts.find((e) => e.name === name).teams.length, size);
    assert.ok(!directory([item], l).some((e) => e.name === name));
    const entry = directory([item], { ...l, database: undefined })[0];
    assert.equal(entry.field.clubs.flatMap((c) => c.players).length, size * 20);
    assert.ok(entry.teams.every((t) => t.players === 20));
  }
});

test("A validated USHL link replaces inferred placement without duplicating career rights", () => {
  const load = (name) => require("../../src/renderer/sim/franchise/" + name + ".mts");
  const { catalogue, seasonView } = load("hockeyWorld");
  const { createLeague, defaultConfig } = load("create");
  const { openCohorts } = load("cohorts");
  const { destination } = load("draftEligibility");
  const { clubNames } = load("realLeagues");
  const { canTalk } = load("market");
  const { checkLeague } = load("storage");
  const career = openCohorts({
    ...createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 27953 }),
    realCompetitions: true,
  });
  career.date = "2026-10-07";
  const p = Object.values(career.players).find(
    (p) => p.status === "pool" && p.nation === "USA" && !p.real && p.birth.startsWith("2009"),
  );
  assert.ok(p);
  const [, owner] = career.clubs;
  Object.assign(p, {
    status: "rights",
    clubId: owner.id,
    drafted: { year: 2026, clubId: owner.id, round: 2, overall: 34 },
  });
  const clubs = clubNames("USHL");
  const fallback = destination(career, p).team;
  const destinationTeam = clubs.find((club) => club !== fallback);
  const source = {
    teams:
      "team_id,name,league\n" + clubs.map((club, i) => [i + 1, club, "USHL"].join(",")).join("\n"),
    players:
      "game_id,first_name,last_name,birth_date,position,league,team,career_id,career_player_id,career_season\n" +
      clubs
        .map((club, i) =>
          club === destinationTeam
            ? [
                "fixture279",
                ...p.name.split(" "),
                p.birth,
                p.position,
                "USHL",
                club,
                career.id,
                p.id,
                career.season,
              ].join(",")
            : [
                "league" + i,
                "Sample",
                "Skater" + i,
                "2009-02-02",
                "RW",
                "USHL",
                club,
                "",
                "",
                "",
              ].join(","),
        )
        .join("\n"),
  };
  function listing(l) {
    const entries = directory(catalogue(l, { tables: source }), l);
    const ushl = entries.find((e) => e.name === "USHL");
    if (!ushl || ushl.trimmed) return [];
    return seasonView(l, ushl)
      .people.filter((row) => row.p?.id === p.id)
      .map((row) => [ushl.teams.find((club) => club.id === row.team).name, row.p.id, row.p.clubId]);
  }
  const before = JSON.stringify(career);
  const match = [[destinationTeam, p.id, owner.id]];
  assert.deepEqual(listing(career), match);
  assert.deepEqual(listing(checkLeague(JSON.parse(before))), match);
  assert.deepEqual(listing({ ...career, unofficialLeagues: true }), match);
  assert.equal(JSON.stringify(career), before);
  assert.match(canTalk(career, p, career.user), /Another club holds/);
  assert.deepEqual(listing({ ...career, database: { ushl: "results" } }), []);
  const later = checkLeague(JSON.parse(before));
  later.season++;
  later.date = "2027-10-07";
  assert.deepEqual(listing(later), [[fallback, p.id, owner.id]]);
  const ohlClubs = clubNames("OHL");
  const otherTeams = {
    teams:
      "team_id,name,league\n" +
      ohlClubs.map((club, i) => [i + 101, club, "OHL"].join(",")).join("\n"),
    players:
      source.players.split("\n")[0] +
      "\n" +
      ohlClubs
        .map((club, i) =>
          i === 0
            ? [
                "fixture279second",
                ...p.name.split(" "),
                p.birth,
                p.position,
                "OHL",
                club,
                career.id,
                p.id,
                career.season,
              ].join(",")
            : [
                "otherleague" + i,
                "Second",
                "Skater" + i,
                "2009-02-02",
                "RW",
                "OHL",
                club,
                "",
                "",
                "",
              ].join(","),
        )
        .join("\n"),
  };
  const ushl = catalogue(career, { tables: source }).find((e) => e.name === "USHL");
  const ohl = catalogue(career, { tables: otherTeams }).find((e) => e.name === "OHL");
  const conflicting = directory([ohl, ushl], career).filter((entry) => entry.field);
  assert.deepEqual(
    conflicting.flatMap((entry) =>
      seasonView(career, entry)
        .people.filter((row) => row.p?.id === p.id)
        .map((row) => [
          entry.name,
          entry.teams.find((club) => club.id === row.team).name,
          row.p.clubId,
        ]),
    ),
    [["USHL", fallback, owner.id]],
  );

  p.worldOrigin = {
    id: "fixture/persisted-origin",
    league: "USHL",
    team: fallback,
    date: career.date,
  };
  assert.deepEqual(listing(career), [[fallback, p.id, owner.id]]);
});
