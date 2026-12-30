// After npm run build:game, run electron tests/electron/saveRestart.cjs.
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
await until(()=>button("Continue")||/No careers yet|Damaged career/.test(document.body.innerText))`);
  }
  await load();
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
  const { l } = await require("../fixtures/shortBracket.cjs")();
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(
    'await press("Continue");await press("Saved");await until(()=>document.body.innerText.includes("Career saved."));await press("Schedule")',
  );
  const advance = `const s=document.querySelector('select[aria-label="Advance the calendar"]');
s.value="day";s.dispatchEvent(new Event("change",{bubbles:true}));`;
  await run(`
window.committed=new Promise(resolve=>{
const put=IDBObjectStore.prototype.put;
IDBObjectStore.prototype.put=function(...args){
const request=put.apply(this,args);
if(this.name==="careers"){
IDBObjectStore.prototype.put=put;
this.transaction.addEventListener("complete",()=>resolve());
}
return request;
}});
${advance}
await committed;`);
  const before = await snapshot();
  const [[current], [older]] = JSON.parse(before);
  assert.equal(older.date, l.date);
  assert.ok(current.date > older.date);
  console.log("Committed", current.date, "backup", older.date);
  await load();
  await run(
    'await press("Continue");await press("Saved");await until(()=>document.body.innerText.includes("Career saved."));await press("Schedule")',
  );
  const gone = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Renderer interruption timed out")), 45000);
    wc.once("render-process-gone", (_, details) => {
      clearTimeout(timer);
      resolve(details.reason);
    });
  });
  let attempted;
  wc.on("console-message", (e) => {
    if (e.message.startsWith("pending-save:")) {
      attempted = e.message.slice(13);
      wc.forcefullyCrashRenderer();
    }
  });
  await run(`
const put=IDBObjectStore.prototype.put;
IDBObjectStore.prototype.put=function(...args){
const request=put.apply(this,args);
if(this.name==="careers"){
IDBObjectStore.prototype.put=put;
request.addEventListener("success",()=>{
// Keep the transaction live until the renderer dies, without blocking its event loop.
const hold=()=>{this.count().onsuccess=hold};
hold();
console.log("pending-save:"+args[0].date);
});
}
return request;
};
${advance}`);
  assert.ok(["crashed", "killed"].includes(await gone));
  console.log("Renderer interrupted", attempted);
  assert.ok(attempted > current.date);
  await load();
  assert.ok(before === (await snapshot()), "Interrupted save changed storage");
  await run(
    'await press("Continue");await until(()=>document.querySelector(".fx-home"));await press("Saved");await until(()=>document.body.innerText.includes("Career saved."))',
  );
  assert.ok(before === (await snapshot()), "Continue changed the committed career");
  await load();
  const restore = `await until(()=>document.body.innerText.includes("Earlier copies (1)"));
[...document.querySelectorAll("summary")].find(s=>s.textContent.includes("Earlier copies")).click();
await press("Go back to this");await press("Go back");`;
  await run(`
const put=IDBObjectStore.prototype.put;
IDBObjectStore.prototype.put=function(...args){
const request=put.apply(this,args);
if(this.name==="backups"){
IDBObjectStore.prototype.put=put;
request.addEventListener("success",()=>{window.interrupted=true;this.transaction.abort()});
}
return request;
};
${restore}
await until(()=>window.interrupted && (document.querySelector('[role="alert"]')||document.querySelector(".fx-home")))`);
  assert.match(
    await run('return document.querySelector("[role=alert]")?.innerText||""'),
    /Restore stopped.*could not be backed up/,
  );
  assert.ok(before === (await snapshot()), "Failed safety copy overwrote the current career");
  await load();
  await run(restore + 'await until(()=>document.querySelector(".fx-home"))');
  const [[restored], copies] = JSON.parse(await snapshot());
  assert.deepEqual(restored, older.league);
  assert.deepEqual(copies.find((b) => b.why === "restored")?.league, current);
  await load();
  await run('await press("Continue");await until(()=>document.querySelector(".fx-home"))');
  assert.deepEqual(JSON.parse(await snapshot())[0][0], older.league);
  console.log("Restored", restored.date, "and retained", current.date);
  // A damaged current record cannot be backed up, but its good copies must remain usable.
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{
const tx=req.result.transaction("careers","readwrite");
tx.objectStore("careers").put({id:${JSON.stringify(current.id)}});
tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
}})`);
  await load();
  await run(`await until(()=>document.body.innerText.includes("Damaged career"));
await press("Go back to this");await press("Go back");await until(()=>document.querySelector(".fx-home"))`);
  assert.deepEqual(JSON.parse(await snapshot())[0][0], current);
  console.log("Recovered damaged record from safety copy");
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
