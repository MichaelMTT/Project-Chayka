const test = require("node:test"),
  assert = require("node:assert/strict");
const player = (playerId = 1, overall = 82) => ({
  name: "Émile",
  position: "C",
  playerId,
  prospectYear: 2027,
  bio: { birth: "2008-09-22", overall, attributes: { Speed: 80 } },
});
test("classes exclude unknown years and sort missing ratings last, age follows simulation day", async () => {
  const { pool, years, ageOn } = await import("../../src/renderer/models/scoutModel.mts");
  const rows = [player(2, null), player(), { ...player(), prospectYear: null }];
  assert.deepEqual(years(rows), [2027]);
  assert.deepEqual(pool(rows, 2028), []);
  assert.equal(pool(rows, 2027)[0].playerId, 1);
  assert.equal(ageOn(player(), "2026-09-21"), 17);
  assert.equal(ageOn(player(), "2026-09-22"), 18);
  assert.equal(ageOn(player(), null), null);
});

const sample = {
  schema: 1,
  career: "A",
  year: 2027,
  name: "Top",
  revision: "old",
  entries: [],
  order: [],
  picks: [],
};
test("same slot careers stay separate, missing and reused IDs remain ambiguous", async () => {
  const { storageKey, indexClass, prospectKey, overdue } =
    await import("../../src/renderer/models/scoutModel.mts");
  assert.notEqual(storageKey(sample), storageKey({ ...sample, career: "B" }));
  const p = player(0),
    q = { ...p, name: "Other" };
  assert.equal(indexClass([p, p, q]).get(prospectKey(p)), null);
  assert.equal(indexClass([q]).get(prospectKey(p)), undefined);
  assert.equal(
    overdue({ status: "Assigned", due: "2026-02-12" }, "2026-02-13"),
    true,
  );
  assert.equal(
    overdue({ status: "Passed", due: "2026-02-12" }, "2026-02-13"),
    false,
  );
});

test("versioned boards reject duplicate identities, malformed dates and keys, unknown schema and size", async () => {
  const { prospectKey, parseBoard, maxBytes } =
    await import("../../src/renderer/models/scoutModel.mts");
  const e = {
    id: prospectKey(player()),
    status: "Assigned",
    notes: "ok",
    due: "",
    priority: 1,
    pin: false,
  };
  const board = { ...sample, entries: [e] };
  assert.deepEqual(parseBoard(JSON.stringify(board)), board);
  for (const patch of [
    { schema: 2 },
    { entries: [e, e] },
    { entries: [{ ...e, id: "[]" }] },
    { entries: [{ ...e, due: "2025-02-30" }] },
    { order: ["A", "B"], picks: [e.id, e.id] },
  ])
    assert.throws(() => parseBoard(JSON.stringify({ ...board, ...patch })));
  assert.throws(() => parseBoard(" ".repeat(maxBytes + 1)));
});

test("mock draft resume, undo and duplicate prevention", async () => {
  const { parseBoard, pick, undoPick, indexClass, prospectKey } =
    await import("../../src/renderer/models/scoutModel.mts");
  const p = player(),
    id = prospectKey(p),
    index = indexClass([p]);
  const b = { ...sample, order: ["Home", "Away"] };
  const resumed = parseBoard(JSON.stringify(pick(b, id, index)));
  assert.throws(() => pick(resumed, id, index));
  assert.throws(() => pick(b, id, new Map()));
  assert.deepEqual(undoPick(resumed), b);
});

test("observations collapse repeated imports without inferring transactions, inbox keys isolate careers", async () => {
  const { observed, alertKey } = await import("../../src/renderer/models/scoutModel.mts");
  const m = {
    name: "Same",
    before: "Home",
    after: "Away",
    observed: "2027-01-01",
  };
  assert.deepEqual(
    observed({
      controlledTeam: 0,
      overview: { affiliate: null },
      teams: { 0: "Home" },
      moves: [m, m, { ...m, before: "Other" }],
    }),
    [m],
  );
  assert.notEqual(alertKey("A", "move"), alertKey("B", "move"));
});

test("inverse three-year differences include term boundaries and incomplete pay", async () => {
  const { projection, positionNeeds } = await import("../../src/renderer/models/scoutModel.mts");
  const a = { ...player(), salary: 100, term: 1 },
    b = { ...player(2), salary: 200, term: 3 };
  assert.deepEqual(
    projection([a], [b]).map((r) => r.delta),
    [100, 200, 200],
  );
  assert.deepEqual(
    projection([b], [a]).map((r) => r.delta),
    [-100, -200, -200],
  );
  assert.equal(projection([{ ...a, salary: null }], [b])[0].delta, null);
  assert.equal(
    positionNeeds([a, { ...b, injury: {} }]).find((x) => x.position === "C")
      .need,
    3,
  );
});

test("stale revisions retain notes until explicit reconciliation, blocked for ambiguous targets", async () => {
  const { reassociate, indexClass, prospectKey, parseBoard } =
    await import("../../src/renderer/models/scoutModel.mts");
  const old = prospectKey(player(1)),
    p = player(7),
    id = prospectKey(p);
  const b = {
    ...sample,
    entries: [
      {
        id: old,
        notes: "Keep",
        status: "Watched",
        pin: false,
        priority: 1,
        due: "",
      },
    ],
    order: ["A"],
    picks: [old],
  };
  assert.throws(() => reassociate(b, old, id, indexClass([p, p])));
  const next = reassociate(b, old, id, indexClass([p]));
  assert.equal(next.entries[0].notes, "Keep");
  assert.equal(next.picks[0], id);
  assert.equal(b.picks[0], old);
  assert.throws(() =>
    parseBoard(JSON.stringify(b).replace("2008-09-22", "2008-02-30")),
  );
});
