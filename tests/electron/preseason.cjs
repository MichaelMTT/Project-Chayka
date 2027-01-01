// Run after build:game. Optional supplied folder is read locally, never photographed.
const { app, BrowserWindow, ipcMain } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const art = require("../../src/main/chayka-art.cjs");
const folder = process.argv[2] || null;
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-preseason-"));
app.setPath("userData", dir);
fs.writeFileSync(path.join(dir, "art.json"), JSON.stringify({ folder }));
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      show: false,
      width: 1920,
      height: 1080,
      useContentSize: true,
      webPreferences: {
        offscreen: true,
        backgroundThrottling: false,
        preload: path.resolve(__dirname, "../../src/main/chayka-preload.cjs"),
      },
    });
    art.start(win);
    ipcMain.handle("beta:action", () => null);
    const run = (code) => win.webContents.executeJavaScript("(async()=>{" + code + "})()");
    async function load() {
      await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
      await run(`
window.wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
window.until=async f=>{for(let i=0;i<550;i++){if(f())return;await wait(70)}throw Error(document.body.innerText.slice(0,460))};
window.button=t=>t==="Save"?document.querySelector(".fx-save"):[...document.querySelectorAll("button")].find(b=>b.offsetParent && !b.disabled && (b.innerText.trim()===t || b.getAttribute("aria-label")===t));
window.press=async t=>{await until(()=>button(t));button(t).click();await wait(260)};
window.date=()=>document.querySelector("time")?.dateTime;
window.move=async target=>{
const was=date(),s=document.querySelector('[aria-label="Advance the calendar"]');
if(!s||s.disabled)throw Error("Calendar unavailable");
s.value=target;
s.dispatchEvent(new Event("change",{bubbles:true}));
await until(()=>date()!==was && !button("Stop"));
await wait(550);return date()};
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"));
`);
    }
    async function photo(name) {
      if (folder) return;
      await run("await wait(500)");
      const png = await win.webContents.capturePage();
      fs.writeFileSync(path.join(dir, name + ".png"), png.toPNG());
      console.log(name, dir, png.getSize());
    }
    await load();
    await run(
      'await press("New career");await press("Next");await press("Start career");await until(()=>button("League"));await wait(1000)',
    );
    assert.equal(await run("return date()"), "2026-09-16");
    if (folder) assert(await run('return document.body.innerText.includes("Bruins")'));
    await photo("Training-camp");
    if (folder && process.argv.includes("--opening-market")) {
      const expected = ["Austin Watson", "James Van Riemsdyk", "Jonathan Drouin", "Travis Hamonic"];
      await run('await press("Free Agents & Waivers");await until(()=>button("Real players (4)"))');
      assert.match(
        await run('return document.querySelector(".fx-frenzy-board header").innerText'),
        /4 real.*96 generated/,
      );
      const names = await run(
        'await press("Real players (4)");await until(()=>button("Show all (100)"));return [...document.querySelectorAll(".fx-frenzy-board li strong")].map(b=>b.title).sort()',
      );
      assert.deepEqual(names, expected);
      await run(
        'await press("Save");await until(()=>document.body.innerText.includes("Career saved."))',
      );
      const saved = await run(`return new Promise((resolve,reject)=>{
        const db=indexedDB.open("project-chayka",1);
        db.onerror=()=>reject(db.error);
        db.onsuccess=()=>{
          const req=db.result.transaction("careers").objectStore("careers").getAll();
          req.onerror=()=>reject(req.error);
          req.onsuccess=()=>{
            const all=Object.values(req.result[0].players);
            db.result.close();
            const free=all.filter(p=>p.status==="free");
            const imported=free.filter(p=>p.real);
            resolve([free.length,imported.map(p=>p.name).sort(),imported.every(p=>!p.contract&&!p.clubId&&!p.ahlDeal&&all.filter(q=>q.birth===p.birth&&q.name===p.name).length===1)]);
          };
        };
      })`);
      assert.deepEqual(saved, [100, expected, true]);
      console.log(
        "Opening market saved with four distinct unsigned imports and 96 generated players",
      );
    }
    await run(`
      await press("Roster");
      await until(()=>document.querySelector('button[title="Assign to AHL. Waivers required"]'));
      document.querySelector('button[title="Assign to AHL. Waivers required"]').click();
      await until(()=>button("Place on waivers"));
    `);
    await photo("Camp-waiver-review");
    const moved = await run(`
      await press("Cancel");
      const cut=document.querySelector('button[title="Assign to AHL. Waiver-exempt"]');
      if(!cut)return false;
      window.cutName=cut.closest("tr").querySelector("td").innerText.trim();
      cut.click();
      await until(()=>document.body.innerText.includes("assigned to the AHL."));
      return true;
    `);
    console.log("Camp waiver preview passed. Exempt assignment", moved);
    const added = await run(`
      document.querySelectorAll(".fx-level button")[1].click();
      await wait(550);
      await press("Roster");
      if(window.cutName) {
        const recall=()=>[...document.querySelectorAll("tr")].find(row=>row.querySelector("td")?.innerText.trim()===cutName)?.querySelector(".fx-recall button:last-child");
        await until(recall);
        recall().click();
        await until(()=>document.body.innerText.includes("recalled to the NHL."));
      }
      await press("AHL contracts (${folder ? 2 : 0})");
      await until(()=>document.querySelector('[aria-label="AHL candidate"]')||document.body.innerText.includes("No eligible depth players available."));
      if(!document.querySelector('[aria-label="AHL candidate"]')){
        if([...document.querySelectorAll("button")].some(b=>b.innerText.startsWith("Sign AHL SPC")))throw Error("Ineligible AHL signing available");
        return false;
      }
      const pick=document.querySelector('[aria-label="AHL candidate"]');
      pick.value=[...pick.options].find(o=>!o.text.includes(" G ")).value;
      pick.dispatchEvent(new Event("change",{bubbles:true}));
      await wait(350);
      [...document.querySelectorAll("button")].find(b=>b.innerText.startsWith("Sign AHL SPC")).click();
      await until(()=>button("AHL contracts (${folder ? 3 : 1})"));
      await wait(400);
      return true;
    `);
    if (!folder) assert.equal(added, true, "Generated career must complete an AHL signing");
    console.log(
      added ? "AHL signing passed" : "Supplied pool correctly reports no eligible AHL depth",
    );
    await photo("AHL-contracts");
    await run(
      'await press("NHL offer");await until(()=>document.body.innerText.includes("NHL contract offer"))',
    );
    await photo("NHL-offer");
    await run(
      'document.querySelectorAll(".fx-level button")[0].click();await wait(350);await press("Home")',
    );
    await run('await press("Schedule")');
    assert.equal(
      await run(
        'return [...document.querySelectorAll(".fx-date button")].filter(b=>b.innerText.includes("Preseason")).length',
      ),
      4,
    );
    await photo("Preseason-calendar");
    await run(
      'await press("Home");document.querySelector(".fx-advance .primary").click();await until(()=>button("Watch game"));',
    );
    assert.equal(await run("return date()"), "2026-09-19");
    assert.equal(await run('return await move("day")'), "2026-09-20");
    await photo("Exhibition-review");
    await run(
      'await press("Save");await until(()=>document.body.innerText.includes("Career saved."))',
    );
    await load();
    await run('await press("Continue");await until(()=>button("League"))');
    assert.equal(await run("return date()"), "2026-09-20");
    assert.equal(await run('return await move("phase")'), "2026-09-29");
    await photo("Opening-night");
    assert.equal(await run('return await move("day")'), "2026-09-30");
    await run(
      'await press("Save");await until(()=>document.body.innerText.includes("Career saved."))',
    );
    await load();
    await run('await press("Continue");await until(()=>button("League"))');
    assert.equal(await run("return date()"), "2026-09-30");
    await run(
      `document.querySelectorAll(".fx-level button")[1].click();await wait(500);await press("Roster");await until(()=>button("AHL contracts (${(folder ? 2 : 0) + Number(added)})"));`,
    );
    console.log("Preseason, affiliate, first regular games and two reloads passed");
  })
  .then(
    () => app.exit(0),
    (err) => {
      console.error(err);
      app.exit(1);
    },
  );
