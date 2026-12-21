const test = require("node:test"),
  assert = require("node:assert/strict"),
  { select, verify } = require("./updates.cjs");
const asset = {
  id: 1,
  size: 100,
  digest: "sha256:" + "a".repeat(64),
  name: "Blue-Line-Setup.exe",
};
test("private stable channel skips unpublished builds and rejects malformed integrity data", async () => {
  const release = { tag_name: "v1.10.0", assets: [asset] };
  assert.equal(select([release], "1.9.0").version, "1.10.0");
  for (const flag of ["draft", "prerelease"])
    assert.equal(select([{ ...release, [flag]: true }], "1.0.0"), undefined);
  assert.equal(select([release], "1.11.0"), undefined);
  assert.throws(() => select([{ ...release, assets: [] }], "1.0.0"));
  await assert.rejects(verify(__filename, asset), /integrity/);
});
