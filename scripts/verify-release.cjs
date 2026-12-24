// Offline release gate. No sign-in, downloads or installer launches.
const fs = require("node:fs/promises");
const assert = require("node:assert/strict");
const { verify } = require("../src/main/updates.cjs");
const { version } = require("../package.json");
const lock = require("../package-lock.json");
async function check(installer, metadata, tag) {
  assert.equal(lock.version, version, "Lockfile version mismatch");
  assert.equal(lock.packages[""].version, version, "Root package mismatch");
  assert.equal(tag, "v" + version, "Release tag mismatch");
  const manifest = JSON.parse(
    (await fs.readFile(metadata, "utf8")).replace(/^\uFEFF/, ""),
  );
  assert.equal(manifest.version, version, "Installer metadata mismatch");
  assert.match(manifest.sha256, /^[0-9a-f]{64}$/);
  const { size } = await fs.stat(installer);
  assert.ok(size > 0 && size <= 1e9, "Unexpected installer size");
  await verify(installer, { size, digest: "sha256:" + manifest.sha256 });
  console.log("Verified package, lockfile, tag and installer digest for", tag);
}
if (require.main === module)
  check(...process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
module.exports = { check };
