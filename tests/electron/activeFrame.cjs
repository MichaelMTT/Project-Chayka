// Run after build:game. Replay real archives in an isolated hidden window and read the rendered panel.
const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-panel-")));
app.on("window-all-closed", () => {});
async function check(version) {
  const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const replayLineup = require("../js/replayLineup.cjs");
  const { recordWatched } = await import("../../src/renderer/sim/franchise/season.mts");
  const { archive } = await import("../../src/renderer/sim/franchise/replay.mts");
  const { leaving } = await import("../../src/renderer/sim/match/pose.mts");
  const l = createLeague({ ...defaultConfig(), seed: 100 }),
    g = l.schedule[0],
    // Use the original roster for this exact-tick pull, even as new career generation changes.
    setup = replayLineup(7001);
  assert.equal(setup.matchId, g.id);
  l.user = g.home;
  l.date = g.date;
  const engine = engineFor({ id: "blue-line-live", version });
  const log = [
    { at: 0, side: "home", command: { type: "tactics", tactics: { entry: "Dump and chase" } } },
  ];
  const session = await engine.open(setup, log);
  const { frames } = await session.advance(Infinity);
  const report = session.report();
  session.close();
  const saved = recordWatched(l, g.id, report, setup),
    recording = archive(saved, g, setup, log, report);
  const players = new Map(setup.teams.flatMap((t, i) => t.players.map((p) => [p.id, { p, i }])));
  const titles = (ids) =>
    ids
      .map((id) => {
        const { p } = players.get(id);
        return p.number + " " + p.name + ", " + p.position;
      })
      .sort();
  const expected = [];
  let differences = 0;
  for (const f of frames.filter((f) => f.t >= 4041.9 && f.t <= 4082.5)) {
    const legacy = leaving(
      { onIce: f.onIce },
      (id) => players.get(id).i,
      (id) => players.get(id).p.position === "G",
    );
    const old = f.onIce.filter((id) => !legacy.has(id));
    if (version !== "0.24.0") assert.ok(Number.isInteger(f.activeCount));
    const ids = version === "0.24.0" ? old : f.onIce.slice(0, f.activeCount);
    if (ids.length !== old.length) differences++;
    expected.push({ t: f.t, titles: titles(ids) });
  }
  console.log(version, expected.length, differences, frames.at(-1).t);
  assert.equal(expected.length, 407);
  assert.equal(differences, version === "0.24.0" ? 0 : 132);
  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 720,
    useContentSize: true,
    webPreferences: { partition: "panel-" + version, backgroundThrottling: false },
  });
  const wc = win.webContents,
    errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  const run = (body) => wc.executeJavaScript("(async()=>{" + body + "})()");
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
 window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.until=async f=>{for(let i=0;i<600;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,850))};
 window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&!b.disabled&&b.textContent.trim()===t);
 window.press=async t=>{await until(()=>button(t));button(t).click();await wait(120)};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const r=indexedDB.open("project-chayka");
 r.onsuccess=()=>{const tx=r.result.transaction(["careers","games"],"readwrite");
 tx.objectStore("careers").add(${JSON.stringify(saved)});
 tx.objectStore("games").add(${JSON.stringify(recording)});
 tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)};
 r.onerror=()=>reject(r.error)})`);
  await load();
  await run(`await press("Continue");await until(()=>document.querySelector(".fx-ticker [id^=home-score]"));document.querySelector(".fx-ticker [id^=home-score]").click();await press("Watch the game");
 await until(()=>document.querySelector('.mx-onice li'));
 const mode=[...document.querySelectorAll(".mx select")].find(s=>[...s.options].some(o=>o.value==="Instant"));mode.value="Instant";mode.dispatchEvent(new Event("change",{bubbles:true}));
 await until(()=>button("Watch again"));
 window.seek=async t=>{const timeline=document.querySelector('input[aria-label="Game timeline"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(timeline,String(t));timeline.dispatchEvent(new Event("input",{bubbles:true}));await wait(0);return [...document.querySelectorAll(".mx-onice li")].map(r=>r.title).sort()}`);
  const actual = await run(
    `const rows=[]; for(const t of ${JSON.stringify(expected.map((r) => r.t))})rows.push(await seek(t));return rows`,
  );
  for (const [i, row] of expected.entries())
    assert.deepEqual(actual[i], row.titles, version + " at " + row.t);
  assert.deepEqual(errors, []);
  console.log("Panel verified", version, actual.length);
  win.destroy();
}
app
  .whenReady()
  .then(async () => {
    for (const version of ["0.29.0", "0.25.0", "0.24.0"]) await check(version);
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
