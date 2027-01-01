// Run after build:game with Electron. Only generated data, in an isolated Chromium profile.
const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-offer-"));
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
    const [partner, b] = l.clubs.filter((c) => c.id !== l.user).map((c) => c.id);
    const deal = (to, id) => ({
      id,
      date: l.date,
      clubs: [partner, to],
      players: [partner, to].map((club) => [
        roster(l, club).find((p) => !p.contract.clause && p.position !== "G").id,
      ]),
      picks: [[], []],
    });
    const d = deal(l.user, "mine"),
      other = deal(b, "other");
    l.offers = [d, other];
    const { viewerKnowledge } =
      await import("../../src/renderer/sim/franchise/viewerKnowledge.mts");
    const evidence = viewerKnowledge(l, l.players[d.players[0][0]]);
    assert.ok(evidence);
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
    const read = () =>
      run(
        `new Promise(resolve=>{const r=indexedDB.open('project-chayka',1);r.onsuccess=()=>{const q=r.result.transaction('careers').objectStore('careers').get('${l.id}');q.onsuccess=()=>{r.result.close();resolve([q.result.offers.map(o=>o.id),q.result.players['${d.players[0][0]}'].clubId,(q.result.closedOffers??[]).map(o=>o.id)])}}})`,
      );
    for (const via of ["Trades", "Decisions"])
      for (const action of ["Decline", "Accept"]) {
        await install();
        await load();
        await click("Continue");
        if (via === "Trades") {
          await click("Trades");
          await click("Offers (1)");
          assert.equal(await run("document.querySelectorAll('.fx-offers section').length"), 1);
        } else {
          await click("Answer");
          await wait("!!document.querySelector('.fx-answer button.primary')");
        }
        const summary = await run(
          "document.querySelector('.fx-offers section, .fx-answer').innerText",
        );
        assert.ok(summary.includes(evidence.label), summary);
        await click(action);
        if (action === "Accept") await click("Confirm trade");
        await pause(550);
        const state = await read();
        console.log(via, action, state);
        assert.equal(state[1], action === "Decline" ? partner : l.user);
        if (action === "Decline") {
          assert.deepEqual(state[0], ["other"]);
          await load();
          await click("Continue");
          assert.deepEqual((await read())[2], ["mine"]);
        }
      }
    w.destroy();
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
