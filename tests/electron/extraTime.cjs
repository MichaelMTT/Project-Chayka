// After build:game, run electron tests/electron/extraTime.cjs.
const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-extra-")));
app.on("window-all-closed", () => {});
async function test(kind) {
  const { setup, log, engine, report } = require(
    "../fixtures/engine/blue-line-live-0.16.0-" + kind + ".json",
  );
  const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { recordWatched } = await import("../../src/renderer/sim/franchise/season.mts");
  const { archive } = await import("../../src/renderer/sim/franchise/replay.mts");
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 31 });
  const g = l.schedule.find((g) => g.id === setup.matchId);
  l.user = g.home;
  l.date = g.date;
  const played = await engineFor(engine).result(setup, log);
  assert.deepEqual(played.score, report.score);
  assert.equal(played.finish, report.finish);
  const saved = recordWatched(l, g.id, played, setup);
  const recording = archive(saved, g, setup, log, played);
  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    webPreferences: { partition: kind, backgroundThrottling: false },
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
window.until=async f=>{for(let i=0;i<400;i++){if(f())return;await new Promise(r=>setTimeout(r,50))}throw Error(document.body.innerText.slice(0,600))};
window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&!b.disabled&&b.textContent.trim()===t);
window.press=async t=>{await until(()=>button(t));button(t).click();await new Promise(r=>setTimeout(r,100))};
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  await load();
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction(["careers","games"],"readwrite");
tx.objectStore("careers").add(${JSON.stringify(saved)});
tx.objectStore("games").add(${JSON.stringify(recording)});
tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  const finish = played.finish;
  assert.equal(
    await run(
      'await press("Continue");window.score=document.querySelector(".fx-ticker [id^=home-score]");score.focus();return score.querySelector("small").innerText',
    ),
    finish,
  );
  for (const type of ["keyDown", "keyUp"]) wc.sendInputEvent({ type, keyCode: "Space" });
  const summary = () =>
    run(`await until(()=>button("Watch the game")&&document.querySelector('[aria-label="Goals by period"]'));
return {heading:document.querySelector(".fx-final").innerText,rows:[...document.querySelector('[aria-label="Goals by period"]').rows].map(r=>[...r.cells].map(c=>c.textContent)),winners:document.body.innerText.match(/Game winner|Shootout winner/g)}`);
  const initial = await summary();
  console.log(kind, initial);
  assert.ok(initial.heading.includes("(" + finish + ")"));
  const so = finish === "SO";
  assert.deepEqual(initial.winners, [so ? "Shootout winner" : "Game winner"]);
  assert.deepEqual(initial.rows[0], ["Team", "1", "2", "3", "OT", ...(so ? ["SO"] : []), "Total"]);
  for (const i of [0, 1]) {
    const row = initial.rows[2 - i];
    assert.equal(row[0], setup.teams[i].short);
    assert.equal(Number(row.at(-1)), played.score[i]);
    assert.equal(
      row.slice(1, -1).reduce((s, v) => s + Number(v), 0),
      played.score[i],
    );
    assert.equal(Number(row.at(-2)), played.score[i] > played.score[1 - i] ? 1 : 0);
  }
  await run('await press("Moments");await press("Box score");await press("Summary")');
  assert.deepEqual(await summary(), initial);
  await run(
    'await press("Watch the game");await until(()=>document.body.innerText.includes("20:00"));await press("Back")',
  );
  assert.deepEqual(await summary(), initial);
  await run(
    'await press("Back");await until(()=>document.querySelector(".fx-ticker [id^=home-score]")?.offsetParent)',
  );
  assert.equal(
    await run(
      'return document.activeElement===document.querySelector(".fx-ticker [id^=home-score]")',
    ),
    true,
    "Back restores focus to the score after replay",
  );
  assert.deepEqual(errors, []);
  win.destroy();
}
app
  .whenReady()
  .then(async () => {
    for (const kind of ["overtime", "shootout"]) await test(kind);
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
