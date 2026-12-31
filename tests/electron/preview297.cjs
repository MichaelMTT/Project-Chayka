// After a game build, run with Electron. Uses a disposable generated career and a seeded 32-game review.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-204-"));
app.setPath("userData", dir);
async function test() {
  console.log(dir);
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    useContentSize: true,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      preload: path.resolve(__dirname, "../../src/main/chayka-preload.cjs"),
    },
  });
  const wc = win.webContents,
    errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  art.start(win);
  ipcMain.handle("beta:action", () => null);
  const run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
 window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.until=async f=>{for(let i=0;i<200;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(-760))};
 window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
 window.press=async t=>{await until(()=>button(t));button(t).click();await wait(120)};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { savePlan, canPlan } = await import("../../src/renderer/sim/franchise/plans.mts");
  const { setLineLock, setLines } = await import("../../src/renderer/sim/franchise/lines.mts");
  const { roster } = await import("../../src/renderer/sim/franchise/core.mts");
  const original = createLeague({
    ...defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    seed: 5,
    games: 56,
  });
  const p = roster(original, original.user).find(
    (p) => p.position === "LW" && canPlan(original, p),
  );
  delete p.alternate;
  let l = setLineLock(
    setLines(
      savePlan(original, p.id, { where: "club", target: 18 }, undefined, { learning: "C" }),
      null,
    ),
    { unit: "forwards", row: 0, slot: 1 },
    p.id,
  );
  // Exercise load and presentation independently from the match-count test.
  l.players[p.id].plan.learning.games = 32;
  const { blank } = await import("../../src/renderer/sim/franchise/records.mts");
  for (const x of roster(l, l.user))
    l.stats[x.id] = {
      ...blank(l.season, false, l.user),
      gp: 7,
      plusMinus: 4,
      g: 2,
      a: 3,
      toi: 7200,
      sa: 180,
      ga: 14,
      w: 4,
    };
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(
    'await press("Continue");await press("Lines & Systems");await until(()=>document.querySelector(".lineup-card"));await wait(450)',
  );
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
  ]) {
    win.setContentSize(width, height);
    for (const goalie of [false, true]) {
      const data =
        await run(`await wait(300);const cards=[...document.querySelectorAll(".lineup-card")];const hit=cards.find(el=>el.title.includes(${goalie ? '"starter"' : JSON.stringify(p.name)}));if(!hit)throw Error(cards.map(c=>c.title.slice(0,20)).join("|"));hit.dispatchEvent(new MouseEvent("mouseover",{bubbles:true}));hit.querySelector("button.lineup-hit").focus();await wait(300);
const panel=document.querySelector(".fx-preview-flow"),chart=panel.querySelector(".fx-radar, .fx-goalie-grade");
const b=chart.getBoundingClientRect(),end=panel.getBoundingClientRect().bottom;
return [panel.innerText.slice(0,260),Math.round(end-b.bottom),panel.scrollWidth-panel.clientWidth,chart.querySelectorAll(".radar-caption").length,b.width,panel.clientHeight,[...panel.children].map(c=>[c.className,c.offsetHeight])]`);
      console.log(width, goalie, JSON.stringify(data.slice(1)));
      assert.ok(data[4] > 0 && data[2] <= 2 && data[1] >= -1);
      if (goalie) {
        assert.match(data[0], /Goaltending/i);
        assert.doesNotMatch(data[0], /\+\//);
      } else {
        assert.equal(data[3], 6);
        assert.match(data[0], /\+4/);
      }
    }
  }
  assert.deepEqual(errors, []);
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
