const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const art = require("../../src/main/chayka-art.cjs");
const folder = path.resolve(process.argv[2]);
assert(fs.existsSync(path.join(folder, "data", "players.csv")));
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-real-leagues-"));
app.setPath("userData", dir);
fs.writeFileSync(path.join(dir, "art.json"), JSON.stringify({ folder }));
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      show: false,
      width: 1440,
      height: 900,
      webPreferences: {
        offscreen: true,
        backgroundThrottling: false,
        preload: path.resolve(__dirname, "../../src/main/chayka-preload.cjs"),
      },
    });
    const sports = (app.chaykaSports = require("../../scripts/hockey-preview.cjs").loadSports(
      path.resolve(process.argv[3]),
    ));
    art.start(win);
    ipcMain.handle("beta:action", () => null);
    const run = (code) => win.webContents.executeJavaScript("(async()=>{" + code + "})()");
    async function load() {
      await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
      await run(`
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async f=>{for(let i=0;i<500;i++){if(f())return;await wait(60)}throw Error(document.body.innerText.slice(0,400))};
window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&!b.disabled&&b.textContent.trim()===t);
window.press=async t=>{await until(()=>button(t));button(t).click();await wait(300)};
window.world=async()=>{await press("League");await press("Hockey World");if(!document.querySelector(".fx-leagues"))await press("Hockey World");await until(()=>document.querySelector(".fx-leagues"))};
window.fields=()=>[...document.querySelectorAll(".fx-leagues tr[data-league]")].map(r=>({id:r.dataset.league,name:r.querySelector("button").innerText.trim().split("\\n").pop()})).filter(e=>!["main","affiliate","cup"].includes(e.id)&&!e.id.startsWith("missing:"));
window.openField=async e=>{if(!document.querySelector(".fx-leagues"))await world();document.querySelector('.fx-leagues tr[data-league="'+CSS.escape(e.id)+'"] button').click();await until(()=>document.querySelector(".fx-worldhead h2")?.innerText.trim()===e.name&&standings())};
window.standings=()=>document.querySelector('.fx-world .fx-sheet table, .fx-world table.fx-sheet')&&[...document.querySelectorAll('.fx-worldhome .fx-sheet tbody tr')].map(t=>({team:t.cells[1].querySelector(".fx-club > span:last-child").innerText.trim(),gp:t.cells[2].innerText,pts:t.cells[6].innerText}));
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
    }
    const out = path.resolve(process.argv[3]);
    const pack = JSON.parse(fs.readFileSync(path.join(out, "pack.json"), "utf8"));
    const shots = path.join(out, "screenshots");
    fs.mkdirSync(shots, { recursive: true });
    const snap = async (label) => {
      await run("await document.fonts.ready;await wait(250)");
      fs.writeFileSync(
        path.join(shots, label + ".png"),
        (await win.webContents.capturePage({ stayHidden: true })).toPNG(),
      );
    };
    await load();
    await run(
      'await press("New career");await until(()=>document.querySelector(".fx-pickclub")?.innerText.includes("Bruins"));await press("Next");const opt=document.querySelector("[data-unofficial]");if(!opt||opt.checked)throw Error("Expected explicit opt-in");opt.click();opt.scrollIntoView({block:"center"})',
    );
    if (sports) {
      pack.fields.push(...sports.fields);
      await run(
        'await until(()=>document.querySelector("[data-sports]"));const el=document.querySelector("[data-sports]");if(el.checked)throw Error("Not opt-in");el.click()',
      );
    }
    await snap("01-opt-in");
    await run('await press("Start career");await until(()=>button("League"));await wait(1800)');
    const started = Date.now();
    const day = await run(
      `const s=document.querySelector('[aria-label="Advance the calendar"]'),today=()=>document.querySelector("time").dateTime,was=today();s.value="week";s.dispatchEvent(new Event("change",{bubbles:true}));await until(()=>today()!==was&&button("Settings")&&!button("Stop"));await wait(1800);return today()`,
    );
    console.log("Advanced", day, Date.now() - started);
    await run(
      'await press("League");await press("Standings");await until(()=>document.querySelectorAll(".fx-ranks tbody .fx-club").length===32)',
    );
    await snap("nhl");
    await run(
      'document.querySelectorAll(".fx-level button")[1].click();await until(()=>document.querySelector(".fx-top h1")?.innerText.trim()==="AHL" && document.querySelectorAll(".fx-ranks tbody .fx-club").length===32)',
    );
    await snap("ahl");
    await run(
      'document.querySelectorAll(".fx-level button")[0].click();await until(()=>document.querySelector(".fx-top h1")?.innerText.trim()==="NHL")',
    );
    async function open() {
      await run("await world()");
      const listed = await run("return fields()");
      assert.deepEqual(
        listed.map((e) => e.id).sort(),
        pack.fields
          .slice(2)
          .map((w) => w.id)
          .sort(),
      );
    }
    async function select(w) {
      return run(
        `await openField(${JSON.stringify({ id: w.id, name: w.name })});return standings().map(r=>[r.team,r.gp,r.pts])`,
      );
    }
    await open();
    const first = {};
    async function checkListings(w) {
      const count = w.clubs.reduce(
        (n, c) => n + (Array.isArray(c.players) ? c.players.length : c.players),
        0,
      );
      const summary = await run('return document.querySelector("[data-pack]").innerText');
      assert(
        summary.includes((count || "0") + " local player listings"),
        w.name + " " + count + " " + summary,
      );
      if (sports?.games[w.name]) assert(summary.includes(sports.games[w.name] + " listed games"));
    }
    for (const w of pack.fields.slice(2)) {
      const rows = (first[w.id] = await select(w));
      assert.deepEqual(rows.map((r) => r[0]).sort(), w.clubs.map((c) => c.name).sort());
      await checkListings(w);
      assert.ok(rows.some((r) => Number(r[1]) > 0));
      if (sports && ["USHL", "Mestis", "NCAA"].includes(w.name))
        console.log(
          w.name,
          await run(
            'return [...document.querySelectorAll("[data-provider]")].map(i=>i.naturalWidth)',
          ),
          await run('return !!document.querySelector("[data-neutral]")'),
        );
      await snap(w.id);
      console.log(w.id, rows.length);
    }
    await load();
    await run('await press("Continue");await until(()=>button("League"))');
    assert.equal(await run('return document.querySelector("time").dateTime'), day);
    await open();
    for (const w of pack.fields.slice(2)) {
      assert.deepEqual(await select(w), first[w.id]);
      await checkListings(w);
    }
    await snap("reload");
    console.log(pack.fields.length - 2, "fields survived reload");
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
