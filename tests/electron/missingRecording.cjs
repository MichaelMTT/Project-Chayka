// Build the game first. Run electron tests/electron/missingRecording.cjs.
const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const bracket = require("../fixtures/shortBracket.cjs");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-missing-")));
async function test() {
  const { l, x } = await bracket();
  let a = l;
  for (let i = 0; i < 10 && !a.series[0].winner; i++)
    a = (await x.advance(a, x.quickEngine, "day")).league;
  assert.equal(x.seriesOutcome(a).title, "Eliminated");
  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    webPreferences: { partition: "missing-recording", backgroundThrottling: false },
  });
  const wc = win.webContents;
  const errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  const run = (code) => wc.executeJavaScript(`(async()=>{${code}})()`);
  const load = async () => {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
window.until=async f=>{for(let i=0;i<150;i++){if(f())return;await new Promise(r=>setTimeout(r,50))}throw Error(document.body.innerText.slice(0,600))};
window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
window.game=()=>document.querySelector('[aria-label="Series result"] button');
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"));
`);
  };
  const space = () => {
    for (const type of ["keyDown", "keyUp"]) wc.sendInputEvent({ type, keyCode: "Space" });
  };
  await load();
  // Only the generated career is present. No games are ever deleted.
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(a)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)};req.onerror=()=>reject(req.error)})`);
  for (const [width, height] of [
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ]) {
    win.setContentSize(width, height);
    await load();
    const label = await run(
      'button("Continue").click();await until(()=>game()?.offsetParent);game().focus();return game().innerText',
    );
    assert.match(label, /Game 2.*2–4/);
    space();
    const result = await run(
      `await until(()=>document.body.innerText.includes("no recording"));button("Back").focus();return [innerWidth,innerHeight,button("Watch the game")?.disabled,document.querySelector("main h1")?.textContent]`,
    );
    console.log(result);
    assert.deepEqual(result.slice(0, 3), [width, height, true]);
    assert.match(result[3], /2.*4|4.*2/);
    space();
    await run("await until(()=>game()?.offsetParent&&document.activeElement===game())");
    assert.equal(await run("return game().innerText"), label);
  }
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
