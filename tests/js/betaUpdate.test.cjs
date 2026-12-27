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
  const root = path.join(dir, "old");
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, "Project Chayka.exe"), "same");
  fs.writeFileSync(path.join(root, "obsolete.js"), "old");
  fs.writeFileSync(path.join(root, "change.js"), "old");
  let offset = 10;
  const bodies = new Map();
  const files = Object.entries({
    "Project Chayka.exe": "same",
    "resources/app/package.json": JSON.stringify({ version: tagName.slice(1) }),
    "change.js": "new",
    "added.js": "added",
  }).map(([name, text]) => {
    const b = Buffer.from(text);
    const e = {
      name,
      size: b.length,
      method: 0,
      length: b.length,
      offset,
      sha: createHash("sha256").update(b).digest("hex"),
    };
    bodies.set(offset, b);
    offset += b.length;
    return e;
  });
  const h = {
    dir,
    root,
    files,
    ranges: [],
    login: "tester",
    requests: [],
    launch: [],
    quit: false,
    answers: [],
  };
  const win = { webContents: { mainFrame: {} } };
  const electron = {
    app: {
      getPath: (key) => (key === "exe" ? path.join(root, "Project Chayka.exe") : dir),
      relaunch: ({ execPath }) => h.launch.push(execPath),
      getVersion: () => "0.5.4-beta.4",
      quit: () => (h.quit = true),
    },
    dialog: { showMessageBox: async () => ({ response: h.answers.shift() ?? 0 }) },
    shell: {
      openExternal: async (url) => assert.equal(url, "https://github.com/login/device"),
      writeShortcutLink: (_, op, options) => {
        h.shortcut = options.target;
        return true;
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
      local: dir,
      range: async (args, start, length) => {
        assert.equal(args.at(-1), "Range: bytes=" + start + "-" + (start + length - 1));
        h.ranges.push(start);
        return h.corrupt ? Buffer.from("broken") : bodies.get(start);
      },
      spawn: (...args) => h.spawn(...args),
      run: async (args) => {
        h.requests.push(args);
        if (args[0] === "api" && args[1] !== "user")
          return JSON.stringify({
            assets: [
              { id: 10, size: 5000, name: "Project-Chayka-" + tagName.slice(1) + "-portable.zip" },
            ],
          });
        if (args[0] === "api" && !h.login) throw Error("not signed in");
        if (args[0] === "api") return h.login;
        if (args[1] === "list") return JSON.stringify(rows);
        assert.equal(args[1], "download");
        assert.equal(args[2], tagName);
        assert.ok(args.includes("MichaelMTT/Project-Chayka"));
        const dest = args[args.indexOf("-D") + 1];
        assert.ok(!args.includes("Project-Chayka-Setup.exe"));
        fs.writeFileSync(
          path.join(dest, "SHA256SUMS.txt"),
          "# chayka-files-v1 " +
            require("node:zlib")
              .gzipSync(JSON.stringify({ files, version: tagName.slice(1) }))
              .toString("base64"),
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
test("corruption and cancelled restart leave game running", async (t) => {
  const h = harness(t);
  await h.action("connect");
  h.corrupt = true;
  assert.match((await h.action("update")).message, /stopped/);
  assert.deepEqual(fs.readdirSync(path.join(h.dir, "Programs", "Project Chayka")), []);
  h.corrupt = false;
  await h.action("check");
  h.answers = [0, 1];
  await h.action("update");
  assert.equal(h.launch.length, 0);
  assert.equal(h.quit, false);
});
test("changed files only, with additions and removals in the new build", async (t) => {
  const h = harness(t);
  await h.action("connect");
  await h.action("update");
  assert.equal(h.launch.length, 1);
  assert.equal(h.quit, true);
  assert.equal(h.launch[0], h.shortcut);
  assert.deepEqual(
    h.ranges,
    h.files.slice(1).map((e) => e.offset),
  );
  const dest = path.dirname(h.shortcut);
  assert.equal(fs.readFileSync(path.join(dest, "change.js"), "utf8"), "new");
  assert.equal(fs.readFileSync(path.join(dest, "added.js"), "utf8"), "added");
  assert.equal(fs.existsSync(path.join(dest, "obsolete.js")), false);
  assert.equal(fs.readFileSync(path.join(h.root, "obsolete.js"), "utf8"), "old");
});
const { manifest, archive, rangeArgs } = require("../../src/main/chayka-files.cjs");
test("update index rejects unsafe Windows paths, duplicates, overlapping ranges and wrong versions", (t) => {
  const { files } = harness(t);
  const encode = (files) =>
    "# chayka-files-v1 " +
    require("node:zlib")
      .gzipSync(JSON.stringify({ version: "1.0.0", files }))
      .toString("base64");
  for (const name of [
    "../evil",
    "C:/bad",
    "foo\\bad",
    "a./foo",
    "NUL.txt",
    "a:b",
    "/absolute",
    "PROJECT CHAYKA.EXE",
  ]) {
    const changed = structuredClone(files);
    changed[2].name = name;
    assert.throws(() => manifest(encode(changed), "1.0.0"));
  }
  assert.throws(() => manifest(encode(files), "1.0.1"));
  files[2].offset = 0;
  assert.throws(() => manifest(encode(files), "1.0.0"));
});
test("cancel before download uses no archive bytes or installer", async (t) => {
  const h = harness(t);
  await h.action("connect");
  h.answers = [1];
  await h.action("update");
  assert.deepEqual(h.ranges, []);
  assert.equal(h.quit, false);
});
test("only request the selected bytes from the pinned release archive", () => {
  const a = archive(
    { assets: [{ id: 42, size: 500, name: "Project-Chayka-1.0.0-portable.zip" }] },
    "1.0.0",
  );
  assert.equal(rangeArgs(a, 35, 11).at(-1), "Range: bytes=35-45");
  assert.throws(() => rangeArgs(a, 495, 12));
  assert.throws(() => archive({ assets: [] }, "1.0.0"));
});
