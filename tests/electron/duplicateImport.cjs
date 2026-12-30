// After npm run build:game, run electron tests/electron/duplicateImport.cjs --smoke.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");

assert.ok(process.argv.includes("--smoke"), "Use --smoke to open with a disposable profile");

async function test(win) {
  const profile = app.getPath("userData");
  win.setContentSize(1024, 768);
  const wc = win.webContents;
  const errors = [];
  wc.on("console-message", (event) => {
    if (event.level === "error") errors.push(event.message);
  });
  const run = (code) => wc.executeJavaScript(`(async()=>{${code}})()`);
  const load = async () => {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
window.until = async (condition) => {
  for (let i = 0; i < 300; i++) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw Error(document.body.innerText.slice(0, 600));
};
window.button = (text, root = document) => [...root.querySelectorAll("button")].find(
  (b) => b.textContent.trim() === text
);
window.modal = () => document.querySelector('dialog[open][role="alertdialog"]');
window.database = (stores, mode, read) => new Promise((resolve, reject) => {
  const req = indexedDB.open("project-chayka", 1);
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
    const db = req.result;
    const tx = db.transaction(stores, mode);
    const requests = read(tx);
    tx.oncomplete = () => { db.close(); resolve(requests.map((r) => r.result)); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  };
});
await until(() => button("Continue") || document.body.innerText.includes("No careers yet"));`);
  };
  const focus = () => run("return document.activeElement.textContent.trim()");
  const waitForFocus = (label) =>
    run(
      `await until(() => document.activeElement.textContent.trim() === ${JSON.stringify(label)});`,
    );

  const cdp = (method, params) => wc.debugger.sendCommand(method, params);
  async function pressKey(key, windowsVirtualKeyCode, modifiers = 0) {
    const params = { key, code: key, windowsVirtualKeyCode, modifiers };
    const down = key === "Enter" ? { type: "keyDown", text: "\r" } : { type: "rawKeyDown" };
    await cdp("Input.dispatchKeyEvent", { ...down, ...params });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...params });
  }

  const { l } = await require("../fixtures/shortBracket.cjs")();
  l.date = l.schedule.find((g) => [g.home, g.away].includes(l.user)).date;
  const original = l.config.name;
  const replacement = "Imported fixture";
  const file = path.join(profile, "replacement.json");
  fs.writeFileSync(file, JSON.stringify({ ...l, config: { ...l.config, name: replacement } }));

  const snapshot = () =>
    run(`return database(["careers", "backups"], "readonly", (tx) => [
      tx.objectStore("careers").getAll(), tx.objectStore("backups").getAll(),
    ]);`);
  await load();
  await run(`await database(["careers"], "readwrite", (tx) => [
    tx.objectStore("careers").add(${JSON.stringify(l)}),
  ]);`);
  await load();
  wc.debugger.attach("1.3");
  await cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
  const before = await snapshot();
  assert.equal(before[0][0].config.name, original);
  const openImport = async () => {
    // Supply the chooser result without opening an OS window. Start with another control focused.
    await run('button("New career").focus()');
    const { root } = await cdp("DOM.getDocument");
    const { nodeId } = await cdp("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: 'input[type="file"]',
    });
    await cdp("DOM.setFileInputFiles", { nodeId, files: [file] });
    await run("await until(() => modal())");
    await waitForFocus("Cancel");
  };
  const assertCycle = async (modifiers) => {
    await pressKey("Tab", 9, modifiers);
    assert.equal(await focus(), "Replace it");
    await pressKey("Tab", 9, modifiers);
    assert.equal(await focus(), "Cancel");
  };
  await openImport();
  await assertCycle(0);
  await assertCycle(8);
  const capture = async (name) => {
    await win.capturePage(undefined, { stayHidden: true });
    await new Promise((resolve) => setTimeout(resolve, 250));
    const image = await win.capturePage(undefined, { stayHidden: true });
    assert.ok(!image.isEmpty());
    const screenshot = path.join(profile, name);
    fs.writeFileSync(screenshot, image.toPNG());
    console.log(screenshot);
  };
  if (process.argv.includes("--screenshots")) await capture("duplicate-import.png");
  assert.equal(
    await run(
      `button("New career").focus(); return document.activeElement === button("Cancel", modal());`,
    ),
    true,
  );
  assert.deepEqual(await snapshot(), before);
  await pressKey("Escape", 27);
  await run("await until(() => !modal())");
  await waitForFocus("Import a career");
  assert.deepEqual(await snapshot(), before);

  await openImport();
  await pressKey("Enter", 13);
  await run("await until(() => !modal())");
  await waitForFocus("Import a career");
  assert.deepEqual(await snapshot(), before);

  await openImport();
  await pressKey("Tab", 9);
  await pressKey("Enter", 13);
  await run(`await until(async () => {
    const [careers] = await database(["careers"], "readonly", (tx) => [tx.objectStore("careers").getAll()]);
    return careers[0]?.config.name === ${JSON.stringify(replacement)};
  });`);
  const [[stored], backups] = await snapshot();
  assert.equal(stored.id, l.id);
  assert.equal(stored.config.name, replacement);
  const replaced = backups.filter((b) => b.why === "replaced");
  assert.equal(replaced.length, 1);
  assert.deepEqual(replaced[0].league, before[0][0]);
  await load();
  assert.ok(await run(`return document.body.innerText.includes(${JSON.stringify(replacement)});`));
  await run(`
button("Continue").click();
await until(() => button("Watch game"));
button("Watch game").click();
await until(() => button("Leave", document.querySelector(".mx-controls") ?? document));
const opener = button("Leave", document.querySelector(".mx-controls"));
opener.focus();
opener.click();
await until(() => modal());
`);
  await waitForFocus("Cancel");
  await pressKey("Tab", 9);
  assert.equal(await focus(), "Leave");
  await pressKey("Tab", 9, 8);
  assert.equal(await focus(), "Cancel");
  await run('window.addEventListener("keydown", () => { window.viewerKey = true; })');
  await pressKey("h", 72);
  assert.ok(await run("return !window.viewerKey && Boolean(modal())"));
  await pressKey("k", 75, 2);
  assert.ok(await run("return !window.viewerKey && Boolean(modal())"));
  if (process.argv.includes("--screenshots")) await capture("leave-game.png");
  await pressKey("Escape", 27);
  await run("await until(() => !modal())");
  await waitForFocus("Leave");
  assert.ok(await run('return document.activeElement.closest(".mx-controls") !== null;'));
  assert.deepEqual(errors, []);
  console.log(
    "Duplicate import traps focus, cancels safely, and retains the original after replacement. Escape restores focus in the match viewer.",
  );
}

setTimeout(() => {
  console.error("Electron duplicate import regression timed out.");
  app.exit(1);
}, 60_000).unref();

const smoke = require("../../src/main/chayka-smoke.cjs");
smoke.makeArt = () => {};
smoke.play = async (win) => {
  await test(win);
  app.exit(0);
};
require("../../src/main/chayka.cjs");
