const test = require("node:test"),
  assert = require("node:assert/strict");
const load = (name) => require("../../src/renderer/sim/franchise/" + name + ".mts");
const { createLeague, defaultConfig } = load("create"),
  { catalogue, seasonView } = load("hockeyWorld"),
  { enterMarket, recruitment } = load("worldRecruit"),
  { canTalk } = load("market");
test("International release is unique and respects source blocks, database, window and existing rights", () => {
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 221, games: 28 });
  l.realCompetitions = true;
  l.unofficialLeagues = true;
  const t = {
    teams: "team_id,name,league\n1,Frölunda HC,SHL\n2,Rögle BK,SHL",
    players:
      "game_id,team,league,first_name,last_name,birth_date,position,contract_until\n910111,Frölunda HC,SHL,Example,Veteran,1995-08-08,C,\n910112,Rögle BK,SHL,Another,Player,1996-07-20,G,2028-07-01",
  };
  const e = catalogue(l, { tables: t }).find((e) => e.name === "SHL"),
    people = seasonView(l, e).people,
    r = people.find((p) => p.position === "C");
  assert.throws(
    () =>
      enterMarket(
        l,
        e,
        people.find((p) => p.position === "G"),
        t,
      ),
    /contract/,
  );
  assert.throws(() => enterMarket({ ...l, date: l.season + 1 + "-03-01" }, e, r, t), /window/);
  assert.throws(() => enterMarket({ ...l, database: {} }, e, r, t), /full league/);
  const { league, id } = enterMarket(l, e, r, t);
  assert(!l.players[id]);
  const p = league.players[id];
  assert.equal(p.worldOrigin.id, r.id);
  assert.deepEqual(p.worldOrigin.line, r.line);
  assert.throws(() => enterMarket(league, e, r, t), /career profile/);
  const refreshed = catalogue(league, { tables: t }).find((entry) => entry.id === e.id);
  assert(!seasonView(league, refreshed).people.some((person) => person.id === r.id));
  p.status = "rights";
  p.clubId = "other";
  delete p.worldOrigin;
  assert.equal(recruitment(league, e, r, t).player.id, id);
  assert.match(canTalk(league, p, l.user), /holds.*rights/);
  assert.throws(() => enterMarket(league, e, r, t));
});
test("Undrafted releases use the draft cohort, signing year and mandatory first terms", () => {
  const { pastDraft, worldEntry } = load("worldEntry");
  const { offerContract, offerLimit, talksWith } = load("market");
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 221, games: 28 });
  l.realCompetitions = true;
  l.unofficialLeagues = true;
  l.date = "2026-10-01";
  assert.equal(pastDraft("2004-12-31", 2026), true);
  assert.equal(pastDraft("2005-01-01", 2026), false);
  function release(birth, draft = "") {
    const tables = {
      teams: "team_id,name,league\n1,Frölunda HC,SHL\n2,Rögle BK,SHL",
      players:
        "game_id,team,league,first_name,last_name,birth_date,position,draft_year\n910111,Frölunda HC,SHL,Example,Junior," +
        birth +
        ",C," +
        draft +
        "\n910112,Rögle BK,SHL,Another,Player,1996-07-20,G,",
    };
    const e = catalogue(l, { tables }).find((e) => e.name === "SHL");
    return enterMarket(
      l,
      e,
      seasonView(l, e).people.find((p) => p.position === "C"),
      tables,
    );
  }
  assert.throws(() => release("2005-01-01"), /watchlist/);
  assert.throws(() => release("2003-05-01", "2021"), /draft history/);
  const { league, id } = release("2003-05-01"),
    p = league.players[id];
  for (const [birth, term] of [
    ["2004-09-16", 3],
    ["2004-09-15", 2],
    ["2002-09-16", 2],
    ["2002-09-15", 1],
    ["2001-09-15", 0],
  ]) {
    assert.equal(worldEntry({ ...p, birth }, l.date), term);
  }
  assert.equal(worldEntry(p, "2027-01-02"), 1);
  assert.equal(offerLimit(league, p), 1025000);
  const terms = talksWith(league, p).demand;
  assert.equal(terms.years, 2);
  for (const change of [
    { years: 3 },
    { salary: 1050000 },
    { twoWay: false },
    { minorSalary: 90000 },
  ]) {
    assert.throws(() => offerContract(league, id, { ...terms, ...change }));
  }
  const signed = offerContract(league, id, terms).league.players[id];
  assert.equal(signed.contract.entry, true);
  assert.equal(signed.contract.years, 2);
  assert.equal(signed.contract.minorSalary, 87500);
  assert.equal(signed.clubId, l.user);
  assert.equal(signed.status, "minors");
  assert.equal(signed.worldOrigin.id, p.worldOrigin.id);
  assert.equal(worldEntry(signed), 0);
});
