const test = require("node:test");
const assert = require("node:assert/strict");
const load = (name) => require("../../src/renderer/sim/franchise/" + name + ".mts");
const { createLeague, defaultConfig } = load("create");
const { prospectWatch } = load("prospectWatch");
const { clubNames } = load("realLeagues");
const { worldLeagues } = load("worldClubs");
const { swedenU20 } = load("swedenU20");

const id = "cohort-2028-fictional";
const days = Array.from({ length: 30 }, (_, i) => 100 + i);
function fixture(realCompetitions = false) {
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 281 });
  Object.assign(l, {
    season: 2027,
    date: "2028-05-15",
    phase: "Playoffs",
    realCompetitions,
    players: {},
    world: { season: 2027, date: "2028-05-12", stats: {}, table: {} },
  });
  const prior = realCompetitions ? swedenU20 : worldLeagues[0].id;
  const current = realCompetitions ? "HockeyAllsvenskan" : prior;
  const teams = (name) => (realCompetitions ? clubNames(name) : worldLeagues[0].clubs);
  for (let i = 0; i < 17; i++) {
    const key = i ? "skater-" + i : id;
    const before = i ? 10 + i : 70;
    const after = i ? 15 + i : 75;
    const team = teams(current)[i % teams(current).length];
    l.players[key] = {
      id: key,
      name: "Example " + i,
      birth: "2010-06-05",
      position: "C",
      status: "pool",
      clubId: null,
      contract: null,
      drafted: null,
      career: [],
      appearances: [
        [2026, prior, teams(prior)[i % teams(prior).length], days.slice(), [before, 0]],
        [2027, current, team, days.slice(), [after, 0]],
      ],
    };
    l.world.stats[key] = { season: 2027, team, gp: days.length, g: after, a: 0 };
  }
  return l;
}

test("The first public rank and two sustained regular samples can qualify without any private input", () => {
  for (const realCompetitions of [false, true]) {
    const l = fixture(realCompetitions);
    const before = JSON.stringify(l);
    const spotlight = prospectWatch(l);
    assert.equal(spotlight.playerId, id);
    assert.equal(spotlight.draftYear, 2028);
    assert.equal(spotlight.asOf, l.date);
    assert.equal(spotlight.publicRank, 1);
    assert.ok(spotlight.through <= spotlight.asOf);
    assert.deepEqual(
      spotlight.evidence.map(({ season, games, points, percentile, peers }) => [
        season,
        games,
        points,
        percentile,
        peers,
      ]),
      [
        [2026, 30, 70, 100, 16],
        [2027, 30, 75, 100, 16],
      ],
    );
    assert.equal(JSON.stringify(l), before);
    assert.deepEqual(prospectWatch(JSON.parse(before)), spotlight);
    const { user } = l;
    l.user = l.clubs.find((c) => c.id !== user).id;
    const forbidden = () => {
      throw Error("Private input was accessed");
    };
    Object.defineProperties(l, {
      rng: { get: forbidden },
      scouting: { get: forbidden },
      deals: { get: forbidden },
    });
    for (const p of Object.values(l.players))
      Object.defineProperties(p, { ratings: { get: forbidden }, potential: { get: forbidden } });
    assert.deepEqual(prospectWatch(l), spotlight);
  }
});

test("Incomplete, sparse, mismatched, tournament-only and unverified evidence does not qualify", () => {
  const cases = {
    "a single season": (l, p) => p.appearances.shift(),
    "a weak prior season": (l, p) => (p.appearances[0][4] = [10, 0]),
    "league leader without the exceptional margin": (l, p) => (p.appearances[0][4] = [37, 0]),
    "too few games": (l, p) => (p.appearances[0][3] = days.slice(0, 23)),
    "an IIHF tournament instead of earlier league play": (l, p) => {
      p.appearances[0][1] = "IIHF World Junior Championship";
      p.appearances[0][2] = "Canada";
    },
    "a future game": (l, p) => (p.appearances[1][3][29] = 340),
    "too few same-age peers": (l) => {
      for (let i = 1; i <= 5; i++) l.players["skater-" + i].birth = "2006-06-05";
    },
    "all peers score zero": (l) => {
      for (let i = 1; i < 17; i++) {
        const key = "skater-" + i;
        for (const stint of l.players[key].appearances) stint[4] = [0, 0];
        l.world.stats[key].g = 0;
      }
    },
    "a different first-ranked prospect": (l) => (l.world.stats["skater-1"].g = 140),
    "a real player": (l, p) => (p.real = true),
    "an estimated birth": (l, p) => (p.estimatedBirth = true),
    "a nonpersistent player": (l, p) => {
      delete l.players[p.id];
      l.players["young-player"] = { ...p, id: "young-player" };
      l.world.stats["young-player"] = l.world.stats[id];
      delete l.world.stats[id];
    },
    "a top goalie": (l, p) => (p.position = "G"),
  };
  for (const [reason, patch] of Object.entries(cases)) {
    const l = fixture();
    patch(l, l.players[id]);
    assert.equal(prospectWatch(l), undefined, reason);
  }
});
