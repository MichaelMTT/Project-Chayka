const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

test("release assets must match by path and content, even at the same count", async (t) => {
  const { inventory, verifyAssets } = await import("../../packaging/assets.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-assets-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const a = path.join(dir, "data", "ratings.csv"),
    b = path.join(dir, "other.csv");
  fs.mkdirSync(path.dirname(a));
  fs.writeFileSync(a, "abc");
  const expected = inventory(dir);
  assert.equal(expected.count, 1);
  verifyAssets(dir, expected);
  assert.throws(() => verifyAssets(dir), /mismatch/);
  fs.writeFileSync(a, "xyz");
  assert.throws(() => verifyAssets(dir, expected), /mismatch/);
  fs.writeFileSync(a, "abc");
  fs.renameSync(a, b);
  assert.throws(() => verifyAssets(dir, expected), /mismatch/);
  fs.unlinkSync(b);
  assert.throws(() => verifyAssets(dir, expected), /mismatch/);
});
