const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const art = require("../../src/main/chayka-art.cjs");
const folder = path.resolve(process.argv[2]);
assert(fs.existsSync(path.join(folder, "data", "players.csv")));
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-real-leagues-"));
app.disableHardwareAcceleration();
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
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
    }
    const out = path.resolve(process.argv[3]);
    const pack = JSON.parse(fs.readFileSync(path.join(out, "pack.json"), "utf8"));
    const shots = path.join(out, "development-shots");
    fs.mkdirSync(shots, { recursive: true });
    const snap = async (label) => {
      await run(
        "await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await wait(1800)",
      );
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
    const start = Date.now();
    await run('await press("Start career");await until(()=>button("League"));await wait(1800)');
    const started = Date.now();
    console.log("Start", started - start);
    const day = await run(
      `const s=document.querySelector('[aria-label="Advance the calendar"]'),today=()=>document.querySelector("time").dateTime,was=today();s.value="week";s.dispatchEvent(new Event("change",{bubbles:true}));await until(()=>today()!==was&&button("Settings")&&!button("Stop"));await wait(1800);return today()`,
    );
    console.log(day, Date.now() - started);
    const inspect = async (label) => {
      await run(
        'await press("Development");await until(()=>document.querySelector("[data-development]"))',
      );
      console.log(
        label,
        await run('return document.querySelector("[data-development]").innerText.slice(0,450)'),
      );
      assert(
        await run(
          'return document.querySelector("[data-development]").innerText.includes("Only simulated career games count")',
        ),
      );
      win.webContents.invalidate();
      await snap(label);
      await run('document.querySelector("[data-player-back]").click();await wait(400)');
    };
    await run(
      'await press("Scouting & Draft");await press("Prospects");await until(()=>document.querySelector("tbody button.fx-name"));document.querySelector("tbody button.fx-name").click();await wait(400)',
    );
    await inspect("draft-development");
    await run(
      'await press("Roster");await until(()=>document.querySelector("tbody button.fx-name"))',
    );
    console.log(await run('return document.querySelector("table").innerText.slice(0,350)'));
    await run(
      `const rows=[...document.querySelectorAll("tbody tr")],age=[...document.querySelectorAll("thead th")].findIndex(t=>/^age/i.test(t.innerText.trim()));const r=rows.find(r=>r.querySelector("button.fx-name")&&Number(r.cells[age]?.innerText)>15&&Number(r.cells[age].innerText)<=24);if(!r)throw Error("No young roster player");r.querySelector("button.fx-name").click();await wait(400)`,
    );
    await inspect("pro-development");
    await run(
      'document.querySelectorAll(".fx-level button")[1].click();await wait(700);await press("Goalies");await wait(500)',
    );
    if (
      await run(
        `const rows=[...document.querySelectorAll("tbody tr")],age=[...document.querySelectorAll("thead th")].findIndex(t=>/^age/i.test(t.innerText.trim()));const r=rows.find(r=>r.querySelector("button.fx-name")&&Number(r.cells[age]?.innerText)>15&&Number(r.cells[age].innerText)<=24);if(!r)return false;r.querySelector("button.fx-name").click();await wait(700);if(button("Development"))return true;document.querySelector("[data-player-back]")?.click();await wait(400);return false`,
      )
    )
      await inspect("goalie-development");
    await run('document.querySelectorAll(".fx-level button")[0].click();await wait(700)');
    await run('await press("Contracts & Cap");await press("Draft rights");await wait(500)');
    console.log(await run("return document.body.innerText.slice(-350)"));
    if (
      await run(
        'const b=document.querySelector("tbody button.fx-name");if(!b)return false;b.click();await wait(400);return !!button("Development")',
      )
    )
      await inspect("rights-development");
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
