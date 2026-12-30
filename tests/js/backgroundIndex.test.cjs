const assert = require("node:assert/strict");
const test = require("node:test");
const root = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "backgroundIndex", "backgroundRounds", "storage", "art"].map(
        (n) => import(root + n + ".mts"),
      ),
    )),
  );
const teams = "team_id,name,league\n",
  players = "game_id,first_name,last_name,birth_date,position,league,team,legend,portrait_file\n";
const source = {
  teams: teams + "01,Riverbirds,OHL\n02,Mooncubs,OHL\n03,Riverbirds,SHL\n04,Cloudbank,SHL",
  players:
    players +
    "11,Ali,Sample,2008-01-02,LW,OHL,Riverbirds,0,people/one.png\n12,Sam,Example,2009-03-04,G,OHL,Mooncubs,0,\n13,Jo,Specimen,2001-01-02,C,SHL,Riverbirds,0,\n14,Hal,Fixture,1999-07-01,LD,SHL,Cloudbank,0,",
};
const count = (registry) =>
  registry.leagues.flatMap((w) => w.clubs.flatMap((c) => c.players)).length;
test("#161 the local index requires an unambiguous regular league, team, person and birthday", async () => {
  const x = await load();
  assert.deepEqual(x.backgroundIndex({}), { rejected: 0, leagues: [] });
  const clean = x.backgroundIndex(source);
  assert.equal(count(clean), 4);
  assert.equal(clean.leagues[0].clubs[0].players[0].id, "person/11");
  assert.equal(clean.leagues[1].clubs[0].id, "team/03");
  const person = clean.leagues[0].clubs[0].players[0];
  assert.equal(x.faceOf(x.artFrom(source), person), "people/one.png");
  assert.deepEqual(Object.keys(person).sort(), ["birth", "id", "name", "position"]);
  const bad = {
    ...source,
    players:
      source.players +
      "\n17,M,Skip,2007-02-29,C,OHL,Riverbirds,0,\n18,P,Skip,2008-07-01,ZZ,OHL,Mooncubs,0,\n19,A,Skip,2007-07-01,C,OHL,Cloudbank,0,\n20,B,Skip,2008-03-01,G,OHL,Riverbirds,1,\n21,R,Skip,2008-03-02,G,Champions Hockey League,Riverbirds,0,",
  };
  assert.deepEqual(x.backgroundIndex(bad), { ...clean, rejected: 3 });
  for (const conflict of [
    "11,Wrong,Identity,2008-02-02,RW,SHL,Cloudbank,0,",
    "21,Ali,Sample,2008-01-02,C,OHL,Mooncubs,0,",
  ]) {
    const index = x.backgroundIndex({ ...source, players: source.players + "\n" + conflict });
    assert.equal(count(index), 2);
    assert.equal(index.leagues[0].name, "SHL");
  }
  for (const conflict of ["05,Riverbirds,OHL", "01,Shadow,OHL"])
    assert.equal(count(x.backgroundIndex({ ...source, teams: source.teams + "\n" + conflict })), 2);
});
test("#161 opening, unsigned, pool and retired identities stay in the career and never join a second roster", async () => {
  const x = await load();
  const base = x.createLeague({
    ...x.defaultConfig(),
    seed: 161,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
  });
  const league = x.backgroundIndex(source).leagues[0],
    person = league.clubs[0].players[0];
  const p = x.roster(base, base.user)[0];
  for (const status of ["club", "minors", "rights", "pool", "free", "retired"]) {
    const p2 = {
      ...p,
      status,
      name: person.name,
      birth: person.birth,
      contract: ["club", "minors"].includes(status) ? p.contract : null,
    };
    const l = { ...base, players: { ...base.players, [p.id]: p2 } };
    const snapshot = JSON.stringify(l);
    const data = x.eligibleBackground(l, league);
    assert.equal(data.excluded, 1);
    assert.equal(data.clubs[0].players.length, 0);
    assert.ok(!x.backgroundSeason(l, data).stats.has(person.id));
    assert.equal(JSON.stringify(l), snapshot);
    assert.equal(league.clubs[0].players.length, 1);
  }
  const n = x.checkLeague(JSON.parse(JSON.stringify(base)));
  assert.deepEqual(x.backgroundSeason(n, league), x.backgroundSeason(base, league));
  const sameName = { ...p, name: person.name, birth: "1997-01-01" };
  assert.equal(x.eligibleBackground({ players: { a: sameName } }, league).excluded, 0);
});
