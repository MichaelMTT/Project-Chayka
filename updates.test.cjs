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
test("private metadata uses latest and CDN downloads do not forward authorization", async () => {
  const { request } = require("./github.cjs");
  const auth = async () => "test";
  await request(null, auth, async (url, options) => {
    assert.ok(url.endsWith("/releases/latest"));
    assert.equal(options.headers.Authorization, "Bearer test");
    return { ok: true };
  });
  let n = 0;
  await request(asset, auth, async (url, options) => {
    if (++n === 1)
      return {
        status: 302,
        headers: new Headers({
          location: "https://release-assets.githubusercontent.com/download",
        }),
      };
    assert.equal(options.headers, undefined);
    return { ok: true };
  });
  assert.equal(n, 2);
  await assert.rejects(
    request(asset, auth, async () => ({
      status: 302,
      headers: new Headers({ location: "https://example.com/other" }),
    })),
    /Unexpected/,
  );
});

test("installer metadata must include a positive integer size", () => {
  for (const size of [undefined, "100", 0.5])
    assert.throws(() => select([{ tag_name: "v2.0.0", assets: [{ ...asset, size }] }], "1.0.0"), /digest/);
});
