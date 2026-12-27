const test = require("node:test");
const assert = require("node:assert/strict");
const load = () => import("../../scripts/release-check.mjs");

test("the next version follows from the last release", async () => {
  const { nextVersion } = await load();
  assert.equal(nextVersion("v0.5.4-beta.1"), "0.5.4-beta.2");
  assert.equal(nextVersion("v0.5.4-beta.9"), "0.5.4-beta.10");
  assert.equal(nextVersion("v0.5.4"), "0.5.5-beta.1");
  assert.equal(nextVersion("v0.5.4-beta.2", "final"), "0.5.4");
  assert.equal(nextVersion("v0.5.4", "final"), "0.5.5");
  assert.equal(nextVersion("v0.5.4", "minor"), "0.6.0-beta.1");
  assert.throws(() => nextVersion("v0.5.4", "big"), /beta, final or minor/);
});
test("releases are sorted by number, and a final one comes after its betas", async () => {
  const { newestFirst } = await load();
  assert.deepEqual(
    newestFirst(["v0.5.4-beta.2", "baseline/x", "v0.5.4-beta.10", "v0.10.0", "v0.5.4", "v0.9.1"]),
    ["v0.10.0", "v0.9.1", "v0.5.4", "v0.5.4-beta.10", "v0.5.4-beta.2"],
  );
});

test("release packaging uses the last release and refuses a missing or identical baseline", async () => {
  const { previousVersion } = await import("../../packaging/verify-upgrade.mjs");
  assert.equal(previousVersion("0.5.4-beta.17", "0.5.4-beta.16"), "0.5.4-beta.16");
  assert.equal(previousVersion("0.6.0-beta.1", "0.5.4"), "0.5.4");
  for (const value of [undefined, "", "0.5.4-beta.17", "v0.5.4-beta.16", "../invalid"])
    assert.throws(() => previousVersion("0.5.4-beta.17", value), /previous release/);
});
