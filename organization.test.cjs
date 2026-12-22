const test = require("node:test"),
  assert = require("node:assert/strict");
const player = (id, team = 0, position = "C") => ({
  playerId: id,
  offset: id,
  name: "Same",
  team,
  owner: 0,
  position,
  bio: { birth: "2001", overall: 85 },
  statusCode: 0,
  term: 2,
  salary: 900000,
});
const league = (...players) => ({
  controlledTeam: 0,
  overview: { affiliate: 42 },
  players,
});
test("account for each record once across both clubs, loans, rights and trades", async () => {
  const { depth } = await import("./rosterModel.mts");
  const d = league(
    player(1),
    player(2, 42, "G"),
    { ...player(3, 88), statusCode: 1 },
    { ...player(4), owner: 3 },
    player(5, 77),
    { ...player(6, 2), owner: 2 },
  );
  assert.deepEqual(
    depth(d).map((r) => r.group),
    [
      "NHL skaters",
      "AHL goalies",
      "Unsigned rights",
      "Unresolved",
      "Unresolved",
    ],
  );
  d.overview.affiliate = null;
  assert.equal(depth(d)[1].group, "Unresolved");
  assert.deepEqual(depth(league()), []);
});
test("ambiguous duplicate identities are never eligible twice", async () => {
  const { depth } = await import("./rosterModel.mts");
  assert.ok(
    depth(league(player(2), player(2, 42))).every(
      (r) => r.group === "Unresolved",
    ),
  );
});
