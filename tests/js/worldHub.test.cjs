const test = require("node:test");
const assert = require("node:assert/strict");
const {
  coverageLabel,
  upcoming,
  favoriteLeagues,
  toggleFavorite,
} = require("../../src/renderer/sim/ui/worldCoverage.mts");
const { createLeague, defaultConfig } = require("../../src/renderer/sim/franchise/create.mts");
const { catalogue, seasonView } = require("../../src/renderer/sim/franchise/hockeyWorld.mts");
const { playWorld } = require("../../src/renderer/sim/franchise/world.mts");
const { loaded } = require("../../src/renderer/sim/franchise/database.mts");
const career = () =>
  createLeague({ ...defaultConfig(), seed: 7, clubs: 8, playoffClubs: 4, games: 28 });
test("#271 standings-only games stop being upcoming as soon as the day is simulated", () => {
  const l = career();
  l.date = l.season + "-10-07";
  const league = catalogue(l).find((e) => e.kind === "generated");
  const game = seasonView(l, league).fixtures.find((g) => g.date === l.date);
  assert.ok(game);
  assert.ok(upcoming(l, league, game));
  playWorld(l);
  assert.equal(l.world.date, l.date);
  assert.equal(upcoming(l, league, game), false);
  assert.equal(game.score, undefined);
  const cup = catalogue(l).find((e) => e.kind === "cup");
  assert.equal(upcoming(l, cup, game), true);
  assert.equal(upcoming(l, cup, { ...game, score: [3, 1] }), false);
});
test("#271 display depth follows the catalogue without promoting directory entries", () => {
  const l = career();
  Object.assign(l, { realCompetitions: true, unofficialLeagues: true });
  const tables = {
    teams:
      "team_id,name,league,city\n1,Northern Lights,International,Kiruna\n2,Harbour Lynx,International,Town\n3,Stone Oaks,International,City",
    players:
      "game_id,team,league,first_name,last_name,birth_date,position\n1,Northern Lights,International,Nils,Marin,2004-01-02,C",
  };
  const list = catalogue(l, { tables });
  const e = list.find((e) => e.kind === "local" && e.name === "International");
  assert.ok(e);
  assert.ok(seasonView(l, e).fixtures.length);
  const before = JSON.stringify(l);
  const [trimmed] = loaded([e], { database: { [e.id]: "results" } });
  assert.equal(coverageLabel(e), "Full · simulated");
  assert.equal(coverageLabel(trimmed), "Results only");
  assert.equal(coverageLabel({ kind: "missing" }), "Directory only");
  assert.deepEqual(seasonView(l, e).fixtures, seasonView(l, trimmed).fixtures);
  assert.equal(seasonView(l, trimmed).people.length, 0);
  assert.equal(JSON.stringify(l), before);
});
test("#271 favorites tolerate broken or unavailable preferences", () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => "{",
        setItem: () => {
          throw Error("blocked");
        },
      },
    });
    assert.deepEqual(favoriteLeagues(), []);
    toggleFavorite("cup");
    assert.deepEqual(favoriteLeagues(), ["cup"]);
    assert.deepEqual(toggleFavorite("cup"), []);
  } finally {
    if (prior) Object.defineProperty(globalThis, "localStorage", prior);
    else delete globalThis.localStorage;
  }
});
