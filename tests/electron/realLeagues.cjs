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
    const { artRows } = await import("../../src/renderer/sim/franchise/art.mts");
    const { verifiedName } = await import("../../src/renderer/sim/franchise/realLeagues.mts");
    const local = artRows(fs.readFileSync(path.join(folder, "data", "teams.csv"), "utf8"));
    async function verify() {
      const top = await run(`await press("League");await press("Standings");
const clubs=()=>[...document.querySelectorAll(".fx-ranks tbody .fx-club")].map(t=>t.textContent.trim()).sort();
const result={};
for(const i of [0,1,0]){
const level=["NHL","AHL"][i];
if(i||result.NHL){document.querySelectorAll(".fx-level button")[i].click();await wait(400)}
await until(()=>document.querySelector(".fx-top h1")?.innerText.trim()===level&&clubs().length===32);
result[level]=clubs();
}
return result`);
      assert.deepEqual(
        top.AHL,
        local
          .filter((t) => t.league === "AHL")
          .map((t) => t.name)
          .sort(),
      );
      assert.deepEqual(
        top.NHL,
        local
          .filter((t) => t.league === "NHL®" && !t.name.includes("All-Stars"))
          .map((t) => t.name)
          .sort(),
      );
      assert.ok(top.AHL.includes("Hamilton Hammers") && !top.AHL.includes("Hamilton Havoc"));
      console.log("NHL and AHL labels matched", top.NHL.length, top.AHL.length);
      const result = await run(
        `await press("League");await press("Other leagues");await until(()=>document.querySelector('[aria-label="Local standings"]'));return [document.querySelector('[aria-label="Local standings"]').innerText,document.body.innerText.match(/Northland Junior|Alpine Pro|United College|Nordic Junior|Central Junior/),[...document.querySelectorAll("label.fx-pick")].find(e=>e.querySelector("span").textContent==="Local league").querySelector("select").options.length]`,
      );
      assert.match(result[0], /Barrie Colts/);
      assert.ok(
        await run('return !!button("Local leagues") && !!button("World juniors (simulation)")'),
      );
      assert.equal(result[1], null);
      assert.equal(result[2], 12);
      const names =
        await run(`const picker=[...document.querySelectorAll("label.fx-pick")].find(e=>e.querySelector("span").textContent==="Local league").querySelector("select");
const counts={};
for(const option of picker.options){
picker.value=option.value;
picker.dispatchEvent(new Event("change",{bubbles:true}));
await wait(230);
const table=document.querySelector('[aria-label="Local standings"]');
counts[option.value]=[...table.querySelectorAll("tbody tr td:first-child")].map(t=>t.textContent.trim()).sort();
if(option.value==="PWHL"&&!table.innerText.includes("Hamilton Havoc"))throw Error("Expansion alias missing");
}
return counts`);
      const counts = {};
      for (const [name, clubs] of Object.entries(names)) {
        assert.deepEqual(
          clubs,
          local
            .filter((t) => t.league === name)
            .map((t) => verifiedName(name, t.name))
            .sort(),
        );
        counts[name] = clubs.length;
      }
      const missing = await run(
        `document.querySelector("[data-local-coverage] summary").click();await wait(100);return document.querySelector("[data-local-coverage]").innerText`,
      );
      assert.match(missing, /NCAA, USHL, Mestis/);
      assert.deepEqual(counts, {
        OHL: 20,
        WHL: 23,
        QMJHL: 18,
        SHL: 14,
        Liiga: 17,
        HockeyAllsvenskan: 14,
        DEL: 14,
        "Extraliga ledniho hokeje": 14,
        "ICE Hockey League": 14,
        "National League": 14,
        ECHL: 30,
        PWHL: 12,
      });
      console.log("Real league browser", counts);
    }
    await load();
    await run(
      'await press("New career");await until(()=>document.querySelector(".fx-pickclub")?.innerText.includes("Bruins"));await press("Next");await press("Start career");await until(()=>button("League"));await wait(1800)',
    );
    await verify();
    await load();
    await run('await press("Continue");await until(()=>button("League"))');
    await verify();
    // Exercise the same league picker after Continue. A long club or player name used to
    // push entire goalie columns off the right edge at the minimum window size.
    win.setContentSize(1024, 768);
    win.webContents.setZoomFactor(1.25);
    const compact = await run(`
      await until(() => innerWidth >= 818 && innerWidth <= 820);
      const picker = [...document.querySelectorAll("label.fx-pick")]
        .find(e => e.querySelector("span").textContent === "Local league").querySelector("select");
      document.querySelector("[data-local-coverage]").open = false;
      const failures = [];
      for (const option of picker.options) {
        picker.value = option.value;
        picker.dispatchEvent(new Event("change", { bubbles: true }));
        await until(() => document.querySelector('[aria-label="Local league details"]').textContent.includes(option.value));
        for (const [tab, last] of [["Skaters", "pts"], ["Goalies", "pct"]]) {
          button(tab).click();
          await until(() => document.querySelector('[aria-label="Local league players"] th:last-child')?.dataset.col === last);
          const box = document.querySelector('[aria-label="Local league players"]');
          if (!box.clientWidth || box.scrollWidth > box.clientWidth + 1 ||
              [...box.querySelectorAll("td, th")].some(cell => cell.scrollWidth > cell.clientWidth + 1)) {
            failures.push([option.value, tab, box.clientWidth, box.scrollWidth]);
          }
        }
      }
      return failures`);
    assert.deepEqual(compact, []);
    console.log("Compact skaters and goalies passed at 1024 x 768 and 125% zoom");
    win.setContentSize(940, 640);
    assert(
      await run(`
        await until(() => innerWidth >= 751 && innerWidth <= 753);
        const picker = [...document.querySelectorAll("label.fx-pick")]
          .find(e => e.querySelector("span").textContent === "Local league").querySelector("select");
        picker.value = "OHL";
        picker.dispatchEvent(new Event("change", { bubbles: true }));
        await until(() => document.querySelector('[aria-label="Local standings"]').innerText.includes("Barrie Colts"));
        const rail = document.querySelector('[aria-label="Local league details"] .fx-panel-body');
        return rail.clientWidth > 0 && rail.scrollWidth <= rail.clientWidth + 1`),
      "Minimum-size local standings fit the detail panel",
    );
    console.log("New real opening and reload passed");
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
