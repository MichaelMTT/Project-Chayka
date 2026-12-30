// After npm run build:game, run electron tests/electron/keyboardSummer.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-summer-")));
async function test() {
  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    show: true,
    webPreferences: { backgroundThrottling: false },
  });
  const wc = win.webContents,
    errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  const run = (code) => wc.executeJavaScript(`(async()=>{${code}})()`);
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async f=>{for(let i=0;i<600;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,500))};
window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  await load();
  const { l: bracket, x } = await require("../fixtures/shortBracket.cjs")();
  let l = bracket;
  for (let i = 0; i < 45 && l.phase === "Playoffs"; i++)
    l = (await x.advance(l, x.quickEngine, "day")).league;
  assert.equal(l.phase, "Draft");
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  win.setContentSize(1024, 768);
  await run("await until(()=>innerWidth===1024&&innerHeight===768)");
  const key = async (keyCode, reverse = false) => {
    for (const type of ["keyDown", "keyUp"])
      wc.sendInputEvent({ type, keyCode, modifiers: reverse ? ["shift"] : [] });
    await run("await wait(" + (keyCode === "Tab" ? 12 : 225) + ")");
  };
  const focus = () =>
    run(
      `const e=document.activeElement;return e.tagName==="SUMMARY"?"Earlier copies":e.tagName==="BUTTON"?e.textContent.trim():e.getAttribute("aria-label")||e.tagName`,
    );
  async function reach(label, reverse = false) {
    for (let i = 0; i < 110; i++) {
      if ((await focus()) === label) {
        console.log(label, i);
        return;
      }
      await key("Tab", reverse);
    }
    throw Error("Unreachable " + label + " " + (await focus()));
  }
  const press = async (label, reverse) => {
    await reach(label, reverse);
    await key("Space");
  };
  const state = async () =>
    run(`return new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const db=req.result;const read=db.transaction("careers").objectStore("careers").getAll();read.onsuccess=()=>{const [c]=read.result;db.close();resolve([c.date,c.phase,c.season,c.draft?.made.length])};read.onerror=()=>reject(read.error)}
})`);
  async function saved(test) {
    for (let i = 0; i < 100; i++) {
      const value = await state();
      if (test(value)) return value;
      await run("await wait(100)");
    }
    throw Error("Unexpected career state " + JSON.stringify(await state()));
  }
  async function save(reverse = false) {
    await press("Saved", reverse);
    await run('await until(()=>document.body.innerText.includes("Career saved."))');
  }
  async function advance(keyCode = "End") {
    const [previous] = await state();
    await reach("Advance the calendar");
    await key(keyCode);
    const next = await saved(([date]) => date > previous);
    console.log(next, await focus());
    assert.equal(await run('return document.querySelector("[role=alert]")?.innerText||""'), "");
    return next;
  }
  await press("Continue");
  await save();
  await advance("Down");
  await load();
  await press("Earlier copies");
  await press("Go back to this");
  assert.equal(await focus(), "Cancel");
  await press("Go back", true);
  await saved(([date]) => date === l.date);
  await run(
    'await until(()=>document.querySelector(".fx-home") && document.body.innerText.includes("Restored from"))',
  );
  const draft = await advance();
  assert.equal(draft[3], 0);
  assert.equal(await focus(), "Show pick 4");
  await press("Show all", true);
  await press("Continue");
  await press("Open Scouting & Draft");
  await press("Finish the draft");
  assert.equal(await focus(), "Cancel");
  await press("Finish the draft", true);
  await saved(([, , , picks]) => picks === 56);
  const phases = new Set();
  for (let i = 0; i < 10; i++) {
    const [, phase] = await advance();
    phases.add(phase);
    if (phase === "Regular season") break;
  }
  assert.deepEqual([...phases], ["Free agency", "Training camp", "Regular season"]);
  await save(true);
  const opening = await state();
  assert.deepEqual(opening.slice(0, 3), ["2027-10-07", "Regular season", 2027]);
  await load();
  await press("Continue");
  await run('await until(()=>document.querySelector(".fx-home"))');
  assert.deepEqual(await state(), opening);
  assert.deepEqual(errors, []);
  console.log("Reopened", opening);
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
