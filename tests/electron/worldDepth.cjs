/** node tests/electron/worldDepth.cjs <private package directory>
 * Run the native window, preload and packaged renderer. Only replace the smoke driver in a
 * disposable copy. Never point a test at a user's profile or edit the package under test. */
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
if (require.main === module) {
  const root = path.resolve(process.argv[2]),
    dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "depth271-"));
  assert.equal(require(path.join(root, "resources/app/package.json")).chaykaPrivate, true);
  console.log(dir);
  const copy = path.join(dir, "runtime");
  fs.cpSync(root, copy, { recursive: true });
  const smoke = path.join(copy, "resources/app/src/main/chayka-smoke.cjs");
  fs.appendFileSync(
    smoke,
    "\nmodule.exports.play = require(" + JSON.stringify(__filename) + ");\n",
  );
  const run = require("node:child_process").spawnSync(
    path.join(copy, "Project Chayka.exe"),
    ["--smoke"],
    {
      windowsHide: true,
      stdio: "inherit",
      env: { ...process.env, WORLD_OUTPUT: dir },
      timeout: 300000,
    },
  );
  if (run.error) throw run.error;
  // The temporary package is large. Keep the screenshots and discard only our copy.
  if (path.dirname(fs.realpathSync(copy)) === fs.realpathSync(dir))
    fs.rmSync(copy, { recursive: true, maxRetries: 3 });
  process.exitCode = run.status ?? 1;
} else
  module.exports = async (win) => {
    const { app } = require("electron"),
      wc = win.webContents,
      dir = process.env.WORLD_OUTPUT;
    assert.ok(app.isPackaged);
    const { createLeague, defaultConfig } = require("../../src/renderer/sim/franchise/create.mts");
    const { catalogue, seasonView } = require("../../src/renderer/sim/franchise/hockeyWorld.mts");
    const { directory } = require("../../src/renderer/sim/franchise/rosterDirectory.mts");
    const errors = [];
    wc.on("console-message", (e) => {
      if (e.level === "error") errors.push(e.message);
    });
    const run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
    const shot = async (name) => {
      win.showInactive();
      wc.invalidate();
      await run("await delay(700)");
      fs.writeFileSync(path.join(dir, name + ".png"), (await wc.capturePage()).toPNG());
    };
    const helpers = `
 window.delay=ms=>new Promise(r=>setTimeout(r,ms));
 window.el=s=>document.querySelector(s);
 window.until=async f=>{for(let i=0;i<100;i++){if(f())return;await delay(50)}throw Error(String(f)+" "+document.body.innerText.slice(0,1200))};
 window.hit=async s=>{await until(()=>el(s));el(s).focus();el(s).click();await delay(180)};
 window.tab=async name=>{const b=[...document.querySelectorAll('[data-tabs="World view"] button')].find(b=>b.textContent===name);b.click();await delay(180)};
 await until(()=>document.body.innerText.includes("No careers yet")||document.body.innerText.includes("Continue"))`;
    const url = wc.getURL();
    let reference;
    for (const depth of ["full", "results"]) {
      let l = createLeague({
        ...defaultConfig(),
        clubs: 8,
        games: 28,
        playoffClubs: 4,
        seed: 271,
      });
      l.realCompetitions = true;

      const find = () => directory(catalogue(l), l).find((e) => e.name === "SHL");
      const id = find().id;
      l.database = Object.fromEntries(
        directory(catalogue(l), l)
          .filter((e) => e.field)
          .map((e) => [e.id, e.id === id ? depth : "results"]),
      );
      const { advance } = require("../../src/renderer/sim/franchise/season.mts");
      const { previewEngine } = require("../../src/renderer/sim/engine/preview.mts");
      for (let i = 0; i < 3; i++) l = (await advance(l, previewEngine, "month")).league;
      console.log("season", l.date);
      const e = find(),
        view = seasonView(l, e);
      assert.ok(view.played > 0 && view.played < view.total);
      if (reference) assert.deepEqual(view.fixtures, reference);
      else reference = view.fixtures;
      if (depth === "results") await win.loadURL(url);
      await run(
        helpers +
          `;await new Promise((ok,bad)=>{const r=indexedDB.open("project-chayka",1);r.onsuccess=()=>{const tx=r.result.transaction("careers","readwrite"),s=tx.objectStore("careers");s.clear();s.put(${JSON.stringify(l)});tx.oncomplete=ok;tx.onabort=()=>bad(tx.error)};r.onerror=()=>bad(r.error)})`,
      );
      win.setContentSize(1024, 768);
      await win.loadURL(url);
      await run(
        helpers +
          `;[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Continue").click();
 await hit('nav button[aria-label="Hockey World"]');await until(()=>el(".fx-directory"));
 window.row='[data-league="${id}"] .fx-name';
 window.box=()=>el('.fx-directory [aria-label="Leagues"].fx-panel .fx-panel-body');
 box().scrollTop=64;window.offset=box().scrollTop;
 el(row).focus({preventScroll:true});el(row).click();await until(()=>el(".fx-worldhead"))`,
      );
      const label = depth === "full" ? "Full · simulated" : "Results only";
      assert.ok((await run('return el(".fx-worldhead").innerText')).includes(label));
      await shot(depth + "-overview");
      const rows = await run(
        `return [...document.querySelectorAll('tr[data-row]')].map(r=>[r.dataset.row,...["gp","w","l","otl","pts","gf","ga"].map(k=>Number(r.querySelector('[data-col="'+k+'"]').textContent))])`,
      );
      assert.deepEqual(
        rows,
        view.table.map((r) => [r.id, r.gp, r.w, r.l, r.otl, r.pts, r.gf, r.ga]),
      );

      const name = (id) => e.teams.find((t) => t.id === id).name;
      const scores = await run(
        `return [...document.querySelectorAll('.fx-worldhome .fixture-link b')].map(b=>[b.parentElement.getAttribute('aria-label'),b.textContent.split(" ")[0]])`,
      );
      assert.ok(scores.length);
      for (const [title, score] of scores) {
        const g = view.fixtures.find(
          (g) => title === "Game details: " + name(g.away) + " at " + name(g.home) + ", " + g.date,
        );
        assert.equal(score, g.score[1] + "–" + g.score[0]);
      }
      await run('await hit(".fx-worldhome .fixture-link");await until(()=>el("dialog[open]"))');
      assert.match(await run('return el("dialog[open]").innerText'), /Final/);
      await shot(depth + "-result");
      await run('el("dialog[open]").close();await tab("Leaders")');
      await shot(depth + "-leaders");
      if (depth === "results") {
        assert.match(await run('return el("main").innerText'), /Player statistics are unavailable/);
        await run('await tab("Players")');
        assert.match(await run('return el("main").innerText'), /Results only for this career/);
        assert.equal(await run('return document.querySelectorAll("tr[data-row]").length'), 0);
      } else {
        assert.ok(await run('return !!el(".fx-worldleaders li button")'));
        await run('await tab("Players");await until(()=>el("tr[data-row]"))');
        await shot("full-players");
      }
      console.log(
        depth,
        rows.length,
        "standings rows",
        scores.length,
        "scores",
        view.played,
        "played",
        view.people.length,
        "players",
      );
      await run('await hit(".fx-history");await until(()=>el(".fx-directory"))');
      const pos = await run("return [offset,box().scrollTop,document.activeElement===el(row)]");
      console.log("directory", pos);
      assert.ok(pos[0] > 0 && pos[0] === pos[1] && pos[2]);
      await run(`window.historyKey=async key=>{window.dispatchEvent(new KeyboardEvent('keydown',{key,altKey:true,bubbles:true}));await delay(200)};
 await historyKey('ArrowRight');await until(()=>el('.fx-worldhead'));
 await tab("Standings");
 window.sheet=()=>el('.fx-sheet');
 window.standing=()=>sheet().querySelectorAll('tr[data-row] button')[10];
 sheet().querySelectorAll('th button')[1].click();await delay(120);
 for(let n=0;n<8;n++){
 const target=standing();target.focus();const order=sheet().innerText,top=sheet().scrollTop;
 target.click();await until(()=>el('.fx-worldhead h2') && el('.fx-worldhead h2').textContent!=='SHL');
 await historyKey('ArrowLeft');await until(()=>el('.fx-worldhead h2')?.textContent==='SHL');
 if(document.activeElement!==standing()||sheet().scrollTop!==top||sheet().innerText!==order)throw Error("standings restore "+n)
 }`);
      if (depth === "full") {
        await run(`await tab("Players");await hit("tr[data-row] [data-col=name] button");await until(()=>el("[data-watch]"));
 window.who=el(".fx-card-name h1").textContent;
 await hit("[data-watch]");await until(()=>el("[data-watch]").textContent.includes("Remove"));
 await hit('nav button[aria-label="Scouting & Draft"]');await until(()=>[...document.querySelectorAll("button")].some(b=>b.textContent==="Watchlist"));
 [...document.querySelectorAll("button")].find(b=>b.textContent==="Watchlist").click();
 window.source='[aria-label="Player watchlist"] tbody tr';
 await until(()=>el(source+" td:nth-child(3) button"));`);
        await shot("scouting-links");
        await run(`for(const [selector,heading] of [['td:nth-child(3) button:first-child','.fx-worldhead h2'],['td:nth-child(3) button:last-child','.fx-worldhead h2'],['td:first-child button','.fx-card-name h1']]){
 const link=source+" "+selector,expected=el(link).textContent;
 await hit(link);await until(()=>el(heading)?.textContent===expected);
 await historyKey("ArrowLeft");await until(()=>document.activeElement===el(link))
 }`);
      }
      if (depth === "full") {
        await run(`window.press=async name=>{const b=()=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===name);await until(b);b().click();await delay(220)};
        await hit('nav button[aria-label="Trades"]');await press("Pro scouting");
        await until(()=>el(".pro-summary"));
        const q=el('[aria-label="Find a pro"]');
        const value=el(".pro-summary").innerText.trim().slice(0,2);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(q,value);q.dispatchEvent(new Event("input",{bubbles:true}));
        await delay(200);await until(()=>el(".pro-summary"));
        const target='[aria-label="Pro targets"] tbody [data-col=team] button';
        const report=el(".pro-detail").title;
        await hit(target);await until(()=>!el(".pro-summary"));
        await historyKey("ArrowLeft");await until(()=>el(".pro-detail")?.title===report&&el('[aria-label="Find a pro"]').value===value&&document.activeElement===el(target));
        // Reproduce a late Schedule Back callback after another navigation (#271).
        await hit(".crumb");await until(()=>el('nav button[aria-label="Schedule"][aria-current]'));
        const pending=[],frame=window.requestAnimationFrame;
        try{
         window.requestAnimationFrame=fn=>pending.push(fn);
         el(".fx-history").click();
        }finally{window.requestAnimationFrame=frame}
        if(!pending.length)throw Error("Missing deferred Back callback");
        await hit('nav button[aria-label="League"]');await press("Standings");
        window.group=()=>el("main .fx-pick select");
        await until(group);group().value="League";group().dispatchEvent(new Event("change",{bubbles:true}));await delay(200);
        sheet().querySelectorAll("th button")[1].click();await delay(120);
        for(let i=0;i<8;i++){
         const link=()=>sheet().querySelectorAll("tr[data-row] button.fx-name")[5];
         const order=sheet().innerText;link().focus();const top=sheet().scrollTop;
         link().click();await until(()=>!el(".fx-ranks"));
         await historyKey("ArrowLeft");await until(()=>el(".fx-ranks"));
         if(!i)for(const fn of pending)fn(performance.now());
         if(group().value!=="League"||document.activeElement!==link()||sheet().innerText!==order||sheet().scrollTop!==top)throw Error("career standings restore "+i)
        }`);
        await shot("standings-back");
      }
      console.log("PASS history", depth);
    }
    assert.deepEqual(errors, []);
    console.log("PASS #271 package");
    app.exit(0);
  };
