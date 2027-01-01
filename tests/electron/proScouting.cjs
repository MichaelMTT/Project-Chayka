// After a game build, run with Electron. Optional --art= points to an authorized folder. Both fixtures use simulated usage.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-149-"));
app.setPath("userData", dir);
const folder = process.argv.find((v) => v.startsWith("--art="))?.slice(6);
if (folder) fs.writeFileSync(path.join(dir, "art.json"), JSON.stringify({ folder }));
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
 window.printFace=()=>{
 const f=document.querySelector(".pro-detail .pro-face"),pic=f?.querySelector("img.fx-face");
 if(pic?.naturalWidth)return pic.src.split("?")[0];
 const c=f?.querySelector("canvas[data-drawn]");if(!c)return null;
 // Average small regions. GPU readback can differ by a rounding step on resize.
 const pixels=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
 const bins=Array(8*8*4).fill(0);
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
 const at=4*(8*Math.floor(y*8/c.height)+Math.floor(x*8/c.width));
 for(let k=0;k<4;k++)bins[at+k]+=pixels[4*(y*c.width+x)+k]*64/(c.width*c.height);
 }
 return bins;
 };
 window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
 window.press=async t=>{await until(()=>button(t));button(t).click();await wait(120)};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { blank } = await import("../../src/renderer/sim/franchise/records.mts");
  const { proTargets, reviewPro, proReport } =
    await import("../../src/renderer/sim/franchise/proScouting.mts");
  const { artFrom, localTeams, looksFor, faceOf } =
    await import("../../src/renderer/sim/franchise/art.mts");
  const source =
    folder &&
    artFrom(
      Object.fromEntries(
        ["clubs", "players", "ratings", "coaches"].map((k) => [
          k,
          fs.readFileSync(path.join(folder, "data", k + ".csv"), "utf8"),
        ]),
      ),
    );
  let l = createLeague(
    { ...defaultConfig(), seed: 149, ...(folder ? {} : { clubs: 8, playoffClubs: 4, games: 28 }) },
    undefined,
    source ? localTeams(source, looksFor(source, 32)) : undefined,
  );
  if (folder) assert.ok(source && l.source.kind === "import");
  l.date = l.season + "-12-09";
  for (const s of l.staff) if (s.role === "Scout" && s.clubId === l.user) s.rating = 88;
  for (const [i, r] of proTargets(l).entries()) {
    l.stats[r.id] = {
      ...blank(l.season, false, r.teamId),
      gp: 20,
      toi: 20 * (780 + (i % 12) * 40),
      pkToi: 20 * (i % 4 === 0 ? 0 : 65 + (i % 90)),
    };
  }
  const matches = proTargets(l, { role: "PK", shot: "R", maxHit: 4e6 });
  assert.ok(matches.length >= 5);
  // Seed adjacent dated reports. Request the first report through the real UI.
  // Represent an unverified identity without changing any supplied roster.
  if (!folder) l.players[matches[2].id].real = true;
  // The fourth player had no games at review. Current stats cannot rewrite that opinion.
  const historic = reviewPro({ ...l, date: l.season + "-10-20", stats: {} }, matches[3].id);
  l = { ...l, scouting: historic.scouting };
  for (const p of matches.slice(1, 5)) if (p.id !== matches[3].id) l = reviewPro(l, p.id);
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  async function open() {
    await load();
    await run(
      'await press("Continue");await press("Trades");await press("Pro scouting");await until(()=>button("Request report")||button("Review again"));await document.fonts.ready',
    );
  }
  await open();
  console.log("Trades opened");
  const applyFilters = () =>
    run(`
 const filters=[...document.querySelectorAll("main .fx-actions select")];
 for(const [index,value] of [[0,"PK"],[1,"R"],[2,"4"]]){filters[index].value=value;filters[index].dispatchEvent(new Event("change",{bubbles:true}));await wait(90)}
 return document.querySelectorAll('[aria-label="Pro targets"] tbody tr').length`);
  const count = await applyFilters();
  assert.equal(count, Math.min(12, matches.length));
  console.log("PK filter", count);
  assert.ok(
    await run(
      'const request=button("Request report"); request.focus(); return document.activeElement===request',
    ),
  );
  wc.sendInputEvent({ type: "keyDown", keyCode: "Enter" });
  wc.sendInputEvent({ type: "char", keyCode: "\r" });
  wc.sendInputEvent({ type: "keyUp", keyCode: "Enter" });

  await run('await until(()=>button("Review again")?.disabled);await wait(300)');
  const result = await run(`
 window.rowFaces=()=>[...document.querySelectorAll('.pro-summary .pro-face')];
 window.pictures=()=>rowFaces().filter(f=>f.querySelector("canvas[data-drawn]")||[...f.querySelectorAll("img.fx-face")].some(i=>i.complete&&i.naturalWidth));
 for(let i=0;i<240&&pictures().length<5;i++)await wait(100);
 return {visible:pictures().length,rendered:document.querySelectorAll(".pro-summary").length,avatars:document.querySelectorAll(".pro-summary canvas[data-drawn]").length,photos:document.querySelectorAll(".pro-summary img.fx-face").length,rows:[...document.querySelectorAll(".pro-results tr[data-row]")].map(tr=>[tr.dataset.row,tr.querySelector("img.fx-face")?.src])}
 `);
  console.log("Portraits", result.visible, result.avatars, result.photos, errors.slice(0, 2));
  assert.equal(result.rendered, count);
  const expected = proReport(reviewPro(l, matches[0].id), matches[0].id);
  const reviewed = await run('return document.querySelector(".pro-summary .pro-bio").innerText');
  const { proKnowledge } = await import("../../src/renderer/sim/franchise/proKnowledge.mts");
  const visible = proKnowledge(reviewPro(l, matches[0].id), l.players[matches[0].id]);
  assert.ok(
    reviewed.includes("Est. OVR " + visible.label + " / Peak " + expected.range.join("-")),
    reviewed,
  );
  if (!folder)
    assert.ok(
      await run(
        'const f=rowFaces()[2];return !f.querySelector("canvas") && !!f.querySelector(".fx-badge")',
      ),
    );
  for (const [id, src] of result.rows)
    if (src) {
      assert.ok(source);
      assert.equal(
        decodeURIComponent(new URL(src).pathname.slice(1)),
        faceOf(source, l.players[id]),
      );
    }
  const before = await run("await until(printFace);return printFace()");
  assert.ok(before);
  const sameFace = (actual) => {
    if (typeof before === "string") return assert.equal(actual, before);
    assert.equal(actual.length, before.length);
    const error = actual.reduce((n, v, i) => n + Math.abs(v - before[i]), 0) / actual.length;
    assert.ok(error < 2, "Portrait pixel drift " + error);
  };
  await run(`
 const rows=()=>[...document.querySelectorAll("button.pro-summary")];
 rows()[1].click();await until(()=>rows()[1].getAttribute("aria-pressed")==="true"&&printFace());
 rows()[0].click();await until(()=>rows()[0].getAttribute("aria-pressed")==="true"&&printFace());
 const sort=document.querySelector(".pro-results button.sort");sort.click();
 await until(()=>sort.closest("th").getAttribute("aria-sort"));const first=sort.closest("th").getAttribute("aria-sort");sort.click();
 await until(()=>sort.closest("th").getAttribute("aria-sort")!==first);
 `);
  sameFace(await run("return printFace()"));
  // Reapply the initial order via the page's normal navigation.
  await run(
    'await press("Build trade");await press("Pro scouting");await until(()=>document.querySelector(".pro-results button.sort"))',
  );
  await applyFilters();
  await run("await until(printFace);await wait(350)");
  sameFace(await run("return printFace()"));
  const snap = async (width) => {
    const boxes = await run(
      `return [...document.querySelectorAll(".pro-summary .pro-face")].slice(0,4).map(e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.left+b.width*.25),y:Math.round(b.top+b.height*.2),width:Math.round(b.width*.5),height:Math.round(b.height*.5)}})`,
    );
    const pic = await wc.capturePage({ stayHidden: true });
    for (const box of boxes) {
      const pixels = pic.crop(box).toBitmap(),
        colors = new Set();
      for (let i = 0; i < pixels.length; i += 4) colors.add(pixels.readUInt32LE(i));
      assert.ok(colors.size > 30, "Blank face at " + width + "px");
    }
    fs.writeFileSync(path.join(dir, width + ".png"), pic.toPNG());
    fs.writeFileSync(path.join(dir, width + "-check.png"), pic.resize({ width: 780 }).toPNG());
  };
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
 await until(()=>innerWidth===${width}&&innerHeight===${height});await wait(700);
 const sheet=document.querySelector(".pro-results .fx-sheet");if(sheet.scrollWidth>sheet.clientWidth+2)return [["table",sheet.scrollWidth-sheet.clientWidth]];
 return [document.scrollingElement,document.querySelector("main"),...document.querySelectorAll("main .fx-actions,main .fx-top,main .fx-fill,main .fx-grid")].filter(e=>e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2).map(e=>[e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])`);
    console.log(width, JSON.stringify(overflow));
    if (width === 1440 || width === 1024) {
      await snap(width);
      const unknown = await run(`
       const buttons=document.querySelectorAll("button.pro-summary");
       buttons[3].click();
       await until(()=>buttons[3].getAttribute("aria-pressed")==="true"&&printFace());
       await wait(200);
       return [buttons[3].innerText,...Array.from(document.querySelectorAll('[aria-label="Pro report"] dd'),e=>e.innerText)];
      `);
      assert.match(unknown[0], /Peak unknown/);
      assert.deepEqual(unknown.slice(2), ["50 days", "0", "Low", "Unknown", "Too uncertain"]);
      await snap("insufficient-" + width);
      await run(
        'const first=document.querySelector("button.pro-summary");first.click();await until(()=>first.getAttribute("aria-pressed")==="true"&&printFace())',
      );
    }
    assert.deepEqual(overflow, []);
    sameFace(await run("return printFace()"));
  }
  win.setContentSize(1440, 900);
  wc.setZoomFactor(1.25);
  assert.ok(
    await run(
      'await wait(700);return innerWidth<1440&&document.scrollingElement.scrollWidth<=innerWidth+2&&document.querySelector("main").scrollWidth<=document.querySelector("main").clientWidth+2',
    ),
  );
  wc.setZoomFactor(1);
  assert.ok(folder ? result.photos >= 2 : result.avatars >= 2);
  // The old request predates any games. Only the new review has evidence.
  const refreshed = await run(`
    document.querySelectorAll("button.pro-summary")[3].click();
    await until(()=>button("Review again") && !button("Review again").disabled);
    await press("Review again");
    await until(()=>button("Review again")?.disabled);
    const fields=Array.from(document.querySelectorAll('[aria-label="Pro report"] dd'),e=>e.innerText);
    document.querySelector("button.pro-summary").click();
    await until(()=>document.querySelector("button.pro-summary").getAttribute("aria-pressed")==="true");
    return fields;`);
  assert.match(refreshed[0], /\b1 look$/);
  assert.equal(refreshed[2], "20");
  console.log("reopening");
  await open();
  const reloaded = await run(
    `const saved=document.querySelector('main .fx-actions input[type="checkbox"]');saved.click();await until(()=>button("Review again")?.disabled);return document.querySelector('[aria-label="Pro report"]').innerText`,
  );
  assert.ok(reloaded.includes(matches[0].name));
  sameFace(await run("await until(printFace);return printFace()"));

  const show = async (page, selector, n = 1) => {
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
    ]) {
      win.setContentSize(width, height);
      const result =
        await run(`await until(()=>innerWidth===${width} && document.querySelectorAll("${selector}").length>=${n});await wait(1500);
    return [document.querySelector('main')?.scrollWidth,document.querySelector('main')?.clientWidth,document.querySelectorAll("${selector}").length]`);
      console.log(page, width, result);
      assert.ok(result[0] <= result[1] + 2);
      const pic = await wc.capturePage({ stayHidden: true });
      if (page === "player") {
        const face = await run(
          `const b=document.querySelector("${selector}").getBoundingClientRect();return {x:Math.round(b.left+b.width*.45),y:Math.round(b.top+b.height*.28),width:Math.round(b.width*.1),height:Math.round(b.height*.26)}`,
        );
        const pixels = pic.crop(face).toBitmap(),
          colors = new Set();
        for (let i = 0; i < pixels.length; i += 4) colors.add(pixels.readUInt32LE(i));
        assert.ok(colors.size > 100, "Blank player profile at " + width);
      }
      fs.writeFileSync(path.join(dir, page + width + ".png"), pic.toPNG());
      fs.writeFileSync(
        path.join(dir, page + width + "-check.png"),
        pic.resize({ width: 740 }).toPNG(),
      );
    }
    win.setContentSize(1440, 900);
    await run("await wait(250)");
  };
  await run(
    'await press("Add to trade");await until(()=>!button("Request report")&&!button("Review again"))',
  );
  assert.ok(
    await run(
      `return document.querySelector("main").innerText.includes(${JSON.stringify(matches[0].name)})`,
    ),
  );
  await run(
    'await press("Pro scouting");await until(()=>document.querySelector(".pro-detail"));const saved=document.querySelector(\'main .fx-actions input[type="checkbox"]\');if(!saved.checked)saved.click();await until(()=>button("Review again")?.disabled);document.querySelector(".pro-detail").click()',
  );
  await show("player", folder ? ".fx-card-art img.fx-face" : ".fx-card-art canvas[data-drawn]");
  if (!folder) {
    await run(
      'await press("Staff & Ownership"); await press("Staff");await until(()=>document.querySelector(".fx-staff"));if(button("Create your coach"))throw Error("Unexpected coach creator")',
    );
    await show("staff", ".fx-staff canvas[data-drawn]", 2);
    await load();
    await run('await press("Create GM")');
    await show("gm", ".ce-head canvas[data-drawn]");
  }
  assert.deepEqual(errors, []);
  console.log("Profiles verified");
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
