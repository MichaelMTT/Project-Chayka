// After npm run build:game, run electron tests/electron/settingsScope.cjs --smoke.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");
const smoke = require("../../src/main/chayka-smoke.cjs");

assert.ok(process.argv.includes("--smoke"), "Use --smoke to open with a disposable profile");
const withArt = !process.argv.includes("--no-art");
if (!withArt) smoke.makeArt = () => {};

smoke.play = async (win) => {
  const wc = win.webContents;
  const errors = [];
  wc.on("console-message", (event) => {
    if (event.level === "error") errors.push(event.message);
  });
  const run = (code) => wc.executeJavaScript(`(async()=>{${code}})()`);
  const size = async (width, height) => {
    win.setContentSize(width, height);
    await run(`for (let i = 0; i < 100; i++) {
      if (innerWidth === ${width} && innerHeight === ${height}) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    } throw Error("Unexpected viewport " + innerWidth + "×" + innerHeight);`);
  };
  const capture = async (name) => {
    if (!process.argv.includes("--screenshots")) return;
    await win.capturePage(undefined, { stayHidden: true });
    await new Promise((resolve) => setTimeout(resolve, 250));
    const image = await win.capturePage(undefined, { stayHidden: true });
    assert.ok(!image.isEmpty());
    const file = path.join(app.getPath("userData"), `${name}.png`);
    fs.writeFileSync(file, image.toPNG());
    console.log(file);
  };
  const init = () =>
    run(`
    window.until = async (condition) => {
      for (let i = 0; i < 300; i++) {
        if (condition()) return;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw Error(document.body.innerText.slice(0, 600));
    };
    window.click = (text, root = document) => [...root.querySelectorAll("button")].find(
      (button) => button.textContent.trim() === text || button.getAttribute("aria-label") === text
    ).click();
    window.panel = () => document.querySelector("main");
    window.checked = (text) => [...panel().querySelectorAll("label")].find(
      (label) => label.textContent.trim() === text
    ).querySelector("input").checked;
    window.toggle = (text) => [...panel().querySelectorAll("label")].find(
      (label) => label.textContent.trim() === text
    ).querySelector("input").click();
    window.fits = () => panel().scrollWidth <= panel().clientWidth + 1 &&
      panel().scrollHeight <= panel().clientHeight + 1;
    window.verifyApp = () => {
      const text = panel().innerText;
      if (!["Display", "Show a recap", "Artwork", ${JSON.stringify(withArt ? "Test art" : "Choose folder")}, "Controls", "Next highlight"].every(
        (word) => text.includes(word)
      ) || text.includes("Commissioner tools") || !fits()) throw Error(text);
    };
    await until(() => panel()?.innerText.includes("No careers yet") ||
      panel()?.querySelector(".fx-saves li"));
  `);
  const { l } = await require("../fixtures/shortBracket.cjs")();
  await init();
  await run(`await new Promise((resolve, reject) => {
    const req = indexedDB.open("project-chayka", 1);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction("careers", "readwrite");
      tx.objectStore("careers").add(${JSON.stringify(l)});
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    };
  });`);
  await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
  await init();
  await size(1024, 768);
  await run(
    'click("Settings"); await until(() => panel().classList.contains("fx-settings")); verifyApp();',
  );
  await capture("settings-launch-1024");
  await run(`
    toggle("Always reduce interface motion");
    if (checked("Show a recap")) toggle("Show a recap");
    await until(() => document.documentElement.hasAttribute("data-reduce-motion"));
    click("Back to main menu");
    await until(() => document.activeElement.textContent.trim() === "Settings");
    click("Continue");
    await until(() => document.querySelector(".fx-ticker-stop")?.disabled);
    click("Settings");
    await until(() => panel().innerText.includes("Career files and backups"));
    if (!fits() || !panel().innerText.includes("Commissioner tools") ||
      panel().innerText.includes("Team identities") !== ${withArt} ||
      panel().innerText.includes("Always reduce interface motion")) throw Error(panel().innerText);
  `);
  await capture("settings-career-1024");
  await size(1920, 1080);
  await run(`
    click("App settings");
    await until(() => panel().innerText.includes("Always reduce interface motion"));
    verifyApp();
    if (!checked("Always reduce interface motion") || checked("Show a recap"))
      throw Error("App settings did not follow the career");
  `);
  await capture("settings-app-1920");
  await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
  await init();
  await run(`
    click("Settings");
    await until(() => panel().classList.contains("fx-settings"));
    if (!checked("Always reduce interface motion") || checked("Show a recap"))
      throw Error("App settings did not survive a reload");
    toggle("Always reduce interface motion");
    click("Back to main menu");
    await until(() => document.activeElement.textContent.trim() === "Settings");
    click("Continue");
    await until(() => document.querySelector(".fx-ticker-stop"));
  `);
  wc.debugger.attach("1.3");
  await wc.debugger.sendCommand("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await run('await until(() => document.querySelector(".fx-ticker-stop").disabled);');
  assert.deepEqual(errors, []);
  console.log(
    "Launch and career Settings scopes, preference persistence, and OS reduced motion passed.",
  );
  app.exit(0);
};

require("../../src/main/chayka.cjs");
