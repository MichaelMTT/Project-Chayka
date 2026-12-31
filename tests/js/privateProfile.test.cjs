const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");

// Exercise the real main entry point without creating a window or opening a career.
async function boot(manifest, smoke = false) {
  const main = require.resolve("../../src/main/chayka.cjs");
  let profile,
    lock,
    updater = false,
    offline,
    ready;
  const app = {
    isPackaged: true,
    setPath(k, v) {
      assert.equal(k, "userData");
      profile = v;
    },
    getPath(k) {
      return k === "userData" ? profile : k;
    },
    requestSingleInstanceLock() {
      lock = profile;
      return true;
    },
    on() {},
    whenReady() {
      return {
        then(f) {
          ready = f;
        },
      };
    },
  };
  const electron = {
    app,
    BrowserWindow: class {
      webContents = { setWindowOpenHandler() {}, on() {} };
      loadFile() {}
    },
    session: {
      defaultSession: { setPermissionRequestHandler() {}, webRequest: { onBeforeRequest() {} } },
    },
    ipcMain: {
      handle(k, fn) {
        assert.equal(k, "beta:action");
        offline = fn();
      },
    },
  };
  const modules = {
    electron,
    "node:path": path,
    "node:fs": { mkdtempSync: (p) => p + "temporary" },
    "../../package.json": manifest,
    "./chayka-art.cjs": { start() {} },
    "./chayka-smoke.cjs": { makeArt() {}, play() {} },
    "./chayka-update.cjs": {
      start() {
        updater = true;
      },
    },
  };
  vm.runInNewContext(fs.readFileSync(main, "utf8"), {
    require: (k) => modules[k],
    __dirname: path.dirname(main),
    process: { argv: smoke ? ["--smoke"] : [] },
  });
  await ready();
  assert.equal(profile, lock);
  return { profile, updater, offline };
}
test("private setup isolates the profile before locking and never launches the release updater", async () => {
  const privateTest = { chaykaPrivate: true };
  assert.deepEqual(await boot(privateTest), {
    profile: path.join("appData", "Project Chayka Private Test"),
    updater: false,
    offline: null,
  });
  assert.deepEqual(await boot({}), {
    profile: path.join("appData", "Project Chayka"),
    updater: true,
    offline: undefined,
  });
  assert.deepEqual(await boot(privateTest, true), {
    profile: path.join("temp", "chayka-smoke-temporary"),
    updater: false,
    offline: null,
  });
});
