const test = require("node:test"),
  a = require("node:assert/strict");
const player = (playerId, team = 1) => ({
  playerId,
  team,
  owner: 1,
  name: "Player " + playerId,
  bio: { birth: "2000-01-01" },
  term: 1,
  statusCode: 0,
  position: "C",
});
test("preview removes injured, moved, ambiguous and duplicate slots without modifying either board", async () => {
  const { reviewBoards, keyOf, blank } = await import("../../src/renderer/models/rosterModel.mts");
  const players = [
    player(1),
    player(2, 2),
    { ...player(3), injury: {} },
    player(4),
    player(4),
  ];
  const b = blank();
  players
    .slice(0, 4)
    .forEach((p, i) => (b.NHL["F" + (i + 1) + " C"] = keyOf(p)));
  b.NHL["Scratch 1"] = keyOf(players[0]);
  b.AHL["F1 C"] = keyOf(player(99));
  const old = JSON.stringify(b),
    r = reviewBoards(
      { players, controlledTeam: 1, overview: { affiliate: 2 } },
      b,
    );
  a.equal(JSON.stringify(b), old);
  a.deepEqual(r.next, blank());
  for (const word of [
    "Duplicate",
    "Moved",
    "Injured",
    "Ambiguous",
    "Unavailable",
  ])
    a.ok(
      r.flags.some((f) => f.reason.includes(word)),
      word,
    );
});
test("v1.2 identities, saved lists, scouting and proposal history survive an explicit reopen", async () => {
  const { lists, storeKey, identity } = await import("../../src/renderer/models/watchlists.mts"),
    { parseBoard } = await import("../../src/renderer/models/scoutModel.mts"),
    { parseDraft, blank } = await import("../../src/renderer/models/rosterModel.mts"),
    { readProposal } = await import("../../src/renderer/models/commission.mts");
  const p = player(1),
    raw = JSON.stringify([{ id: "a", name: "Saved", ids: [identity(p)] }]),
    s = { getItem: (k) => (k === storeKey ? raw : null) },
    d = { players: [p, p] };
  lists(s, d).select("a");
  a.equal(lists(s, d).missing, 1);
  a.equal(lists(s, { ...d }).active, undefined);
  const base = { schema: 1, name: "One", career: "Test", revision: "old" };
  for (const [parse, obj] of [
    [parseDraft, { ...base, team: 1, boards: blank() }],
    [parseBoard, { ...base, year: 2027, entries: [], picks: [], order: [] }],
    [
      readProposal,
      {
        schema: 1,
        id: "a".repeat(32),
        version: "a".repeat(64) + "." + "b".repeat(64),
        clubs: [1, 2],
        events: [{ action: "draft", side: 0, assets: [[1], [2]] }],
      },
    ],
  ])
    a.deepEqual(parse(JSON.stringify(obj)), obj);
});
