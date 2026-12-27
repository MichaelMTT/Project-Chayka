const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { github, authorize, download } = require("../../src/main/chayka-github.cjs");
const { record, prune } = require("../../src/main/chayka-cleanup.cjs");
function tmp(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-native-"));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}
test("device flow handles pending and slow down without exposing device secret", async () => {
  const waits = [],
    codes = [];
  const results = [
    { device_code: "private", user_code: "ABCD-1234", expires_in: 900 },
    { error: "authorization_pending" },
    { error: "slow_down" },
    { access_token: "test" },
  ];
  const result = await authorize(
    async (route, params) => {
      assert.ok(params.client_id);
      assert.equal(params.client_secret, undefined);
      if (route === "oauth/access_token") assert.equal(params.device_code, "private");
      return results.shift();
    },
    (code) => codes.push(code),
    async (n) => waits.push(n),
  );
  assert.equal(result.access_token, "test");
  assert.deepEqual(waits, [5000, 5000, 10000]);
  assert.deepEqual(codes, ["ABCD-1234"]);
});
test("device denial stops polling", async () => {
  await assert.rejects(
    authorize(
      async (route) =>
        route === "device/code"
          ? { device_code: "x", user_code: "ABCD-1234", expires_in: 900 }
          : { error: "access_denied" },
      () => {},
      async () => {},
    ),
  );
});
test("Windows session refresh rotates encrypted credentials and disconnect clears them", async (t) => {
  const d = tmp(t);
  const electron = {
    safeStorage: {
      decryptString: (b) => Buffer.from(b.toString(), "base64").toString(),
      encryptString: (s) => Buffer.from(Buffer.from(s).toString("base64")),
      isEncryptionAvailable: () => true,
    },
  };
  const file = path.join(d, "github-session.bin");
  fs.writeFileSync(
    file,
    electron.safeStorage.encryptString(
      JSON.stringify({ login: "tester", until: 0, refresh: "old" }),
    ),
  );
  let count = 0;
  const client = github(electron, d, async (url, opts) => {
    if (url.endsWith("access_token")) {
      assert.equal(opts.body.get("refresh_token"), "old");
      count++;
      return Response.json({ access_token: "replacement", refresh_token: "rotated" });
    }
    assert.equal(opts.headers.Authorization, "Bearer replacement");
    return Response.json({ login: "tester" });
  });
  assert.equal(await client.identity(), "tester");
  assert.equal(await client.identity(), "tester");
  assert.equal(count, 1);
  assert.ok(!fs.readFileSync(file, "utf8").includes("replacement"));
  assert.equal(
    JSON.parse(electron.safeStorage.decryptString(fs.readFileSync(file))).refresh,
    "rotated",
  );
  client.disconnect();
  assert.equal(client.login(), "");
  assert.ok(!fs.existsSync(file));
});
test("private downloads strip auth on redirect and require the requested range", async () => {
  let received = 0;
  const asset = { id: 10, size: 500 };
  const data = await download(
    async (url, opts) => {
      assert.equal(opts.headers.Range, "bytes=15-17");
      if (typeof url === "string") {
        assert.equal(opts.headers.Authorization, "Bearer test");
        return Response.redirect("https://release-assets.githubusercontent.com/a", 302);
      }
      assert.equal(opts.headers.Authorization, undefined);
      return new Response("abc", { status: 206, headers: { "content-range": "bytes 15-17/500" } });
    },
    "test",
    asset,
    15,
    3,
    true,
    (n) => (received += n),
  );
  assert.equal(received, 3);
  assert.equal(data.toString(), "abc");
  await assert.rejects(download(async () => new Response("full"), "test", asset, 15, 3, true));
  await assert.rejects(
    download(async () => Response.redirect("https://example.com/other"), "test", asset),
  );
});
test("cleanup retains current and previous, ignores modified, unknown and unconfirmed builds", (t) => {
  const d = tmp(t),
    parent = path.join(d, "Programs");
  fs.mkdirSync(parent);
  const create = (n) => {
    const root = path.join(parent, "build-00000" + n);
    fs.mkdirSync(root);
    fs.writeFileSync(path.join(root, "Project Chayka.exe"), "build" + n);
    fs.writeFileSync(path.join(root, ".complete"), "Project Chayka");
    record(root);
    return root;
  };
  const run = (root) => prune(parent, d, root, path.join(root, "Project Chayka.exe"));
  const [a, b, c, e, other] = [1, 2, 3, 4, 5].map(create);
  run(a);
  run(b);
  assert.ok(fs.existsSync(a));
  prune(parent, d, c, path.join(b, "Project Chayka.exe"));
  assert.ok(fs.existsSync(a));
  run(c);
  assert.ok(!fs.existsSync(a));
  assert.ok(fs.existsSync(b));
  fs.writeFileSync(path.join(b, "custom.png"), "user");
  run(e);
  for (const f of [b, c, e, other]) assert.ok(fs.existsSync(f));
});

test("progress counts received bytes across files and delays the estimate until measurable", () => {
  const { meter } = require("../../src/main/chayka-update.cjs");
  let now = 0;
  const m = meter(1000, () => now);
  m.add(100);
  assert.equal(m.snapshot().seconds, null);
  now = 2000;
  m.add(300);
  assert.deepEqual(m.snapshot(), { bytes: 400, total: 1000, speed: 200, seconds: 3 });
  m.add(600);
  assert.equal(m.snapshot().seconds, 0);
});
