/* Captures the start menu or the front office screens.
   Start menu: electron scripts/office-samples.cjs --start
   Front office: electron scripts/office-samples.cjs --trial-slot=blueline-<id>/BeAGM8 */
const { app } = require("electron");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const start = process.argv.includes("--start"), setup = process.argv.includes("--setup");
if (!start && !setup && !process.argv.some((a) => /^--trial-slot=blueline-[a-f0-9]{32}\/BeAGM\d+$/.test(a)))
  throw Error("Use --start, --setup or a disposable trial slot.");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "blue-office-"));
if (process.env.BLUE_SAMPLE_MEDIA) fs.cpSync(process.env.BLUE_SAMPLE_MEDIA, path.join(profile, "media"), { recursive: true });
if (setup) {
  const discovery = require("../src/main/discovery.cjs");
  const find = discovery.discover;
  discovery.discover = async (...args) => ({ ...(await find(...args)), game: "", saves: "" });
}
app.setPath("userData", profile);
const output = path.resolve(__dirname, "../..", "Blue-Line-UI-Samples");
fs.mkdirSync(output, { recursive: true });
const sizes = [["16x9", 1920, 1080], ["ultrawide", 3440, 1440]];
app.on("browser-window-created", (_, window) => {
  window.webContents.setBackgroundThrottling(false);
  window.webContents.on("console-message", (e) => { if (e.level === "error") console.error("renderer:", e.message); });
  window.webContents.once("did-finish-load", async () => {
    const contents = window.webContents, js = (code) => contents.executeJavaScript(code);
    const until = (test, ms = 60000) => js(`(async()=>{const end=Date.now()+${ms};while(Date.now()<end){if(${test})return true;await new Promise(r=>setTimeout(r,150))}throw Error(${JSON.stringify("Timed out: " + test)}+" "+document.body.innerText.slice(0,400))})()`);
    const click = (text) => js(`(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.title===${JSON.stringify(text)}||b.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error("Missing "+${JSON.stringify(text)});b.click()})()`);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const capture = async (name) => {
      for (const [label, width, height] of sizes) {
        await contents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
        await wait(900);
        const over = await js("({y:document.documentElement.scrollHeight-innerHeight,x:document.documentElement.scrollWidth-innerWidth})");
        if (over.x > 1 || over.y > 1) console.error("OVERFLOW", name, label, JSON.stringify(over));
        const { data } = await contents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(output, `${name}-${label}.png`), Buffer.from(data, "base64"));
      }
    };
    try {
      contents.debugger.attach("1.3");
      if (setup) { await until("document.querySelector('.setup')"); await capture("setup"); return app.quit(); }
      if (start) { await until("document.querySelector('.select-hero dd') && !document.querySelector('.select-heading span').textContent", 80000); await capture("start"); await click("Continue franchise"); await until("document.querySelector('.dashboard')"); console.log("opened:", await js("document.querySelector('.toolbar').innerText.slice(0,120)")); return app.quit(); }
      await until("document.querySelector('.dashboard')");
      await click("Settings"); await wait(200); await click("Enter edit mode"); await wait(100); await click("Confirm edit mode");
      await click("Front office"); await until("document.querySelector('.trade-center')");
      await wait(1500);
      await js(`(()=>{const l=document.querySelectorAll(".trade-center .asset-list");l[0].querySelectorAll(".asset-rows button")[3].click();})()`); await wait(200);
      await js(`document.querySelectorAll(".trade-center .asset-list")[1].querySelectorAll(".asset-rows button")[2].click()`); await wait(200);
      await click("Propose trade"); await wait(300); await capture("trades");
      await click("Find offers"); await wait(300); await capture("trade-offers");
      await click("Extensions"); await wait(500); await click("Present offer"); await wait(400); await capture("extensions");
      await until("[...document.querySelectorAll('.transaction button')].length"); await js("document.querySelector('.transaction button').click()");
      await until("document.querySelector('.transaction li,.transaction [role=alert]')"); console.log("extension review:", await js("document.querySelector('.transaction').innerText"));
      await click("Lines"); await wait(400);
      await js(`(()=>{const r=document.querySelectorAll(".line-row");r[0].querySelectorAll("button")[0].click()})()`); await wait(150);
      await js(`(()=>{const r=document.querySelectorAll(".line-row");r[2].querySelectorAll("button")[0].click()})()`); await wait(200); await capture("lines");
      await js("document.querySelector('.transaction button').click()"); await until("document.querySelector('.transaction li,.transaction [role=alert]')");
      console.log("lines review:", await js("document.querySelector('.transaction').innerText"));
      await click("Trading block"); await wait(400); await capture("trading-block");
      await click("Draft picks"); await wait(400); await capture("draft-picks");
      await click("Contracts"); await wait(700); await capture("contracts");
      await click("Roster"); await wait(700); await js("document.querySelector('.player-hit-row').click()"); await until("document.querySelector('.pc-hero')"); await wait(900); await capture("profile");
      app.quit();
    } catch (error) { console.error(error); app.exit(1); }
  });
});
require("../src/main/desktop.cjs");
