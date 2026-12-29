// After npm run build:game, run electron tests/electron/calendarFocus.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-calendar-")));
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
  await press("Continue");
  await reach("Advance the calendar");
  const date = () => run("return document.querySelector('time').dateTime");
  assert.equal(await date(), l.date);
  await key("Down");
  await run(
    'await until(()=>!button("Stop")&&document.querySelector("time").dateTime==="2027-05-02")',
  );
  console.log("After first day", await focus());
  assert.equal(await focus(), "Advance the calendar");
  await key("Down");
  console.log("After second Down", await date(), await focus());
  assert.equal(await date(), "2027-05-03");
  assert.equal(await focus(), "Advance the calendar");
  await key("End");
  await run('await until(()=>button("Show pick 4"))');
  assert.equal(await focus(), "Show pick 4");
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
