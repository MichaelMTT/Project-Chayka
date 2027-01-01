const test = require("node:test");
const assert = require("node:assert/strict");
const load = (n) => require("../../src/renderer/sim/franchise/" + n + ".mts");
const { createLeague, defaultConfig } = load("create");
const { openCohorts } = load("cohorts");
const { catalogue, seasonView, available } = load("hockeyWorld");
const { directory, options } = load("rosterDirectory");
const { swedenU20, swedenField } = load("swedenU20");
const { clubNames, missingLeagueId } = load("realLeagues");
const { gamesIn, preset } = load("database");
const { eligibility } = load("worldEligibility");
const { destination, eligibilityFor } = load("draftEligibility");
const { checkLeague } = load("storage");
const { listingTarget, updateWatch, scoutsFor, visitWorld, activeWatch } = load("worldWatch");
const { recruitment } = load("worldRecruit");
const id = missingLeagueId(swedenU20);
const fresh = () =>
  openCohorts({
    ...createLeague({ ...defaultConfig(), seed: 27953, clubs: 8, playoffClubs: 4, games: 28 }),
    realCompetitions: true,
  });
const open = (l, data = {}) => directory(catalogue(l, data), l).filter((e) => e.name === swedenU20);
const reload = (l) => checkLeague(JSON.parse(JSON.stringify(l)));

test("Swedish U20 works without a pack and respects existing saves and database depth", () => {
  const l = fresh(),
    list = options(available(l), true),
    choice = list.find((e) => e.id === id);
  assert.equal(choice.group, "Junior");
  assert.equal(choice.country, "SWE");
  assert.equal(gamesIn(choice), 528);
  assert.equal(preset(list, "Small")[id], "full");
  assert.deepEqual(open({ ...l, database: { shl: "full" } }), []);
  const full = { ...l, database: { [id]: "full" } };
  const [e] = open(full),
    view = seasonView(full, e);
  assert.equal(e.teams.length, 24);
  assert.equal(view.people.length, 480);
  assert.equal(new Set(view.people.map((p) => p.id)).size, 480);
  const results = { ...l, database: { [id]: "results" } };
  const filtered = seasonView(results, open(results)[0]);
  assert.deepEqual(filtered.people, []);
  assert.deepEqual(filtered.fixtures, view.fixtures);
  const depth = view.people.find((r) => r.id.startsWith("depth/") && r.birth.startsWith("2007"));
  assert.match(depth.name, /\(fictional\)$/);
  assert.match(recruitment(full, e, depth, {}).reason, /no verified registration/);
  const scout = scoutsFor(full)[0],
    watch = updateWatch(full, listingTarget(full, e, depth), "assign", scout.id);
  for (let n = 1; n <= 3; n++) {
    watch.date = "2026-10-0" + n;
    assert.equal(visitWorld(watch, scout), true);
  }
  const restored = reload(watch);
  assert.equal(restored.worldWatch[0].completed, watch.date);
  assert.equal(restored.players[depth.id], undefined);
  assert.equal(activeWatch({ ...restored, season: 2027 }, restored.worldWatch[0]), false);
});

test("A complete local Swedish directory keeps edition and club IDs, rejecting conflicting fields", () => {
  const l = { ...fresh(), unofficialLeagues: true, sportsEdition: "edition" };
  const provider = {
    id: "apisports-97",
    name: "SuperElit U20 (Sweden)",
    clubs: clubNames(swedenU20).map((name, i) => ({
      name: name === "Frölunda HC U20" ? "Frölunda U20" : name,
      id: "demo-" + i,
      players: [],
    })),
  };
  const data = {
    tables: { teams: "", players: "" },
    sports: { edition: "edition", fields: [provider], games: {}, images: {} },
  };
  const full = { ...l, database: { [provider.id]: "full" } };
  const list = open(full, data);
  assert.equal(list.length, 1);
  const e = list[0];
  assert.equal(e.id, provider.id);
  assert.deepEqual(
    e.teams.map((c) => c.id),
    provider.clubs.map((c) => c.id),
  );
  assert.equal(e.teams.find((c) => c.art === "Frölunda U20").name, "Frölunda HC U20");
  assert.equal(provider.name, "SuperElit U20 (Sweden)");
  assert.equal(seasonView(full, e).people.length, 480);
  const mode = { ...l, database: { [provider.id]: "results" } };
  assert.equal(seasonView(mode, open(mode, data)[0]).people.length, 0);
  assert.equal(open({ ...full, sportsEdition: "other" }, data).length, 0);
  for (const broken of [
    provider.clubs.slice(1),
    provider.clubs.map((c, i) => (i ? c : { ...c, name: provider.clubs[1].name })),
    provider.clubs.map((c, i) => (i ? c : { ...c, players: [{ id: "x" }] })),
  ]) {
    const field = { ...provider, clubs: broken };
    assert.equal(swedenField(field), field);
  }
});

test("Three ordinary birth cohorts turn over without rewriting survivors or creating rights", () => {
  const l = { ...fresh(), players: {}, database: { [id]: "full" } };
  let prior = [];
  for (let season = 2026; season < 2031; season++) {
    const current = { ...l, season, date: season + "-12-20" };
    const players = open(current)[0].field.clubs.flatMap((c) => c.players);
    assert.equal(players.length, 480);
    for (const p of players) {
      const age = season - Number(p.birth.slice(0, 4));
      assert.ok(age >= 17 && age <= 19);
      assert.ok(!p.link);
    }
    if (prior.length) {
      const stable = prior.filter((p) => season - Number(p.birth.slice(0, 4)) <= 19);
      assert.ok(stable.length > 0 && stable.length < 480);
      assert.deepEqual(
        players.filter((p) => prior.some((q) => q.id === p.id)),
        stable,
      );
    }
    prior = players;
    for (const age of [16, 20, 21])
      assert.ok(eligibility(swedenU20, season - age + "-06-01", season).hold);
  }
});

test("A Swedish career junior reaches the preexisting senior route once under the same ID", () => {
  const l = fresh();
  const p = Object.values(l.players).find((q) => destination(l, q)?.league === swedenU20);
  assert.ok(p && !p.real && !p.contract);
  const status = p.status,
    year = l.season + 1,
    before = eligibilityFor(l, p, year);
  const junior = seasonView(l, open(l)[0]).people.filter((r) => r.p?.id === p.id);
  assert.equal(junior.length, 1);
  assert.equal(eligibilityFor(l, p, year), before);
  const later = { ...reload(l), season: 2028, date: "2028-10-12" };
  const resident = later.players[p.id];
  assert.equal(resident.status, status);
  assert.equal(destination(later, resident).league, "HockeyAllsvenskan");
  const teams = directory(catalogue(later), later).flatMap(
    (e) =>
      e.field?.clubs.flatMap((c) =>
        c.players.filter((r) => r.link?.player === p.id).map(() => e.name),
      ) ?? [],
  );
  assert.deepEqual(teams, ["HockeyAllsvenskan"]);
  assert.equal(destination(l, { ...p, real: true }), undefined);
  assert.equal(destination(l, { ...p, estimatedBirth: true }), undefined);
});

test("A returning depth player needs a new review each season", () => {
  const l = { ...fresh(), database: { [id]: "full" } };
  const entry = open(l)[0];
  const player = seasonView(l, entry).people.find(
    (r) => r.id.startsWith("depth/") && r.birth.startsWith("2009"),
  );
  const scout = scoutsFor(l)[0];
  const watched = updateWatch(l, listingTarget(l, entry, player), "assign", scout.id);
  for (let n = 1; n <= 3; n++) {
    watched.date = "2026-10-0" + n;
    visitWorld(watched, scout);
  }
  const later = { ...reload(watched), season: 2027, date: "2027-10-01" };
  const returning = open(later)[0];
  const row = seasonView(later, returning).people.find((r) => r.id === player.id);
  const target = listingTarget(later, returning, row);
  const { findWatch } = load("worldWatch");
  assert.equal(findWatch(later, target), undefined);
  const assigned = updateWatch(later, target, "assign", scout.id);
  assert.equal(assigned.worldWatch.length, 2);
  assert.equal(assigned.worldWatch[0].completed, "2026-10-03");
  assert.equal(findWatch(assigned, target).visits, 0);
});
