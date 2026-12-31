// Exercise the development launcher against a disposable copy of the manifest.
const { app } = require("electron"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "unofficial-launch-check-"));
const file = path.join(dir, "pack.json");
fs.copyFileSync(process.argv[2], file);
const companion = path.join(path.dirname(process.argv[2]), "artwork.json");
if (fs.existsSync(companion)) fs.copyFileSync(companion, path.join(dir, "artwork.json"));
const sports = path.join(path.dirname(process.argv[2]), "sports.json");
if (fs.existsSync(sports)) fs.copyFileSync(sports, path.join(dir, "sports.json"));
process.argv[2] = file;
app.once("browser-window-created", (_, win) => {
  win.once("show", () => win.hide());
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once("did-finish-load", async () => {
    try {
      assert.equal(app.getPath("userData"), path.join(dir, "private-profile", "Project Chayka"));
      const status = await win.webContents.executeJavaScript(`(async()=>{
const wait=()=>new Promise(r=>setTimeout(r,100));
const click=async text=>{for(let i=0;i<200;i++){const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===text&&!b.disabled);if(b){b.click();await wait();return}await wait()}throw Error(text)};
await click("New career");
for(let i=0;i<100&&!document.querySelector(".fx-pickclub")?.innerText.includes("Bruins");i++)await wait();
if(!document.querySelector(".fx-pickclub")?.innerText.includes("Bruins"))throw Error("Missing supplied teams");
await click("Next");
return document.querySelector("[data-unofficial]")?.checked;
})()`);
      assert.equal(status, false);
      if (fs.existsSync(sports))
        assert.equal(
          await win.webContents.executeJavaScript(
            '(async()=>{document.querySelector("[data-unofficial]").click();await new Promise(r=>setTimeout(r,300));return document.querySelector("[data-sports]")?.checked})()',
          ),
          false,
        );
      if (fs.existsSync(companion))
        assert(
          JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "art.json"), "utf8"))
            .nhlFolder,
        );
      console.log("Temporary launcher opened local teams with isolated profile and opt-in off");
      app.exit(0);
    } catch (e) {
      console.error(e);
      app.exit(1);
    }
  });
});
require("../../scripts/unofficial-local.cjs");
