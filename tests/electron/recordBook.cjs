// Run after build:game with Electron. Only generated data, in an isolated Chromium profile.
const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-257-"));
app.setPath("userData", profile);
app.setPath("sessionData", profile);
app.commandLine.appendSwitch("disable-background-networking");
app.disableHardwareAcceleration();
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
app
  .whenReady()
  .then(async () => {
    const w = new BrowserWindow({
      show: false,
      width: 1440,
      height: 900,
      useContentSize: true,
      webPreferences: {
        backgroundThrottling: false,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    const wc = w.webContents;
    const run = (code) => wc.executeJavaScript(code);
    const wait = async (condition) => {
      for (let n = 0; n < 90; n++) {
        if (await run(condition)) return;
        await pause(100);
      }
      throw Error(condition + ":" + (await run("document.body.innerText.slice(0,300)")));
    };
    const ready = () => wait("!!document.querySelector('.fx-career-entry:enabled')");
    const { createLeague, defaultConfig } =
      await import("../../src/renderer/sim/franchise/create.mts");
    const { roster } = await import("../../src/renderer/sim/franchise/core.mts");
    const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });
    const { setupFor } = await import("../../src/renderer/sim/franchise/lines.mts");
    const { recordGame } = await import("../../src/renderer/sim/franchise/season.mts");
    const { blank } = await import("../../src/renderer/sim/franchise/records.mts");
    const { quickEngine } = await import("../../scripts/quick.mjs");
    const { feed } = await import("../../src/renderer/sim/franchise/social.mts");
    const p = roster(l, l.user).find((p) => p.position !== "G");
    p.career.push({ ...blank(l.season - 1, false, l.user), gp: 82, g: 22, a: 37 });
    p.served = { [l.user]: { n: 1, from: l.season - 1, g: 22, a: 37, w: 0, no: p.number } };
    let count = 0;
    for (const g of [...l.schedule].sort((a, b) => a.date.localeCompare(b.date))) {
      l.date = g.date;
      const setup = setupFor(l, g);
      const r = await quickEngine.result(setup);
      r.injuries = [];
      r.suspensions = [];
      recordGame(l, g, r, setup);
      count++;
      if (l.recordBook.events.some((e) => e.kind === "milestone")) break;
    }
    assert.equal(feed(l).filter((p) => p.text.includes("reached 100")).length, 1);
    assert.ok(count > 0);
    const load = async () => {
      await w.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
      await ready();
    };
    const click = async (name) => {
      const q = `[...document.querySelectorAll("button")].find(t=>t.textContent.trim()===${JSON.stringify(name)}||t.getAttribute("aria-label")===${JSON.stringify(name)})`;
      await wait("!!" + q);
      await run(q + ".click()");
      await pause(300);
    };
    await load();
    const install = () =>
      run(
        `new Promise(resolve=>{const r=indexedDB.open('project-chayka',1);r.onsuccess=()=>{const tx=r.result.transaction('careers','readwrite');tx.objectStore('careers').put(${JSON.stringify(l)});tx.oncomplete=()=>{r.result.close();resolve(true)}}})`,
      );
    const snap = async (name, width = 1440, height = 900, zoom = 1) => {
      wc.setZoomFactor(zoom);
      w.setContentSize(width, height + 1);
      await pause(320);
      w.setContentSize(width, height);
      await pause(900);
      const pic = await wc.capturePage({ stayHidden: true });
      fs.writeFileSync(path.join(profile, name + ".png"), pic.toPNG());
      fs.writeFileSync(path.join(profile, name + "-small.png"), pic.resize({ width: 700 }).toPNG());
      assert.equal(await run("document.documentElement.scrollWidth-innerWidth"), 0);
    };
    await install();
    await load();
    await click("Continue");
    await click("League");
    await click("History");
    await click("Records");
    await wait("!!document.querySelector('.record-events')");
    await snap("257-league");
    await click("Career");
    assert.ok(
      await run("document.querySelector('.record-book').innerText.includes('Games played')"),
    );
    await click("Game");
    const select = async (i, val) =>
      run(
        "(()=>{let s=document.querySelectorAll('.record-book select')[" +
          i +
          "];s.value=" +
          JSON.stringify(val) +
          ";s.dispatchEvent(new Event('change',{bubbles:true}))})()",
      );
    await select(0, l.user);
    await snap("257-club", 1024, 768, 1.25);
    await select(1, "Playoffs");
    await pause(300);
    assert.ok(
      await run("document.querySelector('.record-book').innerText.includes('No playoff records')"),
    );
    await click("Social");
    await snap("257-social");
    assert.ok(await run("document.body.innerText.includes('reached 100 regular-season games')"));
    console.log("Native screenshots", profile);
    w.destroy();
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
