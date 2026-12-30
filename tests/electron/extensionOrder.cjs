// After npm run build:game, run electron tests/electron/extensionOrder.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-extensions-")));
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
window.until=async f=>{for(let i=0;i<600;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,500))};
window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
window.press=async t=>{await until(()=>button(t));button(t).click();await wait(100)};
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  await load();
  const { x } = await require("../fixtures/shortBracket.cjs")();
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 16,
    playoffClubs: 8,
    games: 60,
    seed: 5,
  });
  for (const p of Object.values(l.players))
    if (p.clubId === l.user && p.contract) p.contract.years = 1;
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(`
    await press("Continue"); await press("Contracts"); await press("Extensions");
    const position = document.querySelector("main .fx-actions select");
    position.value = "W";
    position.dispatchEvent(new Event("change", { bubbles: true }));
    const sheet = document.querySelector('.fx-sheet[aria-label="Extensions"]');
    sheet.querySelector("th button").click();
    await wait(150);
    const rows = () => [...sheet.querySelectorAll("tbody tr")];
    const index = rows().length - 3;
    const next = rows()[index + 1].querySelector(".fx-name").textContent.trim();
    const talk = rows()[index].querySelector("td:last-child button");
    talk.scrollIntoView({block:"center"});
    talk.focus();
    talk.click();
    await press("Send offer");
    await until(() => !talk.isConnected);
    const forward = document.querySelector(".fx-playerpage .fx-actions .primary");
    window.result = { next, actual: forward?.innerText };
    forward.click();
    await wait(150);
    window.result.opened = document.querySelector(".fx-playerpage").innerText.includes(next);
  `);
  const { next, actual, opened } = await run("return result");
  console.log({ next, actual, opened });
  assert.equal(actual, "Next extension: " + next);
  assert.ok(opened);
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
