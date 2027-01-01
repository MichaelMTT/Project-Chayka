// After npm run build:game, run electron tests/electron/draftShortlist.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-draft-")));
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
  for (let i = 0; i < 90 && !l.draft; i++) l = (await x.advance(l, x.quickEngine, "day")).league;
  assert.equal(l.phase, "Draft");
  const { runDraft, shortlist, onClock } =
    await import("../../src/renderer/sim/franchise/scouting.mts");
  l = runDraft(l);
  assert.equal(onClock(l).overall, 6);
  const prospect = Object.values(l.players).find((p) => p.status === "pool");
  prospect.name = "Jaakko Maximilian van der Hämäläinen-Montgomery";
  l = shortlist(l, prospect.id);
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
  await press("Open Scouting & Draft");
  await run(`window.order=()=>[...document.querySelectorAll("select")].find(s=>s.querySelector('option[value="Shortlist"]'));
window.pick=()=>document.querySelector('.fx-block button[aria-label^="Draft "]');
window.hit=e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}`);
  for (let i = 0; i < 90 && !(await run("return !!order()&&document.activeElement===order()")); i++)
    await key("Tab");
  assert.ok(await run('return document.activeElement===order() && order().value==="Scouts"'));
  await key("Down");
  // The position filter comes before the player list.
  await reach(prospect.name);
  assert.equal(await focus(), prospect.name);
  const bounds = await run(`
const name=document.activeElement;
const b=name.getBoundingClientRect(), d=pick().getBoundingClientRect();
return {right:b.right,draft:d.left,hitName:hit(name),hitDraft:hit(pick()),fits:name.scrollWidth<=name.clientWidth,order:order().value,images:document.images.length}`);
  console.log(bounds);
  assert.equal(bounds.order, "Shortlist");
  assert.equal(await run("return order().selectedOptions[0].textContent"), "Prospect Watchlist");
  assert.equal(bounds.images, 0);
  assert.ok(bounds.right <= bounds.draft && bounds.hitName && bounds.hitDraft && bounds.fits);
  await key("Space");
  assert.ok(
    await run(
      'return document.querySelector(".fx-playerpage")?.innerText.includes(' +
        JSON.stringify(prospect.name) +
        ")",
    ),
  );
  await press("Back");
  assert.equal(await focus(), prospect.name);
  await key("Tab");
  assert.equal(
    await run('return document.activeElement.getAttribute("aria-label")'),
    "Draft " + prospect.name,
  );
  await key("Space");
  assert.equal(await focus(), "Cancel");
  await press("Draft " + prospect.name);
  await press("Continue");
  await run(
    'await until(()=>document.body.innerText.includes("No players remain on your prospect watchlist."))',
  );
  const clock = await run('return document.querySelector(".fx-draftclock").innerText');
  assert.match(clock, /Round 1, pick 7/);
  assert.match(clock, /Pick 6,/i);
  assert.ok(clock.includes(prospect.name));
  assert.ok(await run('return !pick() && !document.querySelector("[role=alert]")'));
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
