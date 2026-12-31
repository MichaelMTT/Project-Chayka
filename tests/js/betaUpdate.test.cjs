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
  assert.equal(latest([{ tagName: "v1.0.0" }], "0.5.4-beta.39"), "v1.0.0");
  assert.equal(
    latest([{ tagName: "v1.1.0-beta.1", isPrerelease: true }, { tagName: "v1.0.1" }], "1.0.0"),
    "v1.0.1",
  );
  assert.equal(latest(rows, "0.5.4-beta.9"), tagName);
  assert.equal(latest(rows, "0.5.4"), null);
  assert.equal(latest([...rows, { tagName: "v0.5.4" }], "0.5.4-beta.10"), "v0.5.4");
  assert.equal(latest(rows, "0.5.4-beta.10"), null);
});
function harness(t, installed = "0.5.4-beta.4") {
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
      getVersion: () => installed,
      quit: () => (h.quit = true),
    },
    dialog: { showMessageBox: async () => ({ response: h.answers.shift() ?? 0 }) },
    shell: {
      readShortcutLink: () => ({ target: h.link }),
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
  let saved = "";
  const client = {
    login: () => saved,
    connect: async (show) => {
      show("ABCD-1234");
      saved = h.login;
      return client.releases();
    },
    disconnect: () => {
      saved = "";
    },
    identity: async () => {
      h.requests.push("identity");
      return h.login;
    },
    releases: async () => {
      h.requests.push("list");
      return rows;
    },
    metadata: async (target) => {
      h.target = target;
      if (h.offline) throw Error("offline");
      return {
        draft: false,
        tag_name: h.releaseTag ?? target,
        assets: [
          { id: 10, size: 5000, name: "Project-Chayka-" + tagName.slice(1) + "-portable.zip" },
        ],
      };
    },
    index: async () =>
      "# chayka-files-v1 " +
      require("node:zlib")
        .gzipSync(JSON.stringify({ files, version: tagName.slice(1) }))
        .toString("base64"),
    range: async (_, start) => {
      h.ranges.push(start);
      h.onRange?.(start);
      return h.corrupt ? Buffer.from("broken") : bodies.get(start);
    },
  };
  h.boot = () => start(win, electron, { local: dir, client });
  h.boot();
  return h;
}
test("offline until consent and disconnect stops startup checks", async (t) => {
  const h = harness(t);
  assert.equal(await h.action("connect", {}), undefined);
  assert.equal(h.requests.length, 0);
  assert.equal((await h.action("connect")).tag, tagName);
  h.boot();
  await new Promise((done) => setImmediate(done));
  assert.equal((await h.action("status")).tag, tagName);
  assert.equal(h.requests.length, 3);
  await h.action("disconnect");
  h.boot();
  assert.equal(h.requests.length, 3);
  assert.equal((await h.action("status")).login, "");
});
test("an account switch cannot authorize a download", async (t) => {
  const h = harness(t);
  await h.action("connect");
  h.login = "other";
  assert.equal((await h.action("update")).tag, null);
  assert.equal(h.requests.length, 2);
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
for (const failure of ["connection reset", "disk full"]) {
  test(
    failure + " after a verified file cleans only the partial build and allows retry",
    async (t) => {
      const h = harness(t);
      const parent = path.join(h.dir, "Programs", "Project Chayka");
      const previous = path.join(parent, "build-abc123");
      fs.mkdirSync(previous, { recursive: true });
      const preserved = [
        [path.join(previous, ".complete"), "Project Chayka"],
        [path.join(previous, "Project Chayka.exe"), "previous"],
        [path.join(h.root, "Project Chayka.exe"), "same"],
        [path.join(h.root, "change.js"), "old"],
        [path.join(h.dir, "career.json"), "career"],
        [path.join(h.dir, "custom.png"), "custom"],
      ];
      for (const [file, content] of preserved) fs.writeFileSync(file, content);
      const checkPreserved = () => {
        for (const [file, content] of preserved)
          assert.equal(fs.readFileSync(file, "utf8"), content);
      };
      const [, pkg, change, added] = h.files;
      let partial,
        interrupted = false;
      h.onRange = (offset) => {
        if (offset !== change.offset) return;
        partial = path.join(
          parent,
          fs.readdirSync(parent).find((n) => n !== path.basename(previous)),
        );
        assert.equal(
          JSON.parse(fs.readFileSync(path.join(partial, pkg.name), "utf8")).version,
          tagName.slice(1),
        );
        assert.equal(fs.existsSync(path.join(partial, ".complete")), false);
        if (failure === "connection reset") {
          interrupted = true;
          throw Object.assign(Error("connection reset"), { code: "ECONNRESET" });
        }
      };
      const write = fs.writeFileSync;
      const writer = t.mock.method(fs, "writeFileSync", (file, bytes, options) => {
        if (failure === "disk full" && partial && file === path.join(partial, change.name)) {
          write(file, bytes.subarray(0, 1), options);
          interrupted = true;
          throw Object.assign(Error("disk full"), { code: "ENOSPC" });
        }
        return write(file, bytes, options);
      });
      await h.action("connect");
      const result = await h.action("update");
      writer.mock.restore();
      assert.equal(interrupted, true);
      assert.match(result.message, /stopped/);
      assert.equal(result.busy, false);
      assert.equal(result.transfer, undefined);
      assert.deepEqual(h.ranges, [pkg.offset, change.offset]);
      assert.deepEqual(fs.readdirSync(parent), [path.basename(previous)]);
      assert.equal(h.shortcut, undefined);
      assert.deepEqual(h.launch, []);
      assert.equal(h.quit, false);
      checkPreserved();

      h.onRange = undefined;
      h.ranges.length = 0;
      await h.action("update");
      assert.deepEqual(h.ranges, [pkg.offset, change.offset, added.offset]);
      assert.deepEqual(h.launch, [h.shortcut]);
      assert.equal(h.quit, true);
      const ready = path.dirname(h.shortcut);
      assert.equal(fs.readFileSync(path.join(ready, ".complete"), "utf8"), "Project Chayka");
      assert.equal(fs.readFileSync(path.join(ready, change.name), "utf8"), "new");
      checkPreserved();
    },
  );
}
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
test("inventory preview cancels before staging and a matching plan needs no extra approval", async (t) => {
  const h = harness(t);
  require("../../src/main/chayka-cleanup.cjs").record(h.root);
  await h.action("connect");
  h.answers = [1];
  await h.action("update");
  assert.equal(fs.existsSync(path.join(h.dir, "Programs")), false);
  assert.deepEqual(h.ranges, []);
  h.answers = [0, 1];
  await h.action("update");
  assert.deepEqual(
    h.ranges,
    h.files.slice(1).map((e) => e.offset),
  );
  assert.equal(h.quit, false);
});
for (const damage of ["modified", "missing"])
  test("reconfirm and repair " + damage + " local file despite matching receipt", async (t) => {
    const h = harness(t);
    require("../../src/main/chayka-cleanup.cjs").record(h.root);
    const exe = path.join(h.root, h.files[0].name);
    if (damage === "modified") fs.writeFileSync(exe, "fake");
    else fs.unlinkSync(exe);
    await h.action("connect");
    h.answers = [0, 1];
    await h.action("update");
    assert.deepEqual(h.ranges, []);
    assert.deepEqual(fs.readdirSync(path.join(h.dir, "Programs", "Project Chayka")), []);
    await h.action("update");
    assert.deepEqual(
      h.ranges,
      h.files.map((e) => e.offset),
    );
    assert.equal(fs.readFileSync(h.shortcut, "utf8"), "same");
    if (damage === "modified") assert.equal(fs.readFileSync(exe, "utf8"), "fake");
    else assert.equal(fs.existsSync(exe), false);
  });
test("unreadable inventory falls back to verified staging", async (t) => {
  const h = harness(t);
  fs.writeFileSync(path.join(h.root, ".chayka-inventory.gz"), "broken");
  await h.action("connect");
  await h.action("update");
  assert.equal(h.quit, true);
  assert.deepEqual(
    h.ranges,
    h.files.slice(1).map((e) => e.offset),
  );
});

test("verify the installed release without staging, replacing files or switching builds", async (t) => {
  const h = harness(t, tagName.slice(1));
  await h.action("connect");
  const pkg = path.join(h.root, "resources", "app", "package.json");
  fs.mkdirSync(path.dirname(pkg), { recursive: true });
  fs.writeFileSync(pkg, JSON.stringify({ version: tagName.slice(1) }));
  const changed = path.join(h.root, "change.js"),
    added = path.join(h.root, "added.js");
  fs.writeFileSync(changed, "new");
  fs.writeFileSync(added, "added");
  require("../../src/main/chayka-cleanup.cjs").record(h.root);
  const previous = path.join(h.dir, "Programs", "Project Chayka", "build-abc123");
  fs.mkdirSync(previous, { recursive: true });
  fs.writeFileSync(path.join(previous, "previous"), "working");
  assert.equal((await h.action("check")).tag, null);
  assert.match((await h.action("verify")).message, /All 4 listed files match/);
  assert.equal(h.target, tagName);
  fs.writeFileSync(changed, "bad");
  fs.unlinkSync(added);
  assert.match((await h.action("verify")).message, /2 of 4 files missing or different.*Releases/);
  assert.equal(fs.readFileSync(changed, "utf8"), "bad");
  assert.equal(fs.existsSync(added), false);
  assert.equal(fs.readFileSync(path.join(h.root, "obsolete.js"), "utf8"), "old");
  assert.deepEqual(fs.readdirSync(path.dirname(previous)), [path.basename(previous)]);
  assert.equal(fs.readFileSync(path.join(previous, "previous"), "utf8"), "working");
  assert.deepEqual(h.ranges, []);
  assert.equal(h.shortcut, undefined);
  assert.equal(h.quit, false);
});
test("verification can be declined and never falls forward to a newer release", async (t) => {
  const h = harness(t);
  await h.action("connect");
  h.answers = [1];
  const cancelled = await h.action("verify");
  assert.equal(cancelled.tag, tagName);
  assert.match(cancelled.message, /cancelled/);
  assert.equal(h.target, undefined);
  h.offline = true;
  assert.match((await h.action("verify")).message, /Could not verify/);
  assert.equal(h.target, "v0.5.4-beta.4");
  h.offline = false;
  h.releaseTag = tagName;
  assert.match((await h.action("verify")).message, /Could not verify/);
  h.releaseTag = undefined;
  assert.match((await h.action("verify")).message, /Could not verify/);
  assert.deepEqual(h.ranges, []);
  assert.equal(fs.existsSync(path.join(h.dir, "Programs")), false);
  assert.equal(h.quit, false);
});
test("verification rejects a linked parent even when the external bytes match", async (t) => {
  const h = harness(t, tagName.slice(1));
  await h.action("connect");
  const external = path.join(h.dir, "outside");
  fs.mkdirSync(path.join(external, "app"), { recursive: true });
  fs.writeFileSync(
    path.join(external, "app", "package.json"),
    JSON.stringify({ version: tagName.slice(1) }),
  );
  fs.symlinkSync(external, path.join(h.root, "resources"), "junction");
  assert.match((await h.action("verify")).message, /3 of 4 files missing or different/);
});

function interrupt(h) {
  const parent = path.join(h.dir, "Programs", "Project Chayka");
  const before = new Set(fs.readdirSync(parent));
  const run = require("node:child_process").spawnSync(
    process.execPath,
    [
      "-e",
      `
      const {stageUpdate} = require(process.argv[1]);
      const options = JSON.parse(process.argv[2]);
      stageUpdate({...options, protectedPaths:null, approve:()=>true,
        range:()=>Buffer.from(JSON.stringify({version:options.version})),
        progress(){process.exit(73)}
      }).catch(e=>{console.error(e);process.exitCode=1});
    `,
      require.resolve("../../src/main/chayka-files.cjs"),
      JSON.stringify({ root: h.root, parent, files: h.files, version: tagName.slice(1) }),
    ],
    { timeout: 15000, windowsHide: true, encoding: "utf8" },
  );
  assert.equal(run.status, 73, run.stderr);
  const stage = path.join(
    parent,
    fs.readdirSync(parent).find((n) => !before.has(n)),
  );
  assert.equal(fs.existsSync(path.join(stage, ".complete")), false);
  assert.equal(fs.existsSync(path.join(stage, h.files[1].name)), true);
  return stage;
}
test("Update reclaims a dead updater's verified incomplete stage, preserving live and installed builds", async (t) => {
  const h = harness(t);
  const parent = path.join(h.dir, "Programs", "Project Chayka");
  const previous = path.join(parent, "build-abc123");
  fs.mkdirSync(previous, { recursive: true });
  fs.writeFileSync(path.join(previous, ".complete"), "Project Chayka");
  const orphan = interrupt(h);
  const shortcut = interrupt(h),
    custom = interrupt(h);
  h.link = path.join(shortcut, h.files[0].name);
  const link = path.join(
    h.dir,
    "Microsoft",
    "Windows",
    "Start Menu",
    "Programs",
    "Project Chayka.lnk",
  );
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.writeFileSync(link, "fake shortcut");
  fs.writeFileSync(
    path.join(h.dir, "art.json"),
    JSON.stringify({ folder: path.join(custom, "resources") }),
  );
  await h.action("connect");
  const { stageUpdate } = require("../../src/main/chayka-files.cjs");
  let live;
  await stageUpdate({
    root: h.root,
    parent,
    files: h.files,
    version: tagName.slice(1),
    protectedPaths: null,
    async approve() {
      live = path.join(
        parent,
        fs
          .readdirSync(parent)
          .find((n) => ![previous, orphan, shortcut, custom].includes(path.join(parent, n))),
      );
      await h.action("update");
      assert.equal(fs.existsSync(orphan), false);
      for (const stage of [live, shortcut, custom])
        assert.equal(fs.readFileSync(path.join(stage, h.files[0].name), "utf8"), "same");
      assert.equal(fs.readFileSync(path.join(previous, ".complete"), "utf8"), "Project Chayka");
      assert.equal(fs.existsSync(path.join(path.dirname(h.shortcut), ".chayka-stage.json")), false);
      return false;
    },
  });
  assert.equal(fs.existsSync(live), false);
});
test("retry leaves unknown, completed, edited, linked and mismatched stages untouched", async (t) => {
  const h = harness(t);
  const parent = path.join(h.dir, "Programs", "Project Chayka");
  fs.mkdirSync(parent, { recursive: true });
  const exe = h.files[0].name;
  const unknown = interrupt(h),
    complete = interrupt(h),
    modified = interrupt(h),
    extra = interrupt(h),
    linked = interrupt(h),
    junction = interrupt(h),
    invalid = interrupt(h);
  const outside = path.join(h.dir, "unrelated");
  fs.renameSync(path.join(junction, "resources"), outside);
  fs.symlinkSync(outside, path.join(junction, "resources"), "junction");
  fs.unlinkSync(path.join(unknown, ".chayka-stage.json"));
  fs.writeFileSync(path.join(complete, ".complete"), "Project Chayka");
  fs.writeFileSync(path.join(modified, exe), "edit");
  fs.writeFileSync(path.join(extra, "career.json"), "user");
  fs.linkSync(path.join(linked, exe), path.join(h.dir, "backup"));
  fs.writeFileSync(path.join(invalid, ".chayka-stage.json"), "{}");
  h.files[3].sha = createHash("sha256").update("other").digest("hex");
  const different = interrupt(h);
  h.files[3].sha = createHash("sha256").update("added").digest("hex");
  await h.action("connect");
  await h.action("update");
  assert.equal(h.quit, true);
  for (const stage of [unknown, complete, modified, extra, linked, junction, invalid, different]) {
    assert.equal(
      fs.readFileSync(path.join(stage, exe), "utf8"),
      stage === modified ? "edit" : "same",
    );
    assert.equal(fs.existsSync(path.join(stage, h.files[1].name)), true);
  }
  assert.equal(fs.readFileSync(path.join(extra, "career.json"), "utf8"), "user");
});

test("a running stage is never reclaimed even when its original updater has exited", async (t) => {
  const h = harness(t);
  const parent = path.join(h.dir, "Programs", "Project Chayka");
  fs.mkdirSync(parent, { recursive: true });
  const root = interrupt(h);
  const { stageUpdate } = require("../../src/main/chayka-files.cjs");
  const result = await stageUpdate({
    root,
    parent,
    files: h.files,
    version: tagName.slice(1),
    approve: () => false,
  });
  assert.equal(result, null);
  assert.equal(fs.readFileSync(path.join(root, h.files[0].name), "utf8"), "same");
});
