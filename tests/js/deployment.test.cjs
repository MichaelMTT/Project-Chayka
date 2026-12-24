const test = require("node:test"),
  assert = require("node:assert/strict"),
  { deployment } = require("../../src/main/deployment.cjs");
const player = {
  owner: 20,
  team: 34,
  statusCode: 0,
  name: "Stephen Halliday",
  playerId: 4,
  position: "C",
};
const d = {
  controlledTeam: 20,
  version: "base",
  overview: { affiliate: 34 },
  players: [player, { ...player, team: 20, playerId: 5, name: "Tim Stützle" }],
};
const req = { version: "base", move: { playerId: 4, team: 20 } };
test("movement validates direction, team, identity and health", () => {
  assert.deepEqual(deployment(d, req), {
    up: true,
    dest: 20,
    owner: 20,
    short: "SHALLIDAY",
    playerId: 4,
  });
  assert.equal(
    deployment(d, { version: "base", move: { playerId: 5, team: 34 } }).up,
    false,
  );
  for (const bad of [
    { owner: 30 },
    { position: "G" },
    { injury: {} },
    { statusCode: 1 },
    { team: 20 },
  ])
    assert.throws(() =>
      deployment({ ...d, players: [{ ...player, ...bad }] }, req),
    );
  assert.throws(() => deployment(d, { ...req, version: "old" }));
  assert.throws(() =>
    deployment(
      {
        ...d,
        players: [player, { ...player, playerId: 44, name: "Sam Halliday" }],
      },
      req,
    ),
  );
});
test("line deployment rejects duplicate, unmatched and unsupported slots", () => {
  const apply = (lines) => deployment(d, { version: "base", lines });
  assert.deepEqual(apply({ "1-1": 5 }), { lines: [[1, 1, "STUTZLE"]] });
  for (const bad of [
    {},
    { "1-0": 5, "0-1": 5 },
    { "4-0": 5 },
    { "8-5": 5 },
    { "1-2": 4 },
  ])
    assert.throws(() => apply(bad));
});
test("alternate units, goalie positions, scratch identity and affiliate stay scoped", () => {
  const game = {
    ...d,
    players: [
      ...d.players,
      {
        ...player,
        team: 20,
        position: "G",
        name: "Linus Ullmark",
        playerId: 6,
      },
      { ...player, team: 20, name: "Shane Pinto", playerId: 7 },
    ],
  };
  const apply = (request) => deployment(game, { version: "base", ...request });
  assert.deepEqual(apply({ ahl: true, lines: { "0-1": 4 } }), {
    ahl: true,
    lines: [[0, 1, "HALLIDAY"]],
  });
  assert.deepEqual(apply({ lines: { "7-0": 6, "8-1": 5, "10-1": 5 } }).lines, [
    [7, 0, "ULLMARK"],
    [8, 1, "STUTZLE"],
    [10, 1, "STUTZLE"],
  ]);
  assert.deepEqual(
    apply({ scratch: { slot: "2-1", outgoing: 5, incoming: 7 } }).scratch,
    [2, 1, "STUTZLE", "SPINTO", "PINTO"],
  );
  for (const request of [
    { lines: { "7-1": 5 } },
    { lines: { "1-0": 6 } },
    { lines: { "9-0": 5, "8-1": 5 } },
    { ahl: true, lines: { "1-0": 5 } },
    { scratch: { slot: "1-1", outgoing: 5, incoming: 5 } },
  ])
    assert.throws(() => apply(request));
});
