// After a game build, run with Electron. Uses a disposable generated career and a seeded 32-game review.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-204-"));
app.setPath("userData", dir);
async function test() {
  console.log(dir);
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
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
  const run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
 window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.until=async f=>{for(let i=0;i<200;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(-760))};
 window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
 window.press=async t=>{await until(()=>button(t));button(t).click();await wait(120)};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { savePlan, canPlan } = await import("../../src/renderer/sim/franchise/plans.mts");
  const { setLineLock, setLines } = await import("../../src/renderer/sim/franchise/lines.mts");
  const { roster } = await import("../../src/renderer/sim/franchise/core.mts");
  const original = createLeague({
    ...defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    seed: 5,
    games: 56,
  });
  const p = roster(original, original.user).find(
    (p) => p.position === "LW" && canPlan(original, p),
  );
  delete p.alternate;
  let l = setLineLock(
    setLines(
      savePlan(original, p.id, { where: "club", target: 18 }, undefined, { learning: "C" }),
      null,
    ),
    { unit: "forwards", row: 0, slot: 1 },
    p.id,
  );
  // Exercise load and presentation independently from the match-count test.
  l.players[p.id].plan.learning.games = 32;
  const target = process.argv.includes("--target");
  if (target) delete l.players[p.id].plan;
  const drag = process.argv.includes("--drag");
  if (drag) l = setLineLock(l, { unit: "forwards", row: 0, slot: 1 }, null);
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  if (drag) {
    const show = async () => {
      await load();
      await run(
        'await press("Continue");await press("Lines & Systems");await until(()=>document.querySelector(".lineup-card"));await wait(400)',
      );
      await run(`window.cards=()=>[...document.querySelectorAll(".lineup-card")];
      window.player=()=>cards().find(e=>e.title.includes(${JSON.stringify(p.name)}));
      window.swap=async (a,b)=>{const dataTransfer=new DataTransfer();for(const [el,t] of [[a,"dragstart"],[b,"dragover"],[b,"drop"],[a,"dragend"]])el.dispatchEvent(new DragEvent(t,{dataTransfer,bubbles:true,cancelable:true}));await wait(350)};
      await until(player)`);
    };
    await show();
    const natural = await run("return player().title");
    assert.doesNotMatch(natural, /Out of position/);
    await run('await swap(player(),cards().find(e=>e.title.startsWith("Line 1, centre")))');
    const before = await run("return player().title");
    assert.match(before, /0\.7%.*faceoffs/);
    await run(
      'document.querySelector(".fx-save").click();await until(()=>document.body.innerText.includes("Career saved."))',
    );
    await show();
    assert.equal(await run("return player().title"), before);
    await run('await swap(player(),cards().find(e=>e.title.startsWith("Line 1, left wing")))');
    assert.equal(await run("return player().title"), natural);
    console.log(before, natural, "restored after save and reload");
    return;
  }
  const open = async (progress = "32/40") => {
    await load();
    await run(
      `await press("Continue");await press("Lines & Systems");await until(()=>document.querySelector(".fx-spot"));await document.fonts.ready;await wait(600)`,
    );
    const card = await run(
      `const line=[...document.querySelectorAll('button.lineup-hit')].find(b=>b.getAttribute("aria-label")?.includes(${JSON.stringify(p.name)}));if(!line)throw Error("No pinned skater");line.focus();await wait(200);return document.querySelector('.fx-spot-hero').innerText`,
    );
    assert.ok(
      card.includes(p.name) && (progress ? card.includes(progress) : !card.includes("/40")),
      card,
    );
  };
  const snap = async (width) => {
    const pic = await wc.capturePage({ stayHidden: true });
    fs.writeFileSync(path.join(dir, width + ".png"), pic.toPNG());
    fs.writeFileSync(path.join(dir, width + "-check.png"), pic.resize({ width: 780 }).toPNG());
  };
  if (target) {
    win.setContentSize(1024, 768);
    const edit = async (expected, next, submit) => {
      await run(
        'await press("Position training");await until(()=>document.querySelector("dialog[open] form"));await wait(150)',
      );
      const a = await run(
        `const d=document.querySelector("dialog[open]"),sel=[...d.querySelectorAll("label")].find(x=>x.textContent.includes("Second position")).querySelector("select"); const old=sel.value;sel.value=${JSON.stringify(next)};sel.dispatchEvent(new Event("change",{bubbles:true}));await wait(150);return [old,Array.from(sel.options,x=>x.value),d.scrollWidth-d.clientWidth,d.innerText]`,
      );
      assert.deepEqual(a.slice(0, 3), [expected, ["", "C", "RW"], 0]);
      assert.match(a[3], /half the game/);
      if (next) assert.ok(a[3].includes(next + " OVR "));
      await snap("training-" + next + "-" + submit);
      await run(
        `const d=document.querySelector("dialog[open]");[...d.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(submit)}).click();await until(()=>!document.querySelector("dialog[open]"));await wait(900)`,
      );
    };
    await open("");
    await edit("", "C", "Save plan");
    await open("C unfamiliar");
    await edit("C", "RW", "Cancel");
    await open("C unfamiliar");
    await edit("C", "RW", "Save plan");
    await open("RW unfamiliar");
    await edit("RW", "", "Save plan");
    await open("");
    assert.deepEqual(errors, []);
    await run(
      'await press("Roster");await press("Development");await press("Position training & plans");await until(()=>document.querySelector("[aria-label=\\"Development plans\\"]"))',
    );
    console.log("Position training selected, cancelled, changed and cleared after reload");

    return;
  }
  await open();
  await run(`const hero=document.querySelector(".fx-spot-hero");
 if(hero.querySelector("canvas.fx-face")) await until(()=>hero.querySelector("canvas[data-drawn]")||!hero.querySelector("canvas.fx-face"));
 await wait(450)`);
  await snap("lines-1440");
  await run('await press("Full profile");await until(()=>button("Change plan"))');
  await run(
    `if(document.querySelector(".fx-card-art canvas.fx-face"))await until(()=>document.querySelector(".fx-card-art canvas[data-drawn]")||!document.querySelector(".fx-card-art canvas.fx-face"));await wait(150)`,
  );
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [2560, 1080],
    [5120, 1440],
  ]) {
    win.setContentSize(width, height);
    const overflow = await run(`
 await until(()=>innerWidth===${width}&&innerHeight===${height});await wait(250);
 return [document.scrollingElement,document.querySelector("main"),...document.querySelectorAll("main .fx-actions,main .fx-top,main .fx-fill,main .fx-grid")].filter(e=>e.scrollWidth>e.clientWidth+2||(e.scrollHeight>e.clientHeight+2 && !(e.matches("main.fx-playerpage") && /auto|scroll/.test(getComputedStyle(e).overflowY) && (e.scrollTop=e.scrollHeight,e.scrollTop+e.clientHeight>=e.scrollHeight-2)))).map(e=>[e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])`);
    console.log(width, JSON.stringify(overflow));
    const facts = await run(
      `const plan=document.querySelector('.fx-ownplan');plan.scrollIntoView({block:'nearest'}); await wait(130);return [plan.innerText,document.querySelector('main').innerText]`,
    );
    assert.match(facts[0], /C practised.*32\/40 games/);
    assert.match(facts[0], /C lineup grade .* now .* when qualified/);
    assert.match(facts[1], /LW natural/);
    if (width === 1440 || width === 1024) await snap(width);
    assert.deepEqual(overflow, []);
  }
  win.setContentSize(1024, 768);
  await run(`await press("Change plan");await until(()=>button("Save plan"));await wait(350)`);
  assert.ok(
    await run(
      `return document.querySelector(".fx-planform")?.innerText.includes("half the game") ?? document.body.innerText.includes("half the game")`,
    ),
  );
  await run(
    `const second=[...document.querySelectorAll('label')].find(b=>b.textContent.includes("Second position"));second.scrollIntoView({block:"center"});await wait(180)`,
  );
  await snap("plan-1024");
  await run(`await press("Save plan");await wait(800)`);
  await open();
  assert.deepEqual(errors, []);
  console.log("Familiarity visible after plan save and reopen");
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
