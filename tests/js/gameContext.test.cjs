const test = require("node:test");
const assert = require("node:assert/strict");

const game = (day, home, away, score, finish = "REG", preseason = false) => ({
  day,
  teams: [home, away],
  preseason,
  result: score ? { home: score[0], away: score[1], finish } : null,
});
const games = [
  game("2026-09-25", 1, 2, [5, 0], "REG", true),
  game("2026-10-01", 1, 2, [3, 1]),
  game("2026-10-03", 3, 1, [2, 1], "OT"),
  game("2026-10-05", 1, 3, [4, 3], "SO"),
  game("2026-10-07", 2, 1, [2, 0]),
  game("2026-10-09", 1, 2, null),
];

test("a season through one game ignores later games and the other stage", async () => {
  const { seasonThrough } = await import("../../src/renderer/models/gameContext.mts");
  const early = seasonThrough(games, games[2], 1);
  assert.deepEqual([early.wins, early.losses, early.otl, early.points], [1, 0, 1, 3]);
  const full = seasonThrough(games, games[4], 1);
  assert.deepEqual([full.wins, full.losses, full.otl, full.points], [2, 1, 1, 5]);
  assert.deepEqual(full.streak, { won: false, length: 1 });
  assert.equal(seasonThrough(games, games[0], 1).games.length, 1);
});

test("shootout deciding goals stay out of goal totals", async () => {
  const { seasonThrough } = await import("../../src/renderer/models/gameContext.mts");
  const winner = seasonThrough(games, games[3], 1);
  assert.deepEqual([winner.scored, winner.allowed], [3 + 1 + 3, 1 + 2 + 3]);
  const loser = seasonThrough(games, games[3], 3);
  assert.deepEqual([loser.scored, loser.allowed], [2 + 3, 1 + 3]);
});

test("meetings and neighbors follow the schedule", async () => {
  const { meetings, neighbors, daysBetween } = await import(
    "../../src/renderer/models/gameContext.mts"
  );
  assert.deepEqual(
    meetings(games, games[1]).map((g) => g.day),
    ["2026-10-01", "2026-10-07", "2026-10-09"],
  );
  assert.equal(neighbors(games, games[1], 1).previous, games[0]);
  assert.equal(neighbors(games, games[4], 1).next, undefined);
  assert.equal(daysBetween("2026-10-31", "2026-11-02"), 2);
});
