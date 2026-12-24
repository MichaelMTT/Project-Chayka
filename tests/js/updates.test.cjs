const test = require("node:test"),
  assert = require("node:assert/strict"),
  { select, verify } = require("../../src/main/updates.cjs");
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
  const { request } = require("../../src/main/github.cjs");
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
    assert.throws(
      () =>
        select([{ tag_name: "v2.0.0", assets: [{ ...asset, size }] }], "1.0.0"),
      /digest/,
    );
});

test("interrupted download, digest failure, retry, tamper and offline check", async (t) => {
  const fs = require("node:fs/promises");
  const folder = await fs.mkdtemp(
    require("node:path").join(require("node:os").tmpdir(), "update-"),
  );
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const digest =
    "sha256:" +
    require("node:crypto").createHash("sha256").update("ok").digest("hex");
  let handler,
    candidate,
    mode = "interrupt";
  const transport = {
    request: async () => {
      if (mode === "offline") throw Error("offline");
      return {
        json: async () => ({
          tag_name: "v99.0.0",
          assets: [{ ...asset, size: 2, digest }],
        }),
      };
    },
    download: async (_, path, progress) => {
      candidate = path;
      progress(50);
      await fs.writeFile(path, mode === "ok" ? "ok" : "no");
      if (mode === "interrupt") throw Error("interrupted");
      progress(100);
    },
  };
  process.argv.push("--smoke");
  try {
    require("../../src/main/updates.cjs").install(
      {
        app: { getPath: () => folder },
        ipcMain: { handle: (_, fn) => (handler = fn) },
        dialog: {
          showMessageBox: async () => ({ response: mode === "cancel" ? 0 : 1 }),
        },
      },
      () => mode === "busy",
      transport,
    );
  } finally {
    process.argv.pop();
  }
  const act = (k) => handler(null, k);
  await act("check");
  for (mode of ["interrupt", "corrupt"]) {
    const state = await act("download");
    assert.equal(state.ready, false);
    assert.equal(state.percent, 0);
    assert.deepEqual(await fs.readdir(folder), []);
  }
  mode = "ok";
  assert.equal((await act("download")).ready, true);
  mode = "busy";
  assert.match((await act("install")).info, /Finish/);
  mode = "cancel";
  assert.match((await act("install")).info, /cancelled/);
  assert.equal((await act("status")).ready, true);
  mode = "ok";
  await fs.writeFile(candidate, "no");
  assert.equal((await act("install")).ready, false);
  assert.equal((await act("download")).ready, true);
  mode = "offline";
  const state = await act("check");
  assert.equal(state.available, undefined);
  assert.equal(state.ready, false);
  assert.equal((await act("install")).info, "offline");
});
