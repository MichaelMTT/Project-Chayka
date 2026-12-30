// Run after build:game with Electron. Only generated data, in an isolated Chromium profile.
const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-jobs-"));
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
    const { l, x, a, b, summer } = await require("../js/jobFixture.cjs")();
    let source = x.issueInvitation(l);
    const pathToPage = path.resolve(__dirname, "../../dist/franchise/franchise.html");
    const load = async () => {
      await w.loadFile(pathToPage);
      await ready();
    };
    const click = async (name) => {
      const q = `[...document.querySelectorAll("button")].find(t=>t.textContent.trim().toLowerCase()===${JSON.stringify(name.toLowerCase())}||t.getAttribute("aria-label")===${JSON.stringify(name)})`;
      await wait("!!" + q);
      await run(q + ".click()");
      await pause(280);
    };
    await load();
    const install = () =>
      run(
        `new Promise(resolve=>{const r=indexedDB.open('project-chayka',1);r.onsuccess=()=>{const tx=r.result.transaction('careers','readwrite');tx.objectStore('careers').put(${JSON.stringify(source)});tx.oncomplete=()=>{r.result.close();resolve(true)}}})`,
      );
    const read = () =>
      run(
        `new Promise(resolve=>{const r=indexedDB.open('project-chayka',1);r.onsuccess=()=>{const q=r.result.transaction('careers').objectStore('careers').get('${l.id}');q.onsuccess=()=>{r.result.close();resolve(q.result)}}})`,
      );
    const snap = async (name, width = 1440, height = 900, zoom = 1) => {
      wc.setZoomFactor(zoom);
      w.setContentSize(width, height + 1);
      await pause(250);
      w.setContentSize(width, height);
      await pause(700);
      const pic = await wc.capturePage({ stayHidden: true });
      fs.writeFileSync(path.join(profile, name + ".png"), pic.toPNG());
      fs.writeFileSync(path.join(profile, name + "-small.png"), pic.resize({ width: 680 }).toPNG());
      assert.equal(await run("document.documentElement.scrollWidth-innerWidth"), 0);
    };
    const open = async () => {
      await install();
      await load();
      await click("Continue");
      await click("Front office");
      await wait("!!document.querySelector('[aria-label=\"GM invitation\"]')");
    };
    const accept = async () => {
      await click("Review offer");
      const nav = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error("No reload after acceptance")), 8000);
        wc.once("did-finish-load", () => {
          clearTimeout(timeout);
          resolve();
        });
      });
      await click("Accept job");
      await nav;
      await ready();
      return read();
    };
    console.log("Evidence", profile);
    await open();
    await click("Review offer");
    await click("Cancel");
    assert.equal((await read()).user, a);
    await click("Decline");
    await pause(400);
    assert.equal((await read()).employment.declined, l.season);
    await open();
    await snap("156-invitation");
    const next = await accept();
    assert.equal(next.user, b);
    await click("Continue");
    await wait("document.body.innerText.includes('Training camp')");
    await pause(500);
    summer(next, a);
    source = x.issueInvitation(next);
    await open();
    await snap("156-return", 1024, 768, 1.25);
    const again = await accept();
    assert.equal(again.user, a);
    await click("My Career");
    await pause(600);
    for (const id of [b, a]) {
      const name = x.clubName(x.clubOf(l, id));
      const menu =
        "[...document.querySelectorAll('select')].find(x=>x.options[0]?.text==='All clubs')";
      await run(
        "(()=>{const s=" +
          menu +
          ";s.selectedIndex=[...s.options].findIndex(o=>o.text===" +
          JSON.stringify(name) +
          ");s.dispatchEvent(new Event('change',{bubbles:true}))})()",
      );
      await wait("document.body.innerText.includes('28 games')");
      await pause(300);
      const rows = await run(
        "[...document.querySelectorAll('.cb-season summary')].map(e=>e.innerText)",
      );
      assert.equal(rows.length, id === b ? 1 : 2, JSON.stringify(rows));
      assert.ok(
        rows.every((row) => row.includes(name)),
        JSON.stringify(rows),
      );
      if (id === b) await snap("156-board");
    }
    console.log("Verified cancel, decline, both moves, reload and club-specific seasons");
    w.destroy();
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
