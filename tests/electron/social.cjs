// npm exec -- electron tests/electron/social.cjs [--art=path] after a Vite build.
const assert = require("node:assert/strict");
const path = require("node:path"),
  fs = require("node:fs");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-social-"));
app.setPath("userData", dir);
const folder = process.argv.find((s) => s.startsWith("--art="))?.slice(6);
if (folder) fs.writeFileSync(path.join(dir, "art.json"), JSON.stringify({ folder }));
async function test() {
  console.log(dir);
  const win = new BrowserWindow({
    show: false,
    width: 1024,
    height: 768,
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
  const run = (code) => wc.executeJavaScript(`(async()=>{${code}})()`);
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async f=>{for(let i=0;i<300;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,650))};
window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
window.visibleCards=()=>[...document.querySelectorAll(".fx-wall-posts > div:not(.fx-wall-ruler) > article")];
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  const f = "../../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "season", "market", "art", "social", "core"].map((n) => import(f + n + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
  const config = { ...x.defaultConfig(), seed: 229 };
  const source =
    folder &&
    x.artFrom(
      Object.fromEntries(
        ["clubs", "players", "ratings", "coaches"].map((k) => [
          k,
          fs.readFileSync(path.join(folder, "data", k + ".csv"), "utf8"),
        ]),
      ),
    );
  let l = x.createLeague(
    config,
    undefined,
    source ? x.localTeams(source, x.looksFor(source, config.clubs)) : undefined,
  );
  for (let i = 0; i < 8; i++) {
    l = (await x.advance(l, x.quickEngine, "week")).league;
    if (x.blocker(l)) l = x.assistantRoster(l);
  }
  const coach = l.staff.find((s) => s.clubId === l.user && s.role === "Head coach");
  const scorer = x
    .roster(l, l.user)
    .find((p) => Object.values(l.players).filter((other) => other.name === p.name).length === 1);
  coach.name = "Avery Social Coach";
  x.logMove(l, "Staff", coach.name + " hired as head coach", l.user);
  x.logMove(l, "Signing", scorer.name + ", 4 years at $9M", l.user);
  console.log(l.date, l.source.kind, x.feed(l).length);
  await load();
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(
    'button("Continue").click();await until(()=>button("Social"));button("Social").click();await until(()=>visibleCards().length);await document.fonts.ready',
  );
  const snap = async (name) =>
    fs.writeFileSync(
      path.join(dir, name + ".png"),
      (await wc.capturePage({ stayHidden: true })).toPNG(),
    );
  for (const [width, height] of [
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [2560, 1080],
    [5120, 1440],
  ]) {
    win.setContentSize(width, height);
    await run(`await until(()=>innerWidth===${width}&&innerHeight===${height});await wait(500)`);
    for (const tab of ["Everything", "Your team", "Hot takes", "Insiders", "Memes"]) {
      await run(`await until(()=>button("${tab}"));button("${tab}").click();await wait(400)`);
      const check = await run(`
 const cards=visibleCards(),root=document.querySelector("main");
 return {count:cards.length,art:cards.map(c=>c.querySelector("[data-art]")?.dataset.art).filter(Boolean),
 overflow:[document.scrollingElement,root,...cards].filter(c=>c.scrollWidth>c.clientWidth+2||c.scrollHeight>c.clientHeight+2).map(c=>c.className),
 mine:cards.every(c=>!!c.dataset.mine), kinds:cards.map(c=>c.dataset.kind)}`);
      console.log(width, tab, check.count, check.art, check.overflow);
      if ([1024, 1920, 2560].includes(width)) await snap(width + "-" + tab);
      assert.deepEqual(check.overflow, []);
      if (tab === "Your team") assert.ok(check.mine);
      if (tab === "Hot takes") assert.ok(check.kinds.every((k) => ["Bait", "Analyst"].includes(k)));
      if (tab === "Insiders") assert.ok(check.kinds.every((k) => k === "Insider"));
      if (tab === "Everything" || tab === "Memes") assert.ok(check.count);
    }
    await run('button("Everything").click();await wait(400)');
  }
  await run(
    'const v=document.querySelector(".social-voices button");v.click();await wait(400);if(!document.querySelector(".social-clear")||!visibleCards().every(c=>c.innerText.includes(v.querySelector("strong").innerText)))throw Error("Author filter failed");document.querySelector(".social-clear").click();await wait(500);button("Older").focus();document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))',
  );
  await run(
    'await wait(700);if(button("Newer").disabled)throw Error("Keyboard page activation failed: "+document.activeElement.outerHTML.slice(0,250));button("Newer").click();await wait(500)',
  );
  await run(`
 const game=visibleCards().find(c=>!c.dataset.mine&&[...c.querySelectorAll("button")].some(b=>b.textContent==="See the game"));
 const link=[...game.querySelectorAll("button")].find(b=>b.textContent==="See the game");
 link.click();await until(()=>button("Back")&&document.querySelector("main h1")?.textContent.match(/\\d/));button("Back").click();
 await until(()=>visibleCards().length);
 const trend=document.querySelector(".fx-trends button"),club=trend.querySelector("strong").innerText;
 trend.click();await until(()=>document.querySelector(".fx-clubhead select")?.selectedOptions[0]?.textContent===club);`);
  await run(`button("Social").click();await until(()=>visibleCards().length);
  button("Everything").click();await wait(400);
  const match=(kind,name)=>visibleCards().flatMap(c=>[...c.querySelectorAll("[data-entity="+kind+"]")]).find(b=>b.textContent===name);
  match("player",${JSON.stringify(scorer.name)}).click();
  await until(()=>[...document.querySelectorAll("h1")].some(h=>h.textContent===${JSON.stringify(scorer.name)}));
  document.querySelector("[data-player-back]").click();
  await until(()=>document.querySelector("main.fx-social:not([hidden])")&&button("Insiders"));
  button("Insiders").click();await wait(500);
  while(!match("club",${JSON.stringify(coach.name)}) && button("Older") && !button("Older").disabled){
    button("Older").click();await wait(400);
  }
  await until(()=>match("club",${JSON.stringify(coach.name)}));
  match("club",${JSON.stringify(coach.name)}).click();
  await until(()=>document.querySelector(".fx-clubhead")?.innerText.includes(${JSON.stringify(coach.name)}));`);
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
