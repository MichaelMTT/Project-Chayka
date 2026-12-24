const test = require("node:test");
const assert = require("node:assert/strict");
const side = (goals, extra = {}) => ({
  goals, overtime: 0, shots: 30, shotPeriods: [10, 10, 10], faceoffs: 30, ppGoals: 0, ppChances: 0,
  shGoals: 0, emptyNet: 0, pim: 4, shootout: 0, goalie: 1, ...extra,
});
const game = (day, home, away, finish = "REG", teams = [1, 2]) => ({
  day: "2026-10-" + day, teams, preseason: false,
  result: {
    home: home.goals.reduce((a, b) => a + b, 0) + home.overtime + Number(finish === "SO" && home.shootout > away.shootout),
    away: away.goals.reduce((a, b) => a + b, 0) + away.overtime + Number(finish === "SO" && away.shootout > home.shootout),
    finish, box: { home, away, attempts: 0, winner: null, stars: [] },
  },
});
const league = (games, players = []) => ({
  slot: "A", players, teams: { 1: "Ottawa Senators", 2: "Boston Bruins" }, controlledTeam: 1,
  overview: { year: 2026, simulationDate: "2026-10-30", affiliate: null, season: { games, records: [{ team: 1 }, { team: 2 }] } },
});

test("club rates sum box scores and leave out a shootout award", async () => {
  const { clubRates } = await import("../../src/renderer/models/boxScore.mts");
  const games = [
    game("01", side([1, 0, 1], { ppGoals: 1, ppChances: 4, faceoffs: 20 }), side([0, 1, 0], { ppGoals: 1, ppChances: 5 })),
    game("02", side([1, 1, 0], { shootout: 0, shots: 20 }), side([1, 0, 1], { shootout: 1 }), "SO", [2, 1]),
  ];
  const r = clubRates(games, 1);
  assert.deepEqual([r.gp, r.gf, r.ga, r.shots, r.against], [2, 2, 1.5, 30, 25]);
  assert.deepEqual([r.pp, r.pk, r.faceoffs], [0.25, 0.8, 50 / 110]);
  assert.equal(clubRates([], 1).pp, null);
});

test("ranks count better clubs and flip where low is good", async () => {
  const { rankedRates, ordinal } = await import("../../src/renderer/models/boxScore.mts");
  const { place } = rankedRates(league([game("01", side([1, 1, 1]), side([1, 0, 0]))]), false);
  assert.deepEqual([place(1, "gf"), place(2, "gf"), place(1, "ga"), place(2, "ga")], [1, 2, 1, 2]);
  assert.equal(place(9, "gf"), null);
  assert.deepEqual([1, 2, 3, 4, 11, 22, 32].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "22nd", "32nd"]);
});

const skater = (playerId, gp, goals, shots) => ({
  playerId, stats: [{ year: 2026, league: 0, team: 1, game_type: 0, goalie: false, values: { gp, goals, assists: 0, points: goals, shots } }],
});
test("a skater box needs exactly one new game whose totals add up", async () => {
  const { skaterBox } = await import("../../src/renderer/models/boxScore.mts");
  const old = game("01", side([0, 0, 0]), side([1, 0, 0])), fresh = game("03", side([1, 1, 0], { shots: 5 }), side([0, 0, 0]));
  const before = league([old], [skater(7, 1, 0, 2), skater(8, 1, 0, 1)]);
  const now = league([old, fresh], [skater(7, 2, 2, 5), skater(8, 1, 0, 1), skater(9, 1, 0, 2)]);
  const lines = skaterBox(now, before, fresh, 1);
  assert.deepEqual(lines.map((l) => [l.player.playerId, l.goals, l.shots]), [[7, 2, 3], [9, 0, 2]]);
  assert.equal(skaterBox(now, undefined, fresh, 1), null);
  assert.equal(skaterBox(now, before, old, 1), null);
  assert.equal(skaterBox(now, { ...before, slot: "B" }, fresh, 1), null);
  const wrong = league([old, fresh], [skater(7, 2, 1, 5), skater(9, 1, 0, 2)]);
  assert.equal(skaterBox(wrong, before, fresh, 1), null);
  const twice = league([old, fresh, game("05", side([0, 0, 0]), side([0, 0, 1]))], now.players);
  assert.equal(skaterBox(twice, before, fresh, 1), null);
});

test("clubs are grouped by league and division", async () => {
  const { clubGroups, clubLeagues } = await import("../../src/renderer/models/leagueMap.mts");
  const d = league([]);
  d.teams = { ...d.teams, 40: "Belleville Senators", 73: "London Knights", "-1": "Unassigned" };
  d.overview.affiliate = 40;
  assert.deepEqual(clubGroups(d, "NHL"), [{ name: "Atlantic", clubs: [2, 1] }]);
  assert.deepEqual(clubGroups(d, "AHL"), [{ name: "", clubs: [40] }]);
  assert.equal(clubLeagues(d).get(73), "OHL");
  assert.equal(clubLeagues(d).has(-1), false);
});

test("every NHL club has its own sweater and others keep a stable one", async () => {
  const { kitFor, drawnClubs } = await import("../../src/renderer/models/jerseyKits.mts");
  const { clubNamed } = await import("../../src/renderer/models/nhlClubs.mts");
  assert.equal(new Set(drawnClubs.map((c) => clubNamed(c).nickname)).size, 32);
  assert.equal(new Set(drawnClubs.map((c) => JSON.stringify(kitFor(c)))).size, 32);
  assert.deepEqual(kitFor("Hershey Bears"), kitFor("Hershey Bears"));
});

test("skater lines survive a restart and a new slot, but not another career", async () => {
  const { rememberBoxes, skatersFor } = await import("../../src/renderer/state/gameBoxes.mts");
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const old = game("01", side([0, 0, 0]), side([1, 0, 0])), fresh = game("03", side([1, 1, 0], { shots: 5 }), side([0, 0, 0]));
  const before = league([old], [skater(7, 1, 0, 2)]);
  const now = { ...league([old, fresh], [skater(7, 2, 2, 5), skater(9, 1, 0, 2)]), slot: "B" };
  rememberBoxes(now);
  assert.equal(skatersFor(now, fresh, 1), null);
  kept.clear();
  rememberBoxes(before);
  rememberBoxes(now);
  assert.deepEqual(skatersFor(now, fresh, 1).map((l) => [l.player.playerId, l.goals, l.shots]), [[7, 2, 3], [9, 0, 2]]);
  kept.clear();
  rememberBoxes(league([game("01", side([2, 0, 0]), side([1, 0, 0]))], [skater(7, 1, 0, 2)]));
  rememberBoxes(now);
  assert.equal(skatersFor(now, fresh, 1), null);
  delete globalThis.localStorage;
});
