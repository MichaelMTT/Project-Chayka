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
  assert.equal(nextVersion("v0.5.4-beta.39", "major"), "1.0.0");
  assert.equal(nextVersion("v1.0.0", "final"), "1.0.1");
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

test("M29: Windows packages are checked and released independently of optional Actions storage", () => {
  const workflow = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../../.github/workflows/release.yml"),
    "utf8",
  );
  assert.match(workflow, /archive:\s+description: [^\n]+\s+type: boolean\s+default: false/);
  const archive = workflow.indexOf("uses: actions/upload-artifact");
  const publish = workflow.indexOf("- name: Publish");
  assert.ok(archive > 0 && publish > archive);
  assert.ok(workflow.indexOf("sha256sum -c") > 0 && workflow.indexOf("sha256sum -c") < archive);
  assert.match(workflow.slice(archive, publish), /if: inputs.archive/);
  assert.match(
    workflow.slice(publish),
    /if: inputs.publish\s+run: [\s\S]*gh release create .*release\/\*\.zip release\/Project-Chayka-Setup.exe release\/SHA256SUMS.txt/,
  );
});
