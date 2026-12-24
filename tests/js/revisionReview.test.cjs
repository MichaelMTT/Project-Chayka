const test = require("node:test"),
  a = require("node:assert/strict");
test("two profiles keep approvals and release reservations when a new revision arrives", async () => {
  const { advance, currentOnly, receive, status, problems, readProposal } =
    await import("../../src/renderer/models/commission.mts");
  const old = {
    schema: 1,
    id: "a".repeat(32),
    version: "a".repeat(64) + "." + "b".repeat(64),
    clubs: [1, 2],
    events: [{ action: "draft", side: 0, assets: [[1], [2]] }],
  };
  const accepted = advance(
    advance(advance(old, "offer", 0), "approve", 0),
    "approve",
    1,
  );
  const fresh = {
    ...old,
    id: "b".repeat(32),
    version: "c".repeat(64) + "." + "b".repeat(64),
  };
  const profiles = [[accepted], [readProposal(JSON.stringify(accepted))]];
  for (const list of profiles) {
    a.throws(() => currentOnly(list[0], fresh.version), /Stale/);
    a.deepEqual(
      problems(
        fresh,
        fresh.version,
        new Map([
          [1, 1],
          [2, 2],
        ]),
        list,
      ),
      [],
    );
    const next = receive(list, currentOnly(fresh, fresh.version));
    a.throws(() => receive(next, fresh));
    a.deepEqual(status(next[1]).approvals, [0, 1]);
  }
});
test("changed class retains notes and original mock even when later records are renamed", async () => {
  const { follow } = await import("../../src/renderer/models/career.mts"),
    { parseBoard } = await import("../../src/renderer/models/scoutModel.mts");
  const id = JSON.stringify([7, "2008-01-01", "Old"]);
  const raw = JSON.stringify({
    schema: 1,
    career: "Test",
    name: "Draft",
    revision: "Old",
    year: 2026,
    entries: [
      {
        id,
        notes: "Retain",
        priority: 1,
        status: "Watched",
        pin: true,
        due: "",
      },
    ],
    order: ["A"],
    picks: [id],
  });
  const b = parseBoard(raw),
    p = {
      playerId: 7,
      name: "New",
      prospectYear: null,
      bio: { birth: "2008-01-01", draft: "2026 · Round 1 · Pick 2" },
    };
  for (const later of [[p], [p, p], []])
    a.equal(follow(b.picks[0], later).match, undefined);
  a.equal(JSON.stringify(b), raw);
});
