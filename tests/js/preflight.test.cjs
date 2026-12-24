const test = require("node:test"),
  assert = require("node:assert/strict");
test("check serializes both unsaved boards without relabeling an older named draft", async () => {
  const { currentDraft, validate } = await import("../../src/renderer/models/boardCheck.mts");
  const d = { controlledTeam: 0, version: "new" },
    boards = { NHL: { "F1 C": "[1,null,null]" }, AHL: {} };
  const raw = currentDraft(d, boards);
  const draft = JSON.parse(raw);
  assert.equal(draft.team, 0);
  assert.deepEqual(draft.boards, boards);
  const saved = JSON.stringify({ ...draft, revision: "old" });
  await assert.rejects(
    validate("new", saved, () => assert.fail("stale call")),
    /revision/,
  );
  const result = await validate("new", raw, async (version, text) => {
    assert.equal(version, d.version);
    assert.equal(text, raw);
    return { ...draft, issues: { NHL: [], AHL: ["Starter G missing"] } };
  });
  assert.deepEqual(result.AHL, ["Starter G missing"]);
});
test("reject oversized UTF-8 and malformed responses, propagate changed-source errors", async () => {
  const { validate } = await import("../../src/renderer/models/boardCheck.mts");
  const raw = JSON.stringify({ revision: "r", career: "test", name: "name" });
  await assert.rejects(
    validate("r", "é".repeat(33000), () => {}),
    /64 KiB/,
  );
  await assert.rejects(
    validate("r", raw, async () => ({ issues: { NHL: [] } })),
    /Unexpected/,
  );
  await assert.rejects(
    validate("r", raw, async () => {
      throw Error("Source changed");
    }),
    /Source changed/,
  );
});
