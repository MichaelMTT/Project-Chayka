// A synthetic real identity and a deliberately unavailable portrait in a disposable profile.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-204-"));
app.setPath("userData", dir);
async function test() {
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    useContentSize: true,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      preload: path.resolve(__dirname, "../../src/main/chayka-preload.cjs"),
    },
  });
  const wc = win.webContents;
  const folder = path.join(dir, "fake");
  fs.mkdirSync(path.join(folder, "data"), { recursive: true });
  fs.writeFileSync(path.join(dir, "art.json"), JSON.stringify({ folder }));
  const { protocol } = require("electron");
  const originalHandle = protocol.handle.bind(protocol);
  let missing = false;
  protocol.handle = (scheme, handle) =>
    originalHandle(scheme, async (request) => {
      const response = await handle(request);
      if (request.url.includes("deliberately-missing") && response.status === 404) missing = true;
      return response;
    });

  ipcMain.handle("beta:action", () => null);
  const run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
 window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.until=async f=>{for(let i=0;i<200;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(-760))};
 window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
 window.press=async t=>{await until(()=>button(t));button(t).click();await wait(120)};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { savePlan, canPlan } = await import("../../src/renderer/sim/franchise/plans.mts");
  const { setLineLock, setLines } = await import("../../src/renderer/sim/franchise/lines.mts");
  const { roster } = await import("../../src/renderer/sim/franchise/core.mts");
  const original = createLeague({
    ...defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    seed: 5,
    games: 56,
  });
  const p = roster(original, original.user).find(
    (p) => p.position === "LW" && canPlan(original, p),
  );
  delete p.alternate;
  let l = setLineLock(
    setLines(
      savePlan(original, p.id, { where: "club", target: 18 }, undefined, { learning: "C" }),
      null,
    ),
    { unit: "forwards", row: 0, slot: 1 },
    p.id,
  );
  // Exercise load and presentation independently from the match-count test.
  l.players[p.id].plan.learning.games = 32;

  const skater = l.players[p.id];
  skater.real = true;
  for (const member of l.staff) member.real = true;
  const [first, ...rest] = p.name.split(" ");
  fs.writeFileSync(
    path.join(folder, "data", "players.csv"),
    "game_id,first_name,last_name,birth_date,portrait_file\n1," +
      first +
      "," +
      rest.join(" ") +
      "," +
      p.birth +
      ",portraits/players/deliberately-missing.png",
  );
  art.start(win);
  protocol.handle = originalHandle;
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(
    `await press("Continue");await press("Lines & Systems");await until(()=>document.querySelector(".fx-spot"));const line=[...document.querySelectorAll("button.lineup-hit")].find(b=>b.getAttribute("aria-label")?.includes(${JSON.stringify(p.name)}));line.focus();await wait(250);await press("Full profile");await until(()=>document.querySelector(".fx-card-art .fx-noface svg")?.getBoundingClientRect().width>0);`,
  );
  assert(missing, "The test did not request the missing portrait");
  await run(
    'await press("Staff & Ownership");await press("Staff");await until(()=>document.querySelector("main .fx-noface svg")?.getBoundingClientRect().width>0)',
  );
  console.log("Missing player image and unpictured staff both displayed a silhouette");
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
