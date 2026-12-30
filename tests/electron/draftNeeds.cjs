// After a game build, run with Electron. Uses a disposable generated career and generated scout visits.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-150-"));
app.setPath("userData", dir);
app.disableHardwareAcceleration();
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
  const { scoutDay } = await import("../../src/renderer/sim/franchise/scouting.mts");
  const { clubBoard, needsOf, spotOf } =
    await import("../../src/renderer/sim/franchise/draftRoom.mts");
  const { addDays } = await import("../../src/renderer/sim/franchise/core.mts");
  const l = createLeague({ ...defaultConfig(), seed: 4102, clubs: 8, playoffClubs: 4, games: 28 });
  for (let i = 0; i < 55; i++) {
    l.date = addDays(l.date, 1);
    scoutDay(l);
  }
  // Defence ranks seventh today but fifth in three years. Only goalie is thin later.
  const priorities = clubBoard(l)
    .filter((r) => r.extra > 0)
    .map((r) => r.id);
  assert.deepEqual([...new Set(priorities.map((id) => spotOf(l.players[id])))].sort(), ["D", "G"]);
  assert.deepEqual(
    needsOf(l, l.user)
      .filter((n) => n.level === "Thin")
      .map((n) => n.spot),
    ["G"],
  );
  const first = l.players[clubBoard(l)[0].id].name;
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(
    'await press("Continue");await press("Scouting & Draft");await press("Scout rankings");await until(()=>document.querySelector("[aria-label=Boards] tbody tr"));await document.fonts.ready',
  );
  const board = await run(
    'const table=document.querySelector("[aria-label=Boards] table");return [table.tHead.innerText,table.tBodies[0].rows[0].innerText]',
  );
  assert.ok(board[0].includes("Club") && board[0].includes("All"));
  assert.ok(board[1].includes(first));
  console.log(board);
  assert.ok(
    await run(
      'return [...document.querySelectorAll("[aria-label=Boards] tbody tr")].some(row=>row.cells[0].innerText!==row.cells[1].innerText)',
    ),
  );
  const snap = async (width) => {
    const pic = await wc.capturePage({ stayHidden: true });
    fs.writeFileSync(path.join(dir, width + ".png"), pic.toPNG());
    fs.writeFileSync(path.join(dir, width + "-check.png"), pic.resize({ width: 780 }).toPNG());
  };
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [2560, 1080],
    [5120, 1440],
  ]) {
    win.setContentSize(width, height);
    const overflow = await run(`
 await until(()=>innerWidth===${width}&&innerHeight===${height});await wait(250);
 return [document.scrollingElement,document.querySelector("main"),...document.querySelectorAll("main .fx-actions,main .fx-top,main .fx-fill,main .fx-grid")].filter(e=>e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2).map(e=>[e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])`);
    console.log(width, JSON.stringify(overflow));
    if (width === 1440 || width === 1024) await snap(width);
    assert.deepEqual(overflow, []);
  }
  const filter = await run(`
    const active=document.querySelector(".fx-quick[data-key=need]");
    const text=active.innerText;
    active.click();
    await until(()=>document.querySelector(".fx-quick[data-key=need]")?.getAttribute("aria-pressed")==="true");
    const ids=[...document.querySelectorAll("[aria-label=Boards] tbody tr[data-row]")].map(r=>r.dataset.row);
    return {text,ids};
  `);
  assert.match(filter.text, /Active draft priority/);
  assert.deepEqual(filter.ids.sort(), priorities.sort());
  assert.deepEqual(errors, []);
  console.log("Club ranking and consensus shown, no renderer errors");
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
