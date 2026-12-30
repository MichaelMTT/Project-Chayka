// After a game build, run with Electron. Uses a disposable generated career and simulated usage.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-149-"));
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
  const { blank } = await import("../../src/renderer/sim/franchise/records.mts");
  const { proTargets } = await import("../../src/renderer/sim/franchise/proScouting.mts");
  const l = createLeague({ ...defaultConfig(), seed: 149, clubs: 8, playoffClubs: 4, games: 28 });
  l.date = l.season + "-12-09";
  for (const s of l.staff) if (s.role === "Scout" && s.clubId === l.user) s.rating = 88;
  for (const [i, r] of proTargets(l).entries()) {
    l.stats[r.id] = {
      ...blank(l.season, false, r.teamId),
      gp: 20,
      toi: 20 * (780 + (i % 12) * 40),
      pkToi: 20 * (i % 4 === 0 ? 0 : 65 + (i % 90)),
    };
  }
  const matches = proTargets(l, { role: "PK", shot: "R", maxHit: 4e6 });
  assert.ok(matches.length > 2);
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  async function open() {
    await load();
    await run(
      'await press("Continue");await press("Trades");await press("Pro scouting");await until(()=>button("Request report")||button("Review again"));await document.fonts.ready',
    );
  }
  await open();
  console.log("Trades opened");
  const count = await run(`
 const filters=[...document.querySelectorAll("main .fx-actions select")];
 for(const [index,value] of [[0,"PK"],[1,"R"],[2,"4"]]){filters[index].value=value;filters[index].dispatchEvent(new Event("change",{bubbles:true}));await wait(90)}
 return document.querySelectorAll('[aria-label="Pro targets"] tbody tr').length`);
  assert.equal(count, Math.min(50, matches.length));
  console.log("PK filter", count);
  assert.ok(
    await run(
      'const request=button("Request report"); request.focus(); return document.activeElement===request',
    ),
  );
  wc.sendInputEvent({ type: "keyDown", keyCode: "Enter" });
  wc.sendInputEvent({ type: "char", keyCode: "\r" });
  wc.sendInputEvent({ type: "keyUp", keyCode: "Enter" });
  await run("await wait(300)");
  if (await run('return !!button("Request report")')) {
    console.log("Using focused click in offscreen mode");
    await run('await press("Request report")');
  }
  await run('await until(()=>button("Review again")?.disabled);await wait(300)');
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
  console.log("reopening");
  await open();
  const reloaded = await run(
    `const saved=document.querySelector('main .fx-actions input[type="checkbox"]');saved.click();await until(()=>button("Review again")?.disabled);return document.querySelector('[aria-label="Pro report"]').innerText`,
  );
  assert.ok(reloaded.includes(matches[0].name));
  await run(
    'await press("Add to trade");await until(()=>!button("Request report")&&!button("Review again"))',
  );
  assert.ok(
    await run(
      `return document.querySelector("main").innerText.includes(${JSON.stringify(matches[0].name)})`,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("Reports persisted, trade opened, no renderer errors", count);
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
