// After a game build, run with Electron. Uses a disposable generated career and no local artwork.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-prospects-"));
app.setPath("userData", dir);
fs.writeFileSync(path.join(dir, "art.json"), JSON.stringify({ folder: null }));
async function test() {
  console.log(dir);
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
  const wc = win.webContents,
    errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  art.start(win);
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
  const l = createLeague({ ...defaultConfig(), seed: 4102, clubs: 8, playoffClubs: 4, games: 28 });
  const { portraitOf } = await import("../../src/renderer/sim/franchise/people.mts");
  const pool = Object.values(l.players).filter((p) => p.status === "pool");
  async function save() {
    await load();
    await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").put(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  }
  await save();
  async function open(p, suffix = "") {
    await load();
    const png =
      await run(`await press("Continue");if(${!!suffix}){await press("Roster");const b=()=>[...document.querySelectorAll('[aria-label="Players"] table .fx-name')].find(b=>[...b.childNodes].some(n=>n.nodeType===3&&n.textContent===${JSON.stringify(p.name)}));await until(b);b().click();}else{await press("Scouting & Draft");await press("Scout rankings");
    const row=()=>[...document.querySelectorAll("[aria-label=Boards] tbody .fx-name")].find(b=>b.textContent.trim()===${JSON.stringify(p.name)});
    await until(()=>document.querySelector("[aria-label=Boards] tbody tr"));if(!row()) await press("Next");await until(row);row().scrollIntoView({block:"center"});await until(()=>row().querySelector("canvas[data-drawn]"));row().click();}
    const pic=()=>document.querySelector(".fx-card-art canvas[data-drawn]");
    await until(pic);let c=pic(),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    if(d[3]||d[(c.width-1)*4+3]||d[4*(c.width*Math.floor(c.height/2)+Math.floor(c.width/2))+3]!==255) throw Error("alpha");
    if(c.width!==720||c.height!==480) throw Error("wrong resolution"); return c.toDataURL().split(",")[1]`);
    console.log(p.id, p.name, portraitOf(l, p).look.hair, png.length);
    const data = Buffer.from(png, "base64");
    fs.writeFileSync(path.join(dir, p.id + suffix + ".png"), data);
    return require("electron").nativeImage.createFromBuffer(data).toBitmap();
  }
  const first = await open(pool[0]);
  for (const i of [3, 8, 12]) assert.ok(!first.equals(await open(pool[i])));
  const again = await open(pool[0]);
  for (let i = 3; i < first.length; i += 4) assert.equal(first[i], again[i]);
  // Two disposable roster snapshots exercise the native player page after signing and moving.
  const p = pool[0];
  let previous = first;
  for (const club of l.clubs.slice(0, 2)) {
    l.user = club.id;
    Object.assign(p, {
      status: "club",
      clubId: club.id,
      contract: { years: 3, entry: true, salary: 1000000 },
    });
    await save();
    const jersey = await open(p, "-" + club.id);
    assert.ok(!jersey.equals(previous));
    // Facial silhouette above the collar is unchanged. Ignore tiny RGB rounding.
    for (let i = 3; i < 720 * 250 * 4; i += 4) assert.equal(first[i], jersey[i]);
    previous = jersey;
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
