// After a game build, run with Electron. Uses a disposable generated career and generated scout visits.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-155-"));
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
  const { prospects } = await import("../../src/renderer/sim/franchise/scouting.mts");
  const { watch } = await import("../../src/renderer/sim/franchise/scoutViews.mts");
  const l = createLeague({ ...defaultConfig(), seed: 26, clubs: 8, playoffClubs: 4, games: 28 });
  const [scout, peer] = l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");
  const [first] = prospects(l).slice(-1);
  l.scouting.list = [first.id];
  watch(l, first, peer.id, peer.rating, 100);
  l.scouting.knowledge[first.id] = 100;
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  async function open() {
    await load();
    await run(`await press("Continue");await press("Scouting & Draft");await press("Scouts");
   window.panel=()=>document.querySelector('section[aria-label="Prospect Watchlist second opinions"]');
   await until(panel);await document.fonts.ready;
   window.pick=async (el,value)=>{el.value=value;el.dispatchEvent(new Event("change",{bubbles:true}));await wait(130)};
   window.assignment=()=>[...document.querySelectorAll("label")].find(e=>e.querySelector("span")?.textContent==="Assignment for "+${JSON.stringify(scout.name)})?.querySelector("select");`);
  }
  await open();
  assert.equal(
    await run('return button("Authorize").disabled && assignment().value==="Automatic"'),
    true,
  );
  const grant = async () => {
    await run(
      `await pick(panel().querySelector("select"),${JSON.stringify(scout.id)});await press("Authorize");await until(()=>button("Revoke permission"))`,
    );
    assert.ok((await run("return panel().innerText")).includes(first.name));
  };
  await grant();
  for (const [w, h] of [
    [1440, 900],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
  ]) {
    win.setContentSize(w, h);
    const check = await run(`await until(()=>innerWidth===${w});await wait(220);
   return [panel(),panel().querySelector(".fx-actions"),document.querySelector("main"),document.scrollingElement].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth,e.clientWidth])`);
    console.log(w, check);
    assert.deepEqual(check, []);
  }
  async function reopen() {
    await run(
      'document.querySelector("button[aria-label$=\\"Save this career\\"]").click();await until(()=>document.body.innerText.includes("Career saved."))',
    );
    await open();
  }
  await reopen();
  assert.ok((await run("return panel().innerText")).includes(first.name));
  await run('await press("Revoke permission");await until(()=>!button("Revoke permission"))');
  await grant();
  await run('await pick(assignment(),"Everywhere");await until(()=>!button("Revoke permission"))');
  await reopen();
  assert.equal(
    await run('return !button("Revoke permission")&&assignment().value==="Everywhere"'),
    true,
  );
  await run('await pick(assignment(),"Automatic")');
  await grant();
  await run('await press("Revoke permission")');
  await reopen();
  assert.equal(
    await run('return !button("Revoke permission")&&assignment().value==="Automatic"'),
    true,
  );
  assert.deepEqual(errors, []);
  console.log("Grant, shortlist target, manual override and revoke survived reopen");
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
