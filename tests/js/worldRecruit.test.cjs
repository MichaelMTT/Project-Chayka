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
