const test = require("node:test"),
  a = require("node:assert/strict");
async function setup() {
  const { parseDraft, blank } = await import("../../src/renderer/models/rosterModel.mts"),
    { parseBoard } = await import("../../src/renderer/models/scoutModel.mts"),
    { readProposal } = await import("../../src/renderer/models/commission.mts");
  const store = {
    "blue-watch-v2": "[]",
    'blue-gm-journal-v1/"A"': JSON.stringify({
      items: [
        { day: null, year: 2026, text: "Keep", kind: "Note", done: false },
      ],
      links: {},
    }),
    'blue-lines-v1/["A","Draft"]': JSON.stringify({
      career: "A",
      name: "Draft",
      schema: 1,
      team: 1,
      revision: "old",
      boards: blank(),
    }),
    credentials: "private",
    media: "image",
    getItem(k) {
      return this[k] ?? null;
    },
    setItem(k, v) {
      this[k] = v;
    },
    removeItem(k) {
      delete this[k];
    },
  };
  return {
    store,
    v: { draft: parseDraft, board: parseBoard, proposal: readProposal },
    ...(await import("../../src/renderer/models/backupFormat.mts")),
  };
}
test("portable allowlist preserves prior journals and drafts and excludes unrelated data", async () => {
  const { store, v, snapshot, decode } = await setup();
  const { raw } = snapshot(store, v);
  a.equal(decode(raw, v).length, 3);
  a.ok(!raw.includes("private"));
  a.ok(!raw.includes("image"));
  for (const bad of [
    raw.replace("Keep", "token=secret"),
    raw.replace("Keep", "/home/test"),
    raw.replace("blue-watch-v2", "credentials"),
    raw.replace('"schema":1', '"schema":3'),
    "{",
    " ".repeat(5242881),
  ])
    a.throws(() => decode(bad, v));
});
test("preview is inert, conflict guard and undo preserve original bytes", async () => {
  const { store, restore } = await setup(),
    key = "blue-watch-v2",
    change = { key, before: "[]", after: "new" };
  a.equal(store[key], "[]");
  const undo = restore(store, [change]);
  a.throws(() => restore(store, [change]));
  restore(store, undo);
  a.equal(store[key], "[]");
});
test("upgrade round trip keeps v1 lists, an ambiguous scouting entry and approved commissioner history", async () => {
  const { store, v, snapshot, decode, restore } = await setup();
  const legacy = JSON.stringify(["blue-watch-v1", "Slot", 1]),
    scout = 'blue-scout-v1/["A",2027,"One"]',
    room = 'blue-room-v1/"League"';
  store[legacy] = JSON.stringify([JSON.stringify([0, null, "Unknown"])]);
  store[scout] = JSON.stringify({
    schema: 1,
    career: "A",
    year: 2027,
    name: "One",
    revision: "old",
    entries: [
      {
        id: JSON.stringify([0, null, "Unknown"]),
        status: "Watched",
        due: "",
        priority: 2,
        pin: false,
        notes: "Keep",
      },
    ],
    order: [],
    picks: [],
  });
  store[room] = JSON.stringify({
    roles: { 1: "A", 2: "B" },
    ready: [1],
    log: ["Recorded"],
    proposals: [
      {
        schema: 1,
        id: "a".repeat(32),
        version: "a".repeat(64) + "." + "b".repeat(64),
        clubs: [1, 2],
        events: [
          { action: "draft", side: 0, assets: [[1], [2]] },
          { action: "offer", side: 0 },
          { action: "approve", side: 1 },
          { action: "approve", side: 0 },
        ],
      },
    ],
  });
  const { raw, skipped } = snapshot(store, v);
  a.deepEqual(skipped, []);
  const target = {
    getItem: store.getItem,
    setItem: store.setItem,
    removeItem: store.removeItem,
  };
  restore(
    target,
    decode(raw, v).map((x) => ({ key: x.key, after: x.value, before: null })),
  );
  for (const k of [legacy, scout, room]) a.equal(target[k], store[k]);
});
test("storage failure rolls back previously applied changes", async () => {
  const { store, restore } = await setup(),
    key = "blue-watch-v2";
  const write = store.setItem;
  store.setItem = function (k, v) {
    if (k !== key) throw Error("quota");
    write.call(this, k, v);
  };
  a.throws(() =>
    restore(store, [
      { key, before: "[]", after: "test" },
      { key: 'blue-room-v1/"test"', before: null, after: "test" },
    ]),
  );
  a.equal(store[key], "[]");
});
