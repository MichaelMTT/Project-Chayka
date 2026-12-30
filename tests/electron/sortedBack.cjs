// After npm run build:game, run electron tests/electron/sortedBack.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-sort-")));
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
  const { x } = await require("../fixtures/shortBracket.cjs")();
  let l = x.createLeague({ ...x.defaultConfig(), clubs: 16, playoffClubs: 8, games: 60, seed: 5 });
  for (let k = 0; k < 10; k++) l = (await x.advance(l, x.quickEngine, "day")).league;
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(
    'await press("Continue");await press("Save");await until(()=>document.body.innerText.includes("Career saved."))',
  );
  await load();
  win.setContentSize(1024, 768);
  await run(`
await until(()=>innerWidth===1024&&innerHeight===768);
await press("Continue");await press("League");await press("Statistics");
window.sheet=()=>document.querySelector('.fx-sheet[aria-label="Statistics"]');
window.position=()=>document.querySelector("main .fx-actions select[aria-label=Position]");
position().value="W";position().dispatchEvent(new Event("change",{bubbles:true}));
await wait(150);
window.rows=()=>[...sheet().querySelectorAll("tbody tr")];
window.player=()=>rows()[34].querySelector("button");
window.context=()=>{
  const heading=sheet().querySelector("[aria-sort]");
  const b=player().getBoundingClientRect();
  return {
    position:position().value,
    page:document.querySelector(".fx-pages span").innerText,
    sort:heading.innerText,
    dir:heading.ariaSort,
    top:sheet().scrollTop,
    focus:document.activeElement===player(),
    visible:player().contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),
    lit:player().closest("tr").hasAttribute("data-lit"),
    name:player().innerText,
    order:rows().map(r=>r.innerText)
  };
};
sheet().querySelector("th button").focus()`);
  async function space() {
    for (const type of ["keyDown", "keyUp"]) wc.sendInputEvent({ type, keyCode: "Space" });
    await run("await wait(200)");
  }
  await space();
  await run('document.querySelector(".fx-pages button:last-child").focus()');
  await space();
  await run('player().scrollIntoView({block:"center"});player().focus();await wait(200)');
  const before = await run("return context()");
  assert.equal(before.position, "W");
  assert.match(before.page, /^Page 2 of /);
  assert.equal(before.sort, "Player");
  assert.equal(before.dir, "ascending");
  assert.equal(before.order.length, 50);
  assert.ok(before.top > 0 && before.focus && before.lit && before.visible);
  await space();
  const detail = await run(
    'await until(()=>button("Back"));return document.querySelector(".fx-playerpage").innerText',
  );
  assert.ok(detail.includes(before.name));
  assert.equal(await run('return document.activeElement === button("Back")'), true);
  await space();
  const after = await run("return context()");
  console.log({ ...after, order: after.order.length });
  assert.deepEqual(after, before);
  const point = await run(`
    const b = player().getBoundingClientRect();
    return {x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2)}`);
  for (const type of ["mouseDown", "mouseUp"])
    wc.sendInputEvent({ type, ...point, button: "left", clickCount: 1 });
  await run('await until(()=>button("Back"));await wait(100)');
  assert.equal(await run('return document.activeElement === button("Back")'), false);
  assert.ok(
    await run(
      'return document.querySelector(".fx-playerpage")?.innerText.includes(' +
        JSON.stringify(before.name) +
        ")",
    ),
  );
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
