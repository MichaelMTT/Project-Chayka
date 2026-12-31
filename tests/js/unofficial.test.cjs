const test = require("node:test"),
  assert = require("node:assert/strict");
const { unofficialIndex } = require("../../src/renderer/sim/franchise/unofficial.mts");
const {
  registry,
  eligibleBackground,
} = require("../../src/renderer/sim/franchise/backgroundIndex.mts");
const { backgroundSeason } = require("../../src/renderer/sim/franchise/backgroundRounds.mts");
const source = {
  teams:
    "team_id,name,league\n1,Canada,International\n2,USA,International\n3,Fake,HUT\n4,Fake,USHL",
  players:
    "game_id,team,league,first_name,last_name,birth_date,position\n1,Canada,International,Test,Player,2005-01-02,C",
};
test("unofficial event rows stay separate from career rights and normal competitions", () => {
  assert.deepEqual(registry(source).leagues, []);
  const { leagues } = unofficialIndex(source);
  assert.equal(leagues.length, 4);
  const cup = leagues.find((w) => w.name === "International");
  const l = {
    players: { x: { name: "Test Player", birth: "2005-01-02", status: "rights", clubId: "a" } },
  };
  assert.equal(eligibleBackground(l, cup).excluded, 1);
  assert.equal(l.players.x.clubId, "a");
  assert.equal(l.players.x.status, "rights");
  assert.deepEqual(registry(source).leagues, []);
});
test("directory fields produce season standings without fabricated players", () => {
  const l = { season: 2026, date: "2027-03-28", config: { seed: 42 } };
  for (const [name, n] of [
    ["NCAA", 62],
    ["USHL", 16],
    ["Mestis", 9],
  ]) {
    const w = unofficialIndex(source).leagues.find((w) => w.name === name);
    assert.equal(w.clubs.length, n);
    const result = backgroundSeason(l, w);
    assert.equal(result.stats.size, 0);
    assert(result.table.every((c) => c.gp === (name === "NCAA" ? 34 : 2 * (n - 1))));
    assert.deepEqual(result, backgroundSeason(JSON.parse(JSON.stringify(l)), w));
    assert.equal(
      w.clubs.some((c) => c.name === "Fake"),
      false,
    );
  }
});
