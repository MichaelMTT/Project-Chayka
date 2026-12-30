// After npm run build:game, run electron tests/electron/waiverAction.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow } = require("electron");

app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-waivers-")));

async function test() {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { addDays, overall, roster } = await import("../../src/renderer/sim/franchise/core.mts");
  const { needsWaivers } = await import("../../src/renderer/sim/franchise/market.mts");
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 26 });
  const [profile, row, exempt, injured, protectedPlayer] = roster(l, l.user)
    .filter((p) => p.position !== "G" && p.contract)
    .sort((a, b) => overall(b) - overall(a))
    .slice(0, 5);

  for (const p of [profile, row, injured, protectedPlayer]) {
    p.firstDeal = { age: 25, season: l.season - 2 };
    delete p.contract.clause;
    p.injury = null;
    assert.ok(needsWaivers(l, p));
  }
  exempt.firstDeal = { age: 18, season: l.season };
  exempt.contract.entry = true;
  delete exempt.contract.clause;
  exempt.injury = null;
  assert.equal(needsWaivers(l, exempt), false);
  injured.injury = { description: "Bruised leg", until: addDays(l.date, 10) };
  protectedPlayer.contract.clause = { kind: "NMC" };

  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    show: false,
    webPreferences: { backgroundThrottling: false },
  });
  const wc = win.webContents;
  const errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  const run = (code) => wc.executeJavaScript("(async () => {" + code + "})()");
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
      window.wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      window.until = async (read) => {
        for (let i = 0; i < 200; i++) {
          const value = read();
          if (value) return value;
          await wait(25);
        }
        throw Error(document.body.innerText.slice(0, 1000));
      };
      window.button = (name, root = document) => root && [...root.querySelectorAll("button")]
        .find((b) => b.offsetParent && b.textContent.trim() === name);
      window.press = async (name, root) => {
        const b = await until(() => button(name, root));
        b.focus();
        b.click();
      };
      window.playerNameButton = (name) => [...document.querySelectorAll('[aria-label="Players"] table .fx-name')]
        .find((b) => [...b.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent === name));
      window.playerRow = (name) => playerNameButton(name)?.closest("tr") ?? null;
      window.profile = () => document.querySelector(".fx-playerpage");
      window.db = (mode, operation) => new Promise((resolve, reject) => {
        const open = indexedDB.open("project-chayka", 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("careers", mode);
          const request = operation(tx.objectStore("careers"));
          tx.oncomplete = () => { open.result.close(); resolve(request.result); };
          tx.onabort = () => { open.result.close(); reject(tx.error); };
        };
      });
      await until(() => button("Continue") || document.body.innerText.includes("No careers yet"));
    `);
  }
  const saved = () => run('return (await db("readonly", (store) => store.getAll()))[0]');
  const openRoster = () =>
    run(
      'await press("Roster"); await until(() => document.querySelector(\'[aria-label="Players"] table\'))',
    );
  async function openPlayer(p) {
    await run(
      `const player = await until(() => playerNameButton(${JSON.stringify(p.name)})); player.focus(); player.click(); await until(profile)`,
    );
  }
  const status = (message) =>
    run(
      `await until(() => document.querySelector(".fx-message[role=status]")?.textContent.includes(${JSON.stringify(message)}))`,
    );
  async function prompt(root, p) {
    await run(
      `await press("Assign to AHL", ${root}); await until(() => button("Place on waivers", ${root}))`,
    );
    const question = await run(`return ${root}.querySelector(".fx-sure").textContent`);
    assert.ok(question.includes(p.name));
    assert.match(question, /Another team may claim them/);
    assert.equal(await run("return document.activeElement.textContent"), "Cancel");
  }

  await load();
  await run(`await db("readwrite", (store) => store.add(${JSON.stringify(l)}))`);
  await load();
  await run('await press("Continue"); await press("Saved")');
  await status("Career saved.");
  await openRoster();
  await run(`
    window.careerWrites = 0;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "careers") careerWrites++;
      return put.apply(this, args);
    };
  `);
  const before = await saved();
  const playerRow = (p) => `playerRow(${JSON.stringify(p.name)})`;
  for (const [p, reason] of [
    [injured, "Injured"],
    [protectedPlayer, "No-movement clause"],
  ]) {
    const assertBlocked = async (root) => {
      const blocked = await run(`
        const b = button("Assign to AHL", ${root});
        return [b?.disabled, document.getElementById(b?.getAttribute("aria-describedby"))?.textContent];
      `);
      assert.deepEqual(blocked, [true, reason]);
    };
    await assertBlocked(playerRow(p));
    await openPlayer(p);
    await assertBlocked("profile()");
    await run('await press("Back", profile()); await until(() => !profile())');
  }

  await prompt(playerRow(row), row);
  await run(
    `await press("Cancel", ${playerRow(row)}); await until(() => button("Assign to AHL", ${playerRow(row)}))`,
  );
  assert.equal(await run("return document.activeElement.textContent"), "Assign to AHL");
  await openPlayer(profile);
  await prompt("profile()", profile);
  wc.focus();
  wc.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
  wc.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
  await run('await until(() => document.activeElement === button("Assign to AHL", profile()))');
  await prompt("profile()", profile);
  assert.equal(await run("return careerWrites"), 0);
  assert.deepEqual(await saved(), before);

  // Two immediate activations must still create exactly one waiver entry.
  await run('const b = button("Place on waivers", profile()); b.click(); b.click()');
  await status(profile.name + " is on waivers. AHL assignment is pending clearance.");
  assert.ok(await run('return profile().textContent.includes("On waivers")'));
  await run('await press("Back", profile()); await until(() => !profile())');
  assert.ok(await run(`return ${playerRow(profile)}.textContent.includes("On waivers")`));
  await prompt(playerRow(row), row);
  await run(`await press("Place on waivers", ${playerRow(row)})`);
  await status(row.name + " is on waivers. AHL assignment is pending clearance.");
  await openPlayer(exempt);
  await run('await press("Assign to AHL", profile())');
  await status(exempt.name + " assigned to the AHL.");
  assert.ok(
    await run(
      'return !!button("Recall to NHL", profile()) && !profile().querySelector(".fx-sure")',
    ),
  );

  await run('await press("Saved")');
  await status("Career saved.");
  await load();
  await run('await press("Continue")');
  await openRoster();
  for (const p of [profile, row]) {
    assert.ok(await run(`return ${playerRow(p)}.textContent.includes("On waivers")`));
  }
  const reopened = await saved();
  for (const p of [profile, row]) {
    assert.deepEqual(
      reopened.waivers.filter((w) => w.playerId === p.id),
      [{ playerId: p.id, clubId: l.user, date: before.date, claims: [] }],
    );
    assert.equal(reopened.players[p.id].status, "club");
  }
  assert.equal(reopened.players[exempt.id].status, "minors");
  assert.equal(
    reopened.waivers.some((w) => w.playerId === exempt.id),
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Waivers: roster and profile confirm, cancel, block, and reopen; exempt assignment reopens.",
  );
}

app
  .whenReady()
  .then(test)
  .then(
    () => app.exit(0),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
