const test = require("node:test"),
  assert = require("node:assert/strict"),
  { deployment } = require("./deployment.cjs");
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
    { "8-0": 5 },
    { "1-2": 4 },
  ])
    assert.throws(() => apply(bad));
});
