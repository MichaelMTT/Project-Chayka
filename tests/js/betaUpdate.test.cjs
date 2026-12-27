const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { createHash } = require("node:crypto");
const { latest, start } = require("../../src/main/chayka-update.cjs");
const tagName = "v0.5.4-beta.10";
const rows = [
  { tagName },
  { tagName: "v1.0.0", isDraft: true },
  { tagName: "v2.0.0-rc.1" },
  { tagName: "v3.0.0;exit" },
];
test("beta order is numeric and finals supersede betas without downgrades", () => {
  assert.equal(latest(rows, "0.5.4-beta.9"), tagName);
  assert.equal(latest(rows, "0.5.4"), null);
  assert.equal(latest([...rows, { tagName: "v0.5.4" }], "0.5.4-beta.10"), "v0.5.4");
  assert.equal(latest(rows, "0.5.4-beta.10"), null);
});
function harness(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "beta-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const h = { dir, login: "tester", requests: [], launch: [], quit: false, answers: [] };
  const win = { webContents: { mainFrame: {} } };
  const electron = {
    app: { getPath: () => dir, getVersion: () => "0.5.4-beta.4", quit: () => (h.quit = true) },
    dialog: { showMessageBox: async () => ({ response: h.answers.shift() ?? 0 }) },
    shell: {
      openExternal: async (url) => assert.equal(url, "https://github.com/login/device"),
      openPath: async (file) => {
        h.launch.push(file);
        return "";
      },
    },
    ipcMain: {
      handle: (_, fn) => {
        h.action = (name, frame = win.webContents.mainFrame) =>
          fn({ sender: win.webContents, senderFrame: frame }, name);
      },
    },
  };
  h.boot = () =>
    start(win, electron, {
      file: __filename,
      spawn: (...args) => h.spawn(...args),
      run: async (args) => {
        h.requests.push(args);
        if (args[0] === "api" && !h.login) throw Error("not signed in");
        if (args[0] === "api") return h.login;
        if (args[1] === "list") return JSON.stringify(rows);
        assert.equal(args[1], "download");
        assert.equal(args[2], tagName);
        assert.ok(args.includes("MichaelMTT/Project-Chayka"));
        const dest = args[args.indexOf("-D") + 1];
        fs.writeFileSync(
          path.join(dest, "Project-Chayka-Setup.exe"),
          h.corrupt ? "broken" : "fixture",
        );
        const digest = createHash("sha256").update("fixture").digest("hex");
        fs.writeFileSync(
          path.join(dest, "SHA256SUMS.txt"),
          digest + "  Project-Chayka-Setup.exe\n",
        );
        return "";
      },
    });
  h.boot();
  return h;
}
test("browser sign-in shows only the device code and waits for account confirmation", async (t) => {
  const h = harness(t);
  h.login = "";
  const { PassThrough } = require("node:stream");
  const child = new (require("node:events").EventEmitter)();
  for (const n of ["stdin", "stdout", "stderr"]) child[n] = new PassThrough();
  h.spawn = (_, args) => {
    assert.ok(args.includes("--web"));
    return child;
  };
  const pending = h.action("connect");
  await new Promise((done) => setImmediate(done));
  child.stderr.write("private diagnostic ABCD-");
  child.stderr.write("1234");
  const during = await h.action("status");
  assert.match(during.message, /ABCD-1234/);
  assert.doesNotMatch(during.message, /private/);
  assert.equal(during.login, "");
  h.login = "tester";
  child.emit("close", 0);
  const after = await pending;
  assert.equal(after.login, "tester");
  assert.doesNotMatch(after.message, /ABCD/);
});
test("offline until consent, startup check remembers only account, disconnect stops checks", async (t) => {
  const h = harness(t);
  assert.equal(await h.action("connect", {}), undefined);
  assert.equal(h.requests.length, 0);
  assert.equal((await h.action("connect")).tag, tagName);
  assert.equal(fs.readFileSync(path.join(h.dir, "beta-account.txt"), "utf8"), "tester");
  h.boot();
  await new Promise((done) => setImmediate(done));
  assert.equal((await h.action("status")).tag, tagName);
  assert.equal(h.requests.length, 4);
  await h.action("disconnect");
  h.boot();
  assert.equal(h.requests.length, 4);
  assert.equal((await h.action("status")).login, "");
});
test("an account switch cannot authorize a download", async (t) => {
  const h = harness(t);
  await h.action("connect");
  h.login = "other";
  assert.equal((await h.action("update")).tag, null);
  assert.equal(h.requests.length, 3);
});
test("corruption and cancelled install leave game running", async (t) => {
  const h = harness(t);
  await h.action("connect");
  h.corrupt = true;
  assert.match((await h.action("update")).message, /failed/);
  assert.deepEqual(fs.readdirSync(h.dir), ["beta-account.txt"]);
  h.corrupt = false;
  await h.action("check");
  h.answers = [0, 1];
  await h.action("update");
  assert.equal(h.launch.length, 0);
  assert.equal(h.quit, false);
});
test("confirmed installer opens only after integrity check", async (t) => {
  const h = harness(t);
  await h.action("connect");
  await h.action("update");
  assert.equal(h.launch.length, 1);
  assert.equal(h.quit, true);
});
