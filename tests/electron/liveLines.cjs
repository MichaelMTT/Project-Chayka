// After npm run build:game, run electron tests/electron/liveLines.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-lines-")));
const hidden = process.argv.includes("--smoke");
async function test() {
  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    show: !hidden,
    webPreferences: { backgroundThrottling: false },
  });
  const wc = win.webContents,
    errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  if (hidden) wc.debugger.attach("1.3");
  const run = (code) => wc.executeJavaScript(`(async()=>{${code}})()`);
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async (f, limit=600)=>{for(let i=0;i<limit;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,500))};
window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
window.press=async t=>{await until(()=>button(t));button(t).click();await wait(100)};
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  await load();
  const { l, x } = await require("../fixtures/shortBracket.cjs")();
  const { league } = await x.advance(l, x.quickEngine, "day");
  assert.ok(x.userGame(league));
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(league)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run('await press("Continue");await press("Watch game");await press("Coach")');
  win.setContentSize(1024, 768);
  await run(`
await until(()=>innerWidth===1024&&innerHeight===768);
await press("Lines");
const whistles=[...document.querySelectorAll(".mx-how label")].find(l=>l.textContent.trim()==="Pause at whistles").querySelector("input");
if(!whistles.checked)whistles.click();
window.clock=()=>document.querySelector(".mx-clock b").innerText;
window.spots=()=>[...document.querySelectorAll('.mx-coach .lineup-unit-group[data-group="forwards"] .lineup-card[data-role="LW"]')];
window.feedback=()=>[...document.querySelectorAll(".mx-receipts small")].map(e=>e.innerText);
await press("Play");
await until(()=>/^19:4[5-9]$/.test(clock()));
await press("Pause")`);
  const names = () =>
    run("return spots().map(b=>b.querySelector('.lineup-player-name').textContent)");
  const initial = await names();
  assert.equal(initial.length, 4);
  async function space(expr) {
    await run(
      `const b=${expr};if(!b||b.disabled)throw Error("Unavailable "+${JSON.stringify(expr)});b.scrollIntoView({block:"center"});b.focus();if(document.activeElement!==b)throw Error("Focus failed")`,
    );
    for (const type of ["keyDown", "keyUp"]) {
      if (hidden)
        await wc.debugger.sendCommand("Input.dispatchKeyEvent", {
          type,
          code: "Space",
          key: " ",
          windowsVirtualKeyCode: 32,
        });
      else wc.sendInputEvent({ type, keyCode: "Space" });
    }
    await run("await wait(100)");
  }
  async function read() {
    return run(`const r=document.querySelector(".mx-receipts");r.scrollIntoView({block:"end"});await wait(100);
return [clock(),feedback(),[...r.querySelectorAll("small")].map(e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))})]`);
  }
  const pending = "Applies at the next change";
  const replaced = "Replaced by a newer change";
  const expected = [...initial];
  for (const index of [1, 2]) {
    await space("spots()[0]");
    await space("spots()[" + index + "]");
    [expected[0], expected[index]] = [expected[index], expected[0]];
    assert.deepEqual(await names(), expected);
    await space('button("Send lines")');
    await run("await until(()=>feedback().length===" + index + ")");
    const [time, status, visible] = await read();
    assert.deepEqual(status, index === 1 ? [pending] : [pending, replaced]);
    assert.ok(visible.every(Boolean));
    assert.ok(await run('return !!button("Play") && button("Send lines").disabled'));
    console.log(time, expected[0], status);
  }
  if (hidden) {
    // Chromium paints a hidden window less often. Raise playback speed after the paused edits.
    await run(
      'const speed=document.querySelector("select[aria-label=Speed]")||Array.from(document.querySelectorAll("label")).find(l=>l.firstElementChild?.textContent==="Speed").querySelector("select");speed.value="16";speed.dispatchEvent(new Event("change",{bubbles:true}));',
    );
  }
  for (let whistle = 1; whistle <= 4; whistle++) {
    await space('button("Play")');
    await run(`await until(()=>button("Play"),${hidden ? 2400 : 600})`);
    const [time, status, visible] = await read();
    assert.equal(status[1], replaced);
    assert.ok(visible.every(Boolean));
    const [line, wing] = await run(`
const team=[...document.querySelectorAll(".mx-onice section")].find(s=>s.querySelector("h3").textContent.includes("ASH"));
return [team.querySelector("h3 span").innerText,team.querySelector('li[title$=", LW"]')?.title]`);
    console.log(time, status, line, wing);
    if (whistle === 1) {
      assert.equal(status[0], pending);
      assert.match(wing, /Quinn Strand, LW$/);
      continue;
    }
    if (status[0] === pending) continue;
    assert.match(status[0], /^On the ice at P1 \d\d:\d\d$/);
    assert.match(line, /^Line 3,/);
    assert.ok(wing.endsWith(expected[2] + ", LW"));
    assert.deepEqual(errors, []);
    return;
  }
  assert.fail("No line change in four whistles");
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
