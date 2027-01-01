const test = require("node:test"),
  assert = require("node:assert/strict");
test("CHL dressing cap includes goalies and preserves the source field", () => {
  const { backgroundSeason } = require("../../src/renderer/sim/franchise/backgroundRounds.mts");
  const players = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    birth: i === 6 ? "1996-01-01" : "2006-12-31",
    position: i === 0 ? "G" : "C",
  }));
  const field = {
    id: "ohl",
    name: "OHL",
    clubs: [
      { id: "a", name: "One", players },
      { id: "b", name: "Two", players: [] },
    ],
  };
  for (const date of ["2026-10-07", "2027-04-15"]) {
    const { stats, table } = backgroundSeason({ season: 2026, date, config: { seed: 31 } }, field);
    assert(!stats.has("6"));
    assert.equal(stats.size, 6);
    assert.equal(
      [...stats.values()].reduce((n, r) => n + r.gp, 0),
      3 * table[0].gp,
    );
    assert.equal(players.length, 7);
  }
});
const load = (s) => require("../../src/renderer/sim/franchise/" + s + ".mts");
const { eligibility } = load("worldEligibility"),
  w = load("worldWatch"),
  { createLeague, defaultConfig } = load("create"),
  { seasonView, catalogue } = load("hockeyWorld"),
  { scoutDay } = load("scouting"),
  { addDays } = load("core");
const setup = () => {
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 221, games: 28 });
  l.realCompetitions = true;
  l.unofficialLeagues = true;
  const y = l.season;
  const tables = {
    teams: "team_id,name,league\n1,Chicago Steel,USHL\n2,Fargo Force,USHL",
    players:
      "game_id,team,league,first_name,last_name,birth_date,position\n1,Chicago Steel,USHL,Example,Junior," +
      (y - 20) +
      "-01-01,C\n2,Fargo Force,USHL,Age,Review," +
      (y - 30) +
      "-08-01,G",
  };
  const entry = () => catalogue(l, { tables }).find((e) => e.name === "USHL");
  return { l, entry, tables };
};
test("Aging out preserves the source row, history and career rights", () => {
  for (const name of ["OHL", "WHL", "QMJHL", "USHL"]) {
    for (const day of ["01-01", "12-31"]) {
      assert(!eligibility(name, "2006-" + day, 2026).hold);
      assert(eligibility(name, "2006-" + day, 2027).hold);
      assert(!eligibility(name, "2010-" + day, 2026).hold);
      assert(eligibility(name, "2011-" + day, 2026).hold);
    }
  }
  assert(eligibility("IIHF World Junior Championship", "2006-12-31", 2026).hold);
  assert(!eligibility("IIHF World Junior Championship", "2007-01-01", 2026).hold);
  assert(!eligibility("NCAA", "1996-01-01", 2026).hold);
  assert(!eligibility("SHL", "1996-01-01", 2026).hold);
  // Inside the conditional overage limit, but without a recorded exception.
  assert(eligibility("SM-sarja U20 (Finland)", "2005-12-31", 2026).hold);
  assert(!eligibility("SM-sarja U20 (Finland)", "2007-01-01", 2026).hold);
  assert(eligibility("MHL (Russia)", "2006-05-31", 2026).hold);
  assert(!eligibility("MHL (Russia)", "2006-06-01", 2026).hold);
  const { l, entry, tables } = setup(),
    copy = tables.players;
  const e = entry(),
    view = seasonView(l, e);
  assert.equal(view.ageHolds, 1);
  assert.equal(view.people.length, 1);
  const target = w.listingTarget(l, e, view.people[0]);
  const p = Object.values(l.players).find((p) => p.status === "pool");
  Object.assign(p, { status: "rights", clubId: l.user });
  l.season++;
  assert(!w.activeWatch(l, target));
  assert.equal(seasonView(l, entry()).people.length, 0);
  assert.equal(view.people.length, 1);
  assert.equal(tables.players, copy);
  assert.equal(p.clubId, l.user);
  assert.equal(p.status, "rights");
});
test("Full allows scouting, Results only hides the name, Off hides the field, no free signings", () => {
  const { l, entry } = setup(),
    e = entry(),
    r = seasonView(l, e).people[0];
  const t = w.listingTarget(l, e, r),
    s = w.scoutsFor(l)[0];
  const players = Object.keys(l.players).length;
  let n = w.updateWatch(l, t, "add");
  n = w.updateWatch(n, t, "assign", s.id);
  assert.equal(n.worldWatch.length, 1);
  assert.equal(w.findWatch(n, { ...t, birth: "2001-11-11" }), undefined);
  assert.equal(w.findWatch(n, { ...t, team: "different" }), n.worldWatch[0]);
  assert(!l.worldWatch);
  l.database = { [e.id]: "results" };
  assert.equal(seasonView(l, entry()).people.length, 0);
  assert.throws(() => w.updateWatch(l, t, "add"));
  l.database = {};
  assert.equal(entry(), undefined);
  n.database = { [e.id]: "results" };
  scoutDay(n);
  assert.equal(n.worldWatch[0].visits, 0);
  n.database = { [e.id]: "full" };
  for (let i = 0; i < 3; i++) {
    n.date = addDays(n.date, 1);
    scoutDay(n);
    assert.equal(n.worldWatch[0].visits, i + 1);
    assert(!w.visitWorld(n, s));
  }
  assert.equal(n.worldWatch[0].completed, n.date);
  assert.equal(n.news[0].kind, "Scouting");
  assert.equal(Object.keys(n.players).length, players);
  assert(!n.players[t.id]);
  assert(!n.scouting.list.includes(t.id));
  assert(w.validWatch(JSON.parse(JSON.stringify(n.worldWatch))));
  assert(!w.validWatch([{ ...t, visits: 99 }]));
  assert(!w.findWatch({ ...n, user: "another" }, { ...t, club: "another" }));
});
