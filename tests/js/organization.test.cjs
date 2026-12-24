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
  const { depth } = await import("../../src/renderer/models/rosterModel.mts");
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
  const { depth } = await import("../../src/renderer/models/rosterModel.mts");
  assert.ok(
    depth(league(player(2), player(2, 42))).every(
      (r) => r.group === "Unresolved",
    ),
  );
});

test("proposals preserve manual choices, skip injuries and separate leagues", async () => {
  const { propose, issues, slots, keyOf } = await import("../../src/renderer/models/rosterModel.mts");
  const a = player(1),
    b = player(2),
    c = { ...player(3), injury: {} },
    pool = [a, b, c];
  const plan = propose(pool, { "F1 C": keyOf(b) });
  assert.equal(plan["F1 C"], keyOf(b));
  assert.equal(plan["F2 C"], keyOf(a));
  assert.ok(!Object.values(plan).includes(keyOf(c)));
  const repeated = { "F1 C": keyOf(a), "PP1 C": keyOf(a) };
  assert.equal(issues(pool, repeated)["PP1 C"], undefined);
  assert.match(
    issues(pool, { ...repeated, "F2 C": keyOf(a) })["F1 C"],
    /Duplicate/,
  );
  assert.match(issues([], plan)["F1 C"], /Stale/);
  assert.match(issues(pool, { "F1 LW": keyOf(c) })["F1 LW"], /Injured/);
  assert.ok(slots.length > 40);
});

test("draft import rejects malformed data, retains prior draft and detects traded players", async () => {
  const { parseDraft, reconcile, blank, keyOf } =
    await import("../../src/renderer/models/rosterModel.mts");
  const p = player(3),
    boards = blank();
  boards.NHL["F1 C"] = keyOf(p);
  const draft = {
    schema: 1,
    career: "Alpha",
    name: "One",
    revision: "a",
    team: 0,
    boards,
  };
  const original = JSON.stringify(draft);
  assert.deepEqual(parseDraft(original), draft);
  for (const bad of [
    "{",
    "x".repeat(65537),
    "null",
    original.replace("F1 C", "Bogus"),
    original.replace("NHL", "KHL"),
    original.replace("2001", "x".repeat(500)),
    original.replace('"schema":1', '"schema":2'),
  ])
    assert.throws(() => parseDraft(bad));
  const result = reconcile(
    { ...league({ ...p, team: 2, owner: 2 }), version: "b" },
    draft,
  );
  assert.equal(result.changed, true);
  assert.deepEqual(result.next, blank());
  assert.equal(JSON.stringify(draft), original);
});

test("estimated commitments carry known salaries only through term", async () => {
  const { commitments } = await import("../../src/renderer/models/rosterModel.mts");
  assert.deepEqual(
    commitments([player(1), { ...player(2), term: 1, salary: null }]),
    [
      { amount: 900000, missing: 1 },
      { amount: 900000, missing: 0 },
      { amount: 0, missing: 0 },
    ],
  );
});

test("trade ownership, unknown salaries and equal opposite cap estimates", async () => {
  const { tradeDelta } = await import("../../src/renderer/models/rosterModel.mts");
  const a = player(1),
    b = { ...player(2, 3), owner: 3, salary: 1500000 };
  assert.equal(tradeDelta([a], [b]), 600000);
  assert.equal(tradeDelta([b], [a]), -600000);
  assert.equal(tradeDelta([a], [{ ...b, salary: 0 }]), null);
  assert.throws(() => tradeDelta([a], [{ ...a, owner: 3 }]), /Duplicate/);
});

test("watchlist identity parity and special unit reuse with scratch warnings", async () => {
  const { keyOf, issues } = await import("../../src/renderer/models/rosterModel.mts");
  const { identity } = await import("../../src/renderer/models/watchlists.mts");
  for (const p of [player(0), player(1)]) {
    assert.equal(keyOf(p), identity(p));
    const lines = { "PP1 C": keyOf(p), "PK1 F1": keyOf(p) };
    assert.deepEqual(issues([p], lines)["PP1 C"], undefined);
    assert.match(
      issues([p], { ...lines, "Scratch 1": keyOf(p) })["PP1 C"],
      /Scratched/,
    );
  }
});
test("empty affiliate never borrows another club and missing positions are flagged", async () => {
  const { depth, issues, keyOf } = await import("../../src/renderer/models/rosterModel.mts");
  const p = player(1, 0, "");
  assert.equal(
    depth(league(p, { ...player(2, 45), owner: 3 })).filter((r) =>
      r.group.startsWith("AHL"),
    ).length,
    0,
  );
  assert.match(issues([p], { "F2 RW": keyOf(p) })["F2 RW"], /Position/);
});
