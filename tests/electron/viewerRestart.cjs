// After build:game, run node tests/electron/viewerRestart.cjs.
// Two real Electron processes share only a temporary profile.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
if (!process.versions.electron) {
  const profile = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "chayka-viewer-"));
  for (const phase of ["change", "restart"]) {
    const result = spawnSync(
      require("electron"),
      [__filename, phase, profile, ...process.argv.slice(2)],
      { stdio: "inherit", timeout: 45000 },
    );
    if (result.error) throw result.error;
    assert.equal(result.status, 0, phase);
  }
} else {
  const { app, BrowserWindow } = require("electron");
  const [phase, profile] = process.argv.slice(2);
  assert.ok(profile && ["change", "restart"].includes(phase));
  app.setPath("userData", profile);
  async function test() {
    const win = new BrowserWindow({
      width: 1024,
      height: 768,
      useContentSize: true,
      show: false,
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
window.until=async f=>{for(let i=0;i<200;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,500))};
window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
window.press=async t=>{await until(()=>button(t));button(t).click();await wait(100)};
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
    }
    await load();
    if (phase === "change") {
      const { l, x } = await require("../fixtures/shortBracket.cjs")();
      const { league } = await x.advance(l, x.quickEngine, "day");
      assert.ok(x.userGame(league));
      await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(league)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
      await load();
    }
    const expected = {
      Speed: "1.75",
      Show: "Key",
      Camera: "Follow puck",
      "Player names": true,
      "Replay goals": false,
      "Pause at whistles": true,
    };
    const values = await run(`
await press("Continue");await press("Watch game");await press("Coach");
document.querySelector(".mx-layers summary").click();
const expected=${JSON.stringify(expected)};
const field=name=>[...document.querySelectorAll(".mx-main label,.mx label")].find(l=>(l.querySelector("span")?.textContent||l.textContent).trim()===name)?.querySelector("select,input");
const read=()=>Object.fromEntries(Object.keys(expected).map(name=>{
const el=field(name);
if(!el)throw Error("Missing control "+name);
return [name,el.type==="checkbox"?el.checked:el.value]}));
if(${phase === "change"}){
const before=read();
for(const [name,value] of Object.entries(expected)){
if(before[name]===value)throw Error("Fixture already uses "+name);
const el=field(name);
if(el.type==="checkbox")el.click();
else{el.value=value;el.dispatchEvent(new Event("change",{bubbles:true}))}
await wait(80);
}}
return read()`);
    console.log(phase, process.pid, values);
    assert.deepEqual(values, expected);
    assert.deepEqual(errors, []);
    wc.session.flushStorageData();
  }
  app
    .whenReady()
    .then(test)
    .then(
      () => app.quit(),
      (e) => {
        console.error(e);
        app.exit(1);
      },
    );
}
