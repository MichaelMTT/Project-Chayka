// After a game build, run with Electron. Uses a disposable generated career and simulated usage.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-162-"));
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
  const { playWorld } = await import("../../src/renderer/sim/franchise/world.mts");
  const l = createLeague({ ...defaultConfig(), seed: 161, clubs: 8, playoffClubs: 4, games: 28 });
  l.date = "2026-09-21";
  l.phase = "Training camp";
  playWorld(l);
  const p = Object.values(l.players).find((p) => p.status === "pool" && p.position === "LD");
  Object.assign(p, {
    name: "Quinn Winters",
    birth: "2007-02-01",
    status: "rights",
    clubId: l.user,
    drafted: { clubId: l.user, year: l.season, round: 2, overall: 10 },
  });
  const { offerAbroad } = await import("../../src/renderer/sim/franchise/abroad.mts");
  const team = offerAbroad(l, p);
  assert.ok(team);
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  const snap = async (width) => {
    const pic = await wc.capturePage({ stayHidden: true });
    fs.writeFileSync(path.join(dir, width + ".png"), pic.toPNG());
    fs.writeFileSync(path.join(dir, width + "-check.png"), pic.resize({ width: 780 }).toPNG());
  };

  async function show() {
    await load();
    await run(`await press("Continue");
 const inp=document.querySelector('input[aria-label="Find a player or team"]');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(inp,"Quinn Winters");inp.dispatchEvent(new Event("input",{bubbles:true}));
 const target=()=>[...document.querySelectorAll(".quick section button")].find(b=>b.querySelector("strong")?.textContent==="Quinn Winters");
 await until(()=>target());target().click();
 await until(()=>document.querySelector("main [data-affiliation]"));await wait(450)`);
  }
  await show();
  await run(
    `await press("Offer abroad · ${team}");await press("Accept offer");await until(()=>document.body.innerText.includes("One season abroad"));await wait(1200)`,
  );
  await show();
  const panel = await run('return document.querySelector("main [data-affiliation]").innerText');
  assert.ok(
    panel.includes(team) &&
      panel.includes("Rights belong to") &&
      panel.includes("Alpine Pro League"),
    panel,
  );
  await snap("agreement");
  const placed = await run(`return new Promise((resolve,reject)=>{
   const req=indexedDB.open("project-chayka",1);
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{const read=req.result.transaction("careers").objectStore("careers").get(${JSON.stringify(l.id)});read.onsuccess=()=>resolve(read.result);read.onerror=()=>reject(read.error)}})`);
  assert.equal(placed.players[p.id].abroad.team, team);
  placed.date = "2027-02-06";
  placed.phase = "Regular season";
  playWorld(placed);
  const line = placed.world.stats[p.id];
  assert.ok(line.gp > 0 && line.team === team);
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").put(${JSON.stringify(placed)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await show();
  await run('await press("Statistics");await wait(350)');
  const stats = await run(
    'return document.querySelector("main [data-world-progress] tbody").innerText',
  );
  assert.ok(
    stats.includes(team) && stats.includes(String(line.gp)) && stats.includes("Alpine Pro League"),
    stats,
  );
  await snap("production");

  assert.deepEqual(errors, []);
  console.log("Confirmed and reopened");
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
