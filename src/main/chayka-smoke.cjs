// Plays through the built game in its own window: start a career, sign, simulate, reload, continue.
// Run by "electron . --smoke" and by the packaged app with --smoke. Uses a new, empty data folder.
const { app } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");

const helpers = `
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.button = (t) => [...document.querySelectorAll("button")].find(
    (b) => b.offsetParent && !b.disabled && (b.textContent.trim().startsWith(t) || b.getAttribute("aria-label") === t));
  window.until = async (what, test, ms = 60000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(50)) { const v = test(); if (v) return v; }
    throw Error("Timed out: " + what);
  };
  window.press = async (t) => { (await until("button " + t, () => button(t), 15000)).click(); await wait(80); };
  window.head = () => document.querySelector(".club-wire")?.innerText.replace(/\\s+/g, " ") + " " + document.querySelector("time")?.dateTime;
  true`;
module.exports = async (win) => {
  const run = (code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`);
  const errors = [];
  win.webContents.on("console-message", (e) => e.level === "error" && errors.push(e.message));
  const out = { version: app.getVersion(), electron: process.versions.electron, steps: [] };
  const step = async (name, code) => {
    const at = Date.now();
    out.steps.push({ name, result: await run(code), ms: Date.now() - at });
  };
  await run(helpers);
  await step(
    "new career",
    `await press("New career"); await press("Start career"); await until("home", head); return head()`,
  );
  await step(
    "every page opens",
    `const seen = [];
     for (const p of ["Inbox","Calendar","Roster","Contracts","Transactions","Scouting","Draft","League","Analytics","Staff","Finances","Owner","Settings","Home"]) {
       await press(p); seen.push((await until(p, () => document.querySelector("h1")?.textContent, 5000)));
     }
     return seen`,
  );
  await step(
    "simulate a week",
    `const s = document.querySelector('[aria-label="Advance the calendar"]'), was = head();
     Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, "week");
     s.dispatchEvent(new Event("change", { bubbles: true }));
     await until("the week", () => head() !== was && button("Settings") && !button("Stop"));
     await wait(1500);
     const bad = document.querySelector('.fx-message[data-error]')?.innerText;
     if (bad) throw Error(bad);
     return (window.name = head())`,
  );
  await win.loadURL(win.webContents.getURL());
  await run(helpers);
  await step(
    "reload and continue",
    `await press("Continue"); await until("home", head);
     if (head() !== window.name) throw Error("The career changed: " + head() + " was " + window.name);
     return head()`,
  );
  const shot = process.argv.find((a) => a.startsWith("--shot="))?.slice(7);
  if (shot) {
    win.showInactive();
    await run("await wait(400)");
    fs.writeFileSync(path.resolve(shot), (await win.webContents.capturePage()).toPNG());
  }
  if (errors.length) throw Error("Console errors: " + errors.join("; "));
  const file = process.argv.find((a) => a.startsWith("--out="))?.slice(6);
  if (file) fs.writeFileSync(path.resolve(file), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
  app.exit(0);
};
