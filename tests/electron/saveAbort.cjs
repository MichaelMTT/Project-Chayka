// After npm run build:game, run electron tests/electron/saveAbort.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-save-")));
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
window.press=async t=>{await until(()=>button(t));button(t).click();await wait(100)};
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  await load();
  const { l } = await require("../fixtures/shortBracket.cjs")();
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(
    'await press("Continue");await press("Saved");await until(()=>document.body.innerText.includes("Career saved."))',
  );
  const snapshot = () =>
    run(`return new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{
const db=req.result;
const tx=db.transaction(["careers","backups"]);
const careers=tx.objectStore("careers").getAll(), backups=tx.objectStore("backups").getAll();
tx.oncomplete=()=>{db.close();resolve(JSON.stringify([careers.result,backups.result]))};
tx.onabort=()=>reject(tx.error);
}})`);
  const before = await snapshot();
  const [[career], [copy]] = JSON.parse(before);
  assert.equal(career.date, l.date);
  assert.deepEqual(copy.league, career);
  const result = await run(`
await press("Schedule");
const put=IDBObjectStore.prototype.put;
IDBObjectStore.prototype.put=function(...args){
const request=put.apply(this,args);
if(this.name==="careers"){
IDBObjectStore.prototype.put=put;
request.addEventListener("success",()=>{window.attempt=args[0].date;this.transaction.abort()});
}
return request;
};
const s=document.querySelector('select[aria-label="Advance the calendar"]');
s.value="day";s.dispatchEvent(new Event("change",{bubbles:true}));
await until(()=>window.attempt && document.querySelector('[role="alert"]'));
return [attempt,document.querySelector('[role="alert"] span').innerText]`);
  console.log(career.date, result);
  assert.notEqual(result[0], career.date);
  assert.ok(before === (await snapshot()));
  await load();
  assert.ok(before === (await snapshot()));
  await run(
    'await until(()=>document.body.innerText.includes("Earlier copies (1)"));await press("Continue");await until(()=>document.querySelector(".fx-home"))',
  );
  assert.ok(before === (await snapshot()));
  assert.deepEqual(errors, []);
  console.log("Reopened");
  assert.equal(
    result[1],
    "The career could not be saved. Export it from Settings to keep your progress. The storage transaction was interrupted.",
  );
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
