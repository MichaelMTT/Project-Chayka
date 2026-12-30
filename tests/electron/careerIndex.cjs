// Run electron tests/electron/careerIndex.cjs --smoke with the installed dev dependencies.
// No game build, user profile, asset directory or network is needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow } = require("electron");
assert(process.argv.includes("--smoke"));
const profile = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-index-"));
app.setPath("userData", profile);
app.on("window-all-closed", () => {});

async function test() {
  const { build } = await import("vite");
  const base = path.resolve(__dirname, "../../src/renderer/sim/franchise").replaceAll("\\", "/");
  const entry = path.join(profile, "api.mjs");
  fs.writeFileSync(
    entry,
    ["storage", "create", "scoutViews", "look"]
      .map((name) => 'export * from "' + base + "/" + name + '.mts";')
      .join("\n"),
  );
  await build({
    configFile: false,
    publicDir: false,
    logLevel: "error",
    build: {
      outDir: profile,
      emptyOutDir: false,
      lib: { entry, name: "api", formats: ["iife"], fileName: () => "api.js" },
    },
  });
  const html = path.join(profile, "index.html");
  fs.writeFileSync(html, '<script src="./api.js"></script>');
  const run = async (fn) => {
    const win = new BrowserWindow({ show: false });
    try {
      await win.loadFile(html);
      return await win.webContents.executeJavaScript("(" + fn.toString() + ")()");
    } finally {
      win.destroy();
    }
  };
  const first = await run(async () => {
    const l = api.createLeague({
      ...api.defaultConfig(),
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      seed: 5,
    });
    l.gm = {
      id: crypto.randomUUID(),
      name: "Private Fixture",
      age: 42,
      look: api.lookOf("fixture"),
    };
    const original = JSON.stringify(l);
    const a = api.newCareer(l),
      b = api.newCareer(l);
    const p = Object.values(l.players)[0];
    const scout = (x) => JSON.stringify(api.estimate(x, p, "sample", 80, 50, 1));
    const index = async () => api.listCareerIndex(await api.listLeagues());
    const empty = await index();
    await api.saveLeague(a);
    await api.saveLeague(a);
    await api.backUp(a);
    const initial = await index();
    await api.saveLeague(b);
    const renamed = api.checkLeague(JSON.parse(JSON.stringify(a)));
    renamed.config.name = "Replacement";
    renamed.date = a.schedule.find((g) => g.date > a.date).date;
    await api.saveLeague(api.importedCareer(renamed));
    const after = await index();
    const copies = await api.listBackups(a.id);
    await api.restore(copies[0].key);
    const restored = await index();
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const r = put.apply(this, args);
      if (this.name === "careers") r.onsuccess = () => this.transaction.abort();
      return r;
    };
    const aborted = await api.saveLeague(renamed).then(
      () => false,
      () => true,
    );
    IDBObjectStore.prototype.put = put;
    return {
      independent:
        a.id !== b.id && a.rng === l.rng && scout(a) === scout(l) && scout(b) === scout(l),
      intact: original === JSON.stringify(l),
      private:
        initial[0].gmId === l.gm.id &&
        !JSON.stringify(initial).includes(l.gm.name) &&
        !JSON.stringify(initial).includes(JSON.stringify(l.gm.look)),
      counts: [empty.length, initial.length, after.length, restored.length, copies.length],
      replaced:
        after.find((r) => r.id === a.id).snapshot.date === renamed.date && renamed.date !== a.date,
      reverted: restored.find((r) => r.id === a.id).snapshot.date === a.date,
      atomic:
        aborted &&
        (await api.loadLeague(a.id)).date === a.date &&
        JSON.stringify(await index()) === JSON.stringify(restored),
    };
  });
  assert.deepEqual(first, {
    independent: true,
    intact: true,
    private: true,
    counts: [0, 1, 2, 2, 1],
    replaced: true,
    reverted: true,
    atomic: true,
  });
  const next = await run(async () => {
    const index = async () => api.listCareerIndex(await api.listLeagues());
    const [a, b] = await index();
    const l = await api.loadLeague(a.id);
    const legacy = api.createLeague({
      ...api.defaultConfig(),
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      seed: 5,
    });
    const raw = (value) =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("project-chayka", 1);
        r.onsuccess = () => {
          const t = r.result.transaction("careers", "readwrite");
          t.objectStore("careers").put(value);
          t.oncomplete = () => {
            r.result.close();
            resolve();
          };
          t.onabort = () => reject(t.error);
        };
      });
    await raw(legacy);
    await api.deleteLeague(legacy.id);
    const deleted = (await index()).find((r) => r.id === legacy.id);
    await raw({ id: a.id });
    const damaged = (await index()).find((r) => r.id === a.id);
    await api.saveLeague(l);
    await api.deleteLeague(a.id);
    const archived = (await index()).find((r) => r.id === a.id);
    await api.forgetCareer(a.id);
    await api.forgetCareer(b.id);
    const left = await index();
    await raw(legacy);
    await api.forgetCareer(legacy.id);
    await api.deleteLeague(legacy.id);
    if ((await index()).length) throw Error("Forgotten history reappeared");
    if ((await api.listBackups("")).length) throw Error("Index mixed with backups");
    await api.resetCareerIndex();
    const reset = await index();
    const active = await api.loadLeague(b.id);
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "backups") throw Error("Summary unavailable");
      return put.apply(this, args);
    };
    active.config.name = "Survives a failed summary";
    await api.saveLeague(active);
    IDBObjectStore.prototype.put = put;
    if ((await api.loadLeague(active.id)).config.name !== active.config.name)
      throw Error("Failed summary blocked the primary save");
    await api.saveLeague(active);
    return [
      a.legacy,
      deleted.legacy && deleted.gmId === undefined,
      deleted.status,
      damaged.status,
      archived.gmId === l.gm.id && archived.status,
      left.length,
      reset.length,
      active.id === b.id,
      (await index()).length,
    ];
  });
  assert.deepEqual(next, [false, true, "deleted", "damaged", "deleted", 1, 0, true, 1]);
  console.log(
    "My Career: identity, replacement, rollback, restart, legacy, deletion and reset passed",
  );
}
app
  .whenReady()
  .then(test)
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
