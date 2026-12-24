const test = require("node:test");
const assert = require("node:assert/strict");
const line = (team, points, extra = {}) => ({
  year: 2026,
  league: 0,
  game_type: 0,
  team,
  goalie: false,
  values: { points, gp: 1 },
  ...extra,
});
const player = (name, ...stats) => ({ name, team: 99, stats });
const fixture = (players = [], games = []) => ({
  players,
  overview: { year: 2026, simulationDate: "2026-11-01", season: { games } },
});
const game = (day, home, away, finish = "REG") => ({
  day: "2026-10-" + day,
  teams: [1, 2],
  preseason: false,
  result: { home, away, finish },
});
test("scoring ties stay with the recorded club through a trade", async () => {
  const { clubSample } = await import("../../src/renderer/models/matchupModel.mts");
  const d = fixture([
    player("B", line(1, 3), line(2, 6)),
    player("A", line(1, 3)),
    player(
      "C",
      line(1, 9, { year: 2025 }),
      line(1, 10, { league: 1 }),
      line(1, 11, { game_type: 9 }),
    ),
  ]);
  assert.deepEqual(
    clubSample(d, 1, 0, 0).points.map((r) => r.player.name),
    ["A", "B"],
  );
  assert.equal(clubSample(d, 2, 0, 0).points[0].v.points, 6);
  assert.equal(clubSample(d, 1, 0, 9).points[0].v.points, 11);
  assert.equal(clubSample(d, 1, 1, 0).points[0].v.points, 10);
});
test("goalies keep missing decisions and zero rates separate from missing samples", async () => {
  const { clubSample } = await import("../../src/renderer/models/matchupModel.mts");
  const d = fixture([
    player(
      "G",
      line(1, 0, { goalie: true, values: { gp: 3, wins: null, save_pct: 0 } }),
    ),
    player("unused", line(1, 0, { goalie: true, values: { gp: 0 } })),
  ]);
  const sample = clubSample(d, 1, 0, 0);
  assert.deepEqual(sample.points, []);
  assert.deepEqual(
    sample.goalies.map((r) => r.v),
    [{ gp: 3, wins: null, save_pct: 0 }],
  );
  d.overview.year = null;
  assert.deepEqual(clubSample(d, 1, 0, 0).goalies, []);
});
test("recent five use club perspective and exclude future, unplayed and other stages", async () => {
  const { clubSample } = await import("../../src/renderer/models/matchupModel.mts");
  const d = fixture(
    [],
    [
      game(27, 1, 2, "SO"),
      game(28, 3, 2, "OT"),
      game(29, 2, 2),
      game(20, 0, 1),
      game(21, 5, 2),
      game(22, 0, 3),
      { ...game(30, 2, 1), preseason: true },
      { ...game(31, 2, 1), result: null },
      { ...game(31, 1, 0), day: "2026-11-02" },
    ],
  );
  assert.deepEqual(
    clubSample(d, 2, 0, 0).recent.map((g) => g.outcome),
    ["T", "OTL", "W", "W", "L"],
  );
  assert.deepEqual(
    clubSample(d, 1, 0, 0).recent.map((g) => g.outcome),
    ["T", "W", "OTL", "L", "W"],
  );
  assert.equal(clubSample(d, 1, 0, 9).recent.length, 1);
  assert.deepEqual(clubSample(d, 1, 1, 0).recent, []);
  assert.deepEqual(clubSample(d, 1, 0, 0).goals, []);
});
