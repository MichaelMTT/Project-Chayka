// After build:game, run electron tests/electron/openingAwards.cjs. No real profiles or roster files.
const assert = require("node:assert/strict");
const { app, BrowserWindow } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-opening-awards-")));
app.disableHardwareAcceleration();
async function verify() {
  const { defaultConfig, createLeague } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { blank } = await import("../../src/renderer/sim/franchise/records.mts");
  const { roster } = await import("../../src/renderer/sim/franchise/core.mts");
  const league = createLeague({ ...defaultConfig(), seed: 47 });
  const [starter, backup] = roster(league, league.user).filter((p) => p.position === "G");
  const w = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    show: false,
    webPreferences: { backgroundThrottling: false, offscreen: true },
  });
  const run = (s) => w.webContents.executeJavaScript("(async()=>{" + s + "})()");
  const load = async () => {
    await w.loadFile(path.resolve("dist/franchise/franchise.html"));
    w.webContents.setZoomFactor(1.25);
    await run(`window.pause=()=>new Promise(resolve=>setTimeout(resolve,60));
 window.until=async f=>{for(let i=0;i<160;i++){if(f())return;await pause()}throw Error(document.body.innerText.slice(0,500))};
 window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetWidth&&b.textContent.trim()===t);
 window.press=async t=>{await until(()=>button(t));button(t).click();await pause()};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  };
  await load();
  for (const played of [false, true]) {
    if (played)
      league.stats[starter.id] = {
        ...blank(league.season, false, league.user),
        gp: 1,
        sa: 30,
        ga: 2,
      };
    await run(`await new Promise((resolve,reject)=>{const req=indexedDB.open("project-chayka",1);req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").put(${JSON.stringify(league)});tx.oncomplete=()=>{req.result.close();resolve()};tx.onabort=()=>reject(tx.error)}})`);
    await load();
    const { race, detail, fit } =
      await run(`await press("Continue");await press("League");await press("Awards");
 const pick=()=>[...document.querySelectorAll(".fx-racelist button")].find(b=>b.textContent.includes("Top goalie"));
 await until(pick);pick().click();await pause();
 const label=pick().querySelector("small");
 return {race:pick().innerText,detail:document.querySelector("main").innerText,fit:label.scrollWidth<=label.clientWidth+1}`);
    if (played) {
      assert.ok(race.includes(starter.name));
      assert.ok(race.includes(".933"));
      assert.ok(detail.includes("Early results."));
    } else {
      assert.match(race, /No goalie results yet/);
      assert.ok(fit);
      assert.match(detail, /plays and faces a shot/);
      assert.ok(!race.includes(starter.name));
    }
    assert.ok(!race.includes(backup.name));
    console.log("PASS", race);
  }
}
app
  .whenReady()
  .then(verify)
  .then(
    () => app.exit(0),
    (err) => {
      console.error(err);
      app.exit(1);
    },
  );
