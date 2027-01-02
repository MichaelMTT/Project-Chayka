const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "chayka-ui238-"));
app.setPath("userData", dir);
app.disableHardwareAcceleration();
app.on("window-all-closed", () => {});
const root = process.cwd();
const file = path.resolve(root, "trials/career238/franchise.html");
const src = path.resolve(root, "src/renderer/sim/franchise");
const { createLeague, defaultConfig } = require(path.join(src, "create.mts"));
const { checkLeague } = require(path.join(src, "storage.mts"));
const tables = process.env.CHAYKA_QA_TABLES;
function realCareer() {
  const { artFrom, localTeams, looksFor } = require(path.join(src, "art.mts"));
  const art = artFrom(
    Object.fromEntries(
      ["teams", "clubs", "players", "ratings", "coaches", "nations"].map((k) => [
        k,
        fs.readFileSync(path.join(tables, k + ".csv"), "utf8"),
      ]),
    ),
  );
  const clubs = localTeams(art, looksFor(art, 32));
  assert.equal(clubs?.length, 32);
  return createLeague({ ...defaultConfig(), seed: 23844 }, undefined, clubs, art.freeAgents);
}
const march = process.env.CHAYKA_QA_MARCH;
const l = march
  ? checkLeague(JSON.parse(fs.readFileSync(march, "utf8")))
  : tables
    ? realCareer()
    : createLeague({ ...defaultConfig(), seed: 23844, clubs: 32, playoffClubs: 16, games: 84 });
const p = Object.values(l.players).find(
  (p) => p.clubId === l.user && p.status === "club" && p.position === "C",
);
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      show: false,
      width: 1024,
      height: 768,
      useContentSize: true,
      webPreferences: { backgroundThrottling: false, offscreen: true },
    });
    const wc = win.webContents;
    const run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
    wc.on("console-message", (e) => {
      if (e.level === "error") console.log(e.message.slice(0, 120));
    });
    async function load() {
      await win.loadFile(file);
      await run(`
 window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.until=async(f,why)=>{for(let i=0;i<120;i++){const a=f();if(a)return a;await wait(80)}throw Error(why+" / "+document.body.innerText.slice(0,340))};
 window.btn=t=>[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.textContent.trim()===t&&!b.disabled);
 window.press=async t=>{(await until(()=>btn(t),t)).click();await wait(300)};
 window.entry=(k)=>document.querySelector('[data-skill-entry="'+k+'"]');
 window.inspectFit=async(k)=>{
 const a=await until(()=>entry(k),k);
 a.scrollIntoView({block:'center'});
 (a.querySelector("summary")||a).click();await wait(200);
 const report=await until(()=>document.querySelector("dialog[open] [data-skill-report],details[open][data-skill-entry] [data-skill-report]"),'report');
 if(!['Offense','Defense','Physicals','Intangibles','Role fit'].every(t=>report.innerText.includes(t)))throw Error("missing category");
 if(report.scrollWidth>report.clientWidth+2)throw Error('width '+k);
 const own=report.innerText.includes("Fictional model")||report.innerText.includes("Broad roster priors");
 if(k==="scout"&&own)throw Error("Rival prior visible");
 if(k==="profile"&&!own)throw Error("Missing club ranges");
 if(report.textContent.includes("&middot;"))throw Error("Encoding");
 const compare=report.querySelector("select");
 if(k==="profile"){
 if(!compare||compare.options.length<2)throw Error("Missing comparable roles");
 compare.closest("details").open=true;
 compare.selectedIndex=1;compare.dispatchEvent(new Event("change",{bubbles:true}));await wait(160);
 if(compare.selectedIndex!==1)throw Error("role choice lost");
 }
 const controls=report.querySelectorAll("button");
 controls[1].click();await wait(100);
 if(controls[1].getAttribute("aria-pressed")!=="true")throw Error("pillar filter");
 const answer=[k,own?"club":"scouted only",controls.length];
 const d=report.closest("dialog");
 if(d)d.querySelector("button").click();
 return answer;
 };
 await until(()=>btn("Continue")||document.body.innerText.includes("No careers yet"),"start");
 `);
    }
    await load();
    await run(
      `await new Promise((ok,fail)=>{const q=indexedDB.open("project-chayka",1);q.onsuccess=()=>{const t=q.result.transaction("careers","readwrite");t.objectStore("careers").add(${JSON.stringify(checkLeague(JSON.parse(JSON.stringify(l))))});t.oncomplete=ok;t.onabort=fail}})`,
    );
    await load();
    await run('await press("Continue");await press("Roster")');
    if (march) {
      const { blocker } = require(path.join(src, "season.mts"));
      const { payroll, needsWaivers } = require(path.join(src, "market.mts"));
      const { clubOf } = require(path.join(src, "core.mts"));
      const { repairLines } = require(path.join(src, "lines.mts"));
      assert.equal(l.config.seed, 23844);
      assert.equal(l.source.kind, "original");
      assert.equal(l.date, "2027-03-04");
      assert.equal(blocker(l)?.page, "Roster");
      const d = l.players.p16;
      assert.ok(clubOf(l, l.user).lines.defence.flat().includes(d.id));
      assert.equal(needsWaivers(l, d), false);
      await run(
        `await press(${JSON.stringify(d.name)});await press("Assign to AHL");await until(()=>document.body.innerText.includes("assigned to the AHL"),"AHL assignment");await wait(1200)`,
      );
      await load();
      await run('await press("Continue")');
      const saved = checkLeague(
        await run(
          `return new Promise(ok=>{const q=indexedDB.open("project-chayka",1);q.onsuccess=()=>{const r=q.result.transaction("careers").objectStore("careers").getAll();r.onsuccess=()=>ok(r.result[0])}})`,
        ),
      );
      assert.equal(saved.players.p16.status, "minors");
      assert.deepEqual(saved.players.p16.contract, d.contract);
      assert.deepEqual(saved.waivers, l.waivers);
      assert.ok(repairLines(saved, clubOf(saved, saved.user)).lines);
      assert.equal(blocker(saved), null);
      const { count, space, floorShortfall } = payroll(saved, saved.user);
      assert.equal(count, 23);
      assert.ok(space >= 0 && !floorShortfall);
      console.log("March 4 roster assignment and reload", count, space, floorShortfall);
      app.exit(0);
      return;
    }
    console.log(await run('return inspectFit("list")'));
    console.log(await run(`await press(${JSON.stringify(p.name)});return inspectFit("profile")`));
    console.log(await run('await press("Lines & Systems");return inspectFit("preview")'));
    console.log(
      await run('await press("Trades");await press("Pro scouting");return inspectFit("scout")'),
    );
    console.log(
      await run(
        'await press("Build trade");(await until(()=>document.querySelector("button[id^=trade-fit-]"),"trade player")).click();return inspectFit("trade")',
      ),
    );
    await load();
    win.setContentSize(1440, 900);
    console.log(
      await run('await press("Continue");await press("Roster");return inspectFit("list")'),
    );
    const g = Object.values(l.players).find(
      (q) => q.clubId === l.user && q.status === "club" && q.position === "G",
    );
    assert.ok(g);
    await run(
      `await press("Goalies");await press(${JSON.stringify(g.name)});const k=await until(()=>entry("profile"),"goalie");k.querySelector("summary").click();await until(()=>document.querySelector("[data-skill-report]")?.innerText.includes("Puck-moving goalie"),"goalie role");`,
    );
    console.log("Goalie roles verified");
    await run(`
 await press("Home");
 for(let i=0;i<8&&!document.body.innerText.includes("Watch game");i++){
   const next=await until(()=>[...document.querySelectorAll("button")].find(b=>(b.innerText.startsWith("Advance to ")||b.innerText.includes("Watch game"))&&!b.disabled),"advance");
   if(next.innerText.includes("Watch game"))break;next.click();await wait(600);
   await until(()=>!document.body.innerText.includes("Simulating"),"day");
 }
 await until(()=>document.body.innerText.includes("Watch game"),"watch");
 (await until(()=>[...document.querySelectorAll("button")].find(b=>/^Simulate (today|both games)$/.test(b.innerText)&&!b.disabled),"play")).click();
 `);
    console.log(
      await run(`
 const startDay=(await new Promise(ok=>{const r=indexedDB.open('project-chayka',1);r.onsuccess=()=>{const req=r.result.transaction('careers').objectStore('careers').getAll();req.onsuccess=()=>ok(req.result[0].schedule.filter(g=>[g.home,g.away].includes(req.result[0].user))[0].date)}})); const games=()=>new Promise(ok=>{const r=indexedDB.open('project-chayka',1);r.onsuccess=()=>{const req=r.result.transaction('games').objectStore('games').getAll();req.onsuccess=()=>ok(req.result)}});
 for(let i=0;i<120;i++){const list=await games();if(list.length){
 if(!list.every(g=>g.engine.version.startsWith('0.36.0-lab.')&&g.setup.lab.startsWith('lab-gzip1:'))) throw Error("bad archive");
 const q=indexedDB.open('project-chayka',1);
 const day=await new Promise(ok=>{q.onsuccess=()=>{const r=q.result.transaction("careers").objectStore("careers").getAll();r.onsuccess=()=>ok(r.result[0]?.date)}});
 if(day>startDay)return [day,list.length,list[0].engine.version];
 }await wait(250)}
 throw Error(document.body.innerText.slice(-500));
 `),
    );
    await load();
    console.log(
      await run(
        `await press("Continue");(await until(()=>document.querySelector("button[id^=home-game-] strong[data-outcome]"),"result")).closest("button").click();await press("Watch the game");await until(()=>document.querySelector(".mx-rink"),"rink");return document.body.innerText.slice(0,180)`,
      ),
    );
    console.log("UI complete");
    app.exit(0);
  })
  .catch((e) => {
    console.error(String(e).slice(0, 520));
    app.exit(1);
  });
