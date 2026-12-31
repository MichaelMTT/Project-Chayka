// Hockey World in the built game, with a local roster folder and optionally a directory pack.
// electron tests/electron/worldScout.cjs ASSETS [PACK_FOLDER|-] [SCREENSHOT_FOLDER] [navigation|layout|prospects|database|recruit|young|college] [D1-listed.json]
// Without the last one it runs every part. They do not depend on each other.
// Screenshots can show third-party artwork. Keep them out of the repository.
const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const art = require("../../src/main/chayka-art.cjs");
const folder = path.resolve(process.argv[2]);
const pack = process.argv[3] && process.argv[3] !== "-" ? path.resolve(process.argv[3]) : null;
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-hockey-world-"));
const out = path.resolve(process.argv[4] ?? path.join(dir, "screenshots"));
fs.mkdirSync(out, { recursive: true });
app.disableHardwareAcceleration();
app.setPath("userData", dir);
fs.writeFileSync(path.join(dir, "art.json"), JSON.stringify({ folder }));

const helpers = `
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async(f,what=String(f))=>{for(let i=0;i<400;i++){const v=f();if(v)return v;await wait(40)}throw Error("Timed out: "+what+" / "+document.querySelector("main")?.innerText.slice(0,300))};
window.button=(t,at=document)=>[...at.querySelectorAll("button")].find(b=>b.offsetParent&&!b.disabled&&b.textContent.trim()===t);
window.press=async(t,at)=>{(await until(()=>button(t,at),"button "+t)).click();await wait(120)};
window.crumbs=()=>[...document.querySelectorAll(".fx-crumbs li")].map(x=>x.innerText.trim()).join(" / ");
window.fill=async(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,v);el.dispatchEvent(new Event("input",{bubbles:true}));await wait(150)};
window.root=async()=>{await press("League");const t=[...document.querySelectorAll('.fx-top [role=tab]')].find(b=>b.textContent==="Hockey World");t.click();await wait(100);if(!document.querySelector(".fx-directory")){t.click();await wait(150)}await until(()=>document.querySelector(".fx-directory"),"directory")};
window.league=async(name)=>{await root();const row=[...document.querySelectorAll(".fx-leagues tr[data-league]")].find(r=>r.querySelector("button").textContent.trim().endsWith(name));if(!row)throw Error("No league "+name);row.querySelector("button").click();await until(()=>crumbs().endsWith(name)||!document.querySelector(".fx-directory"),"open "+name);await wait(120)};
window.loose=()=>[document.scrollingElement,document.querySelector("main"),...document.querySelectorAll("main .fx-top,main .fx-fill,main .fx-grid,main .fx-worldhead,main .fx-card,main .fx-sheet,main .fx-panel-body")].filter(e=>e.scrollWidth>e.clientWidth+2||(!e.matches(".fx-sheet,.fx-panel-body")&&e.scrollHeight>e.clientHeight+2)).map(e=>[e.className||e.tagName,e.getAttribute("aria-label")??"",e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]);`;

async function main() {
  const win = new BrowserWindow({
    show: false,
    width: 1920,
    height: 1080,
    useContentSize: true,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      preload: path.resolve(__dirname, "../../src/main/chayka-preload.cjs"),
    },
  });
  const errors = [];
  win.webContents.on("console-message", (e) => e.level === "error" && errors.push(e.message));
  const sports =
    pack && (app.chaykaSports = require("../../scripts/hockey-preview.cjs").loadSports(pack));
  art.start(win);
  ipcMain.handle("beta:action", () => null);
  const run = (code) => win.webContents.executeJavaScript("(async()=>{" + code + "})()");
  const snap = async (name) => {
    await run(
      // Pictures below the edge of a box load late on purpose, so there is a limit to the wait.
      "await document.fonts.ready;for(let i=0;i<12&&[...document.images].some(p=>!p.complete);i++)await wait(80);await wait(250)",
    );
    const picture = await win.webContents.capturePage({ stayHidden: true });
    fs.writeFileSync(path.join(out, name + ".png"), picture.toPNG());
  };
  await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
  await run(helpers);
  const part = process.argv[5];
  if (part === "prospects") return prospects();
  if (part === "database") return database();
  await run(
    `await press("New career");await until(()=>document.querySelector(".fx-pickclub"));if(${part === "college"})[...document.querySelectorAll(".fx-pickclub button")].find(b=>b.innerText.includes("Sharks")).click();await press("Next");
     const opt=document.querySelector("[data-unofficial]");if(opt)opt.click();
     if(${!!sports}){(await until(()=>document.querySelector("[data-sports]"))).click()}
     await press("Start career");await until(()=>button("League"));await wait(1200)`,
  );
  if (part === "college") {
    await run(
      'await press("Free Agents & Waivers");await until(()=>document.querySelector(".fx-frenzy-board")?.innerText.includes("210 imported"));await press("Opening pool (293)");await until(()=>document.querySelector("dialog[open]")?.innerText.includes("5 verified free agents and 205"));document.querySelector("dialog[open]").close();await league("NCAA");await press("D1 rosters")',
    );
    const dev = win.webContents.debugger;
    dev.attach();
    const { root } = await dev.sendCommand("DOM.getDocument");
    const { nodeId } = await dev.sendCommand("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: 'input[aria-label="Open D1 listing"]',
    });
    await dev.sendCommand("DOM.setFileInputFiles", {
      nodeId,
      files: [path.resolve(process.argv[6])],
    });
    dev.detach();
    const details =
      await run(`await until(()=>document.querySelector("main").innerText.includes("1716 players"));const report=()=>document.querySelector("[data-college]").innerText;
    const input=document.querySelector('[aria-label="Find college players"]');

    await until(()=>document.querySelector("[data-college] .fx-noface svg")?.getBoundingClientRect().width>0);
    await fill(input,"Malhotra");await until(()=>report().includes("Boston University")&&report().includes("Only the Vancouver Canucks"));if(button("Negotiate entry contract"))throw Error("wrong club");await fill(input,"Carson Carels");await until(()=>report().includes("Only the Calgary Flames"));if(button("Negotiate entry contract"))throw Error("wrong club");
    await fill(input,"Cullen Potter");await until(()=>report().includes("Contact unavailable"));if(button("Negotiate entry contract"))throw Error("unverified contract");
    await fill(input,"Verhoeff");await until(()=>report().includes("2008-06-19"));await until(()=>document.querySelector("[data-college] img.fx-face")?.naturalWidth>0);const before=report();
    await press("Add to shortlist");await fill(input,"");await press("Shortlist (1)");await until(()=>report()===before.replace("Add to shortlist","Remove from shortlist"));
    return [document.querySelector('[aria-label="College scouting"]').innerText.slice(0,330),before]`);
    assert.match(details[0], /62 schools.*1716 players.*15 dated NHL links.*4 confirmed birthdays/);
    assert.match(details[1], /SJS/);
    assert.match(details[1], /League OVR [0-9]+/);
    assert.doesNotMatch(details[1], /Projected NHL OVR/);
    assert.match(details[1], /Negotiate entry contract/);
    assert.match(details[1], /Skill chart unavailable/);
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
    ]) {
      win.setContentSize(width, height);
      const overflow = await run(
        'await wait(300);const e=document.querySelector("[data-college]").closest("section");return e.scrollWidth-e.clientWidth',
      );
      assert.ok(overflow <= 2, "D1 panel overflow " + overflow);
    }
    if (process.argv[7]) {
      dev.attach();
      const { root } = await dev.sendCommand("DOM.getDocument");
      const { nodeId } = await dev.sendCommand("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: 'input[aria-label="Open local birth dates"]',
      });
      await dev.sendCommand("DOM.setFileInputFiles", {
        nodeId,
        files: [path.resolve(process.argv[7])],
      });
      dev.detach();
      await run(
        'await until(()=>document.querySelector("[data-college]").closest("section").innerText.includes("1606 confirmed birthdays"))',
      );
    }
    await run(
      `await press("Assign scout");await until(()=>button("Cancel review"));await press("Negotiate entry contract");await press("Keep in college");await press("Negotiate entry contract");await press("Offer entry contract");await until(()=>document.querySelector("[data-origin]"));await wait(500)`,
    );
    assert.match(
      await run('return document.querySelector("main").innerText'),
      /San Jose Barracuda[\s\S]*Keaton Verhoeff[\s\S]*NCAA/,
    );
    await run(
      'await press("Add to watchlist");await until(()=>button("Remove from watchlist"));await wait(700)',
    );
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(helpers);
    await run(
      'await press("Continue");await press("Scouting & Draft");await press("Watchlist");(await until(()=>document.querySelector(' +
        JSON.stringify('[aria-label="Player watchlist"] button.fx-name') +
        '))).click();await until(()=>document.querySelector("[data-origin]"))',
    );
    assert.match(
      await run('return document.querySelector("main").innerText'),
      /San Jose Barracuda[\s\S]*Keaton Verhoeff[\s\S]*NCAA/,
    );
    await run('await league("NCAA");await press("D1 rosters")');
    {
      dev.attach();
      const { root } = await dev.sendCommand("DOM.getDocument");
      const { nodeId } = await dev.sendCommand("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: 'input[aria-label="Open D1 listing"]',
      });
      await dev.sendCommand("DOM.setFileInputFiles", {
        nodeId,
        files: [path.resolve(process.argv[6])],
      });
      dev.detach();
    }
    await run(
      'await until(()=>document.querySelector("[data-college]"));await fill(document.querySelector(' +
        JSON.stringify('[aria-label="Find college players"]') +
        '),"Verhoeff");await until(()=>!document.querySelector("[data-college]"))',
    );

    console.log("College and opening market passed");
    return;
  }
  if (part === "recruit" || part === "young") {
    for (const name of ["OHL", "SHL"]) {
      const result =
        await run(`await league("${name}");await press("Players");await until(()=>document.querySelector("tr[data-row] button.fx-name"));
      const rows=[...document.querySelectorAll("tr[data-row]")], row=rows.find(r=>"${name}"==="OHL"||(${part === "young" ? "r.cells[0].innerText.includes('Jimi Suomi')" : "+r.cells[2].innerText>=28&&+r.cells[2].innerText<36"}));
      if(!row)throw Error(rows[0].innerText);
      row.querySelector("button.fx-name").click();await wait(400);
      const grade=document.querySelector("[data-league-grade]")?.innerText;if(!grade?.includes("League OVR")||grade.includes("Projected NHL OVR"))throw Error("Bad pre-scout disclosure: "+grade);
return [row.innerText,document.querySelector("[data-recruit]")?.innerText,!!document.querySelector("[data-negotiate]")]`);
      console.log(result);
      assert.equal(result[2], name === "SHL");
    }
    const signed =
      await run(`await press("Add to watchlist");document.querySelector("[data-negotiate]").click();await until(()=>document.querySelector("[data-origin]"));
     const select=[...document.querySelectorAll("select")].find(s=>[...s.options].some(o=>o.value==="Two-way"));
     if(select){select.value="Two-way";select.dispatchEvent(new Event("change",{bubbles:true}));await wait(300)}
     if(!button("Send offer"))throw Error(document.querySelector("main").innerText.slice(-1000));
     await press("Send offer");await wait(1200);const counter=[...document.querySelectorAll('button')].find(b=>b.innerText.startsWith("Use $"));if(counter){counter.click();await wait(300);await press("Send offer");await wait(1400)}return document.querySelector("main").innerText.slice(0,480)`);
    console.log(signed);
    assert.match(signed, /Cap hit/);
    if (part === "young") {
      assert.match(signed, /2 years/);
      console.log(
        "After simulation",
        await run(`const select=document.querySelector('[aria-label="Advance the calendar"]'),today=()=>document.querySelector("time").dateTime,was=today();
      select.value="week";select.dispatchEvent(new Event("change",{bubbles:true}));await until(()=>today()!==was&&button("Settings")&&!button("Stop"));await wait(800);return today()`),
      );
    }
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(helpers);
    const restored = await run(
      `await press("Continue");await press("Scouting & Draft");await press("Watchlist");(await until(()=>document.querySelector('[aria-label="Player watchlist"] button.fx-name'))).click();await until(()=>document.querySelector("[data-origin]"));return document.querySelector("main").innerText.slice(0,550)`,
    );
    assert.match(restored, /Cap hit/);
    assert.match(restored, /SHL/);
    if (part === "young") {
      assert.match(restored, /Jimi Suomi/);
      assert.match(restored, /Providence Bruins/);
      assert.match(restored, /2 years/);
    } else assert.equal(restored.slice(0, 480), signed);
    assert.deepEqual(errors, []);
    return;
  }
  const week = `const s=document.querySelector('[aria-label="Advance the calendar"]'),today=()=>document.querySelector("time").dateTime,was=today();s.value="week";s.dispatchEvent(new Event("change",{bubbles:true}));await until(()=>today()!==was&&button("Settings")&&!button("Stop"));await wait(500);return today()`;
  console.log("Date", await run(week), await run(week));

  const shot = async (name) => {
    win.webContents.invalidate();
    await run("await wait(650)");
    await snap(name);
  };
  for (const name of ["NCAA", "USHL", "Mestis"]) {
    const copy = await run(
      "await league(" +
        JSON.stringify(name) +
        ');await press("Players");return document.querySelector(".fx-world").innerText',
    );
    console.log(name, copy.slice(-130));
    assert.match(copy, /no named players|no roster/i);
    if (name === "NCAA") await shot("college-coverage");
  }
  for (const name of ["WHL", "QMJHL", "Liiga", "SHL", "OHL"]) {
    const read = await run(
      "await league(" +
        JSON.stringify(name) +
        ');await press("Players");(await until(()=>document.querySelector("tr[data-row] button.fx-name"))).click();await until(()=>document.querySelector("[data-world-scout]"));return document.querySelector(".fx-card h1").innerText',
    );
    await run(
      'await until(()=>[...document.querySelectorAll(".fx-card-art img.fx-face, .fx-card-art .fx-noface svg")].some(e=>e.getBoundingClientRect().width>0 && (e.tagName!=="IMG" || e.naturalWidth>0)))',
    );
    console.log("profile", name);
    await run('await press("Add to watchlist");await until(()=>button("Remove from watchlist"))');
    if (name === "SHL") await shot("sweden-follow");
    if (name === "OHL") {
      await run('await press("Assign scout");await until(()=>button("Cancel review"))');
      await shot("junior-assigned");
    }
  }
  console.log("advanced", await run(week));
  const viewWatch =
    'await press("Scouting & Draft");await press("Watchlist");await until(()=>document.querySelector("[data-reviewed]"));await wait(350)';
  await run(viewWatch);
  await shot("watchlist");
  const check =
    'const b=document.querySelector("[data-reviewed]").closest("tr").querySelector("button.fx-name");b.click();await until(()=>document.querySelector("[data-world-report]"));return document.querySelector("[data-world-report]").innerText+" "+document.querySelector("[data-league-grade]").innerText';
  const first = await run(check);
  assert.match(first, /Projected NHL OVR [0-9]+–[0-9]+/);
  console.log("completed", first);
  await shot("junior-reviewed");
  await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
  await run(helpers);
  await run('await press("Continue");await until(()=>button("League"));' + viewWatch);
  assert.equal(await run(check), first);
  await shot("report-reload");
  await run(
    'await league("AHL");await until(()=>document.querySelector(".fx-ranks tbody .fx-club"));await press("Roster");await until(()=>document.querySelector("tbody button.fx-name"));document.querySelector("tbody button.fx-name").click();await until(()=>document.querySelector(".fx-playerpage"));await wait(400)',
  );
  console.log(
    "Affiliate",
    await run(
      'return [...document.querySelectorAll(".fx-playerpage button")].slice(0,10).map(b=>b.innerText)',
    ),
  );
  await run('await press("Add to watchlist");await until(()=>button("Remove from watchlist"))');
  await shot("affiliate-profile");
  await run(
    'await press("Scouting & Draft");await press("Watchlist");const b=await until(()=>document.querySelector("tr:last-child .fx-actions button"));b.click();await wait(300)',
  );
  await run(week);
  await run('await until(()=>document.querySelectorAll("[data-reviewed]").length>=2)');
  await shot("affiliate-review");
  await run(
    'await press("Scouting & Draft");await press("Prospects");(await until(()=>document.querySelector("tbody button.fx-name"))).click();await press("Add to shortlist");await until(()=>button("Remove from shortlist"));await press("Development")',
  );
  await shot("shortlisted");
  assert.deepEqual(errors, []);
  console.log("World gate passed");
}
app
  .whenReady()
  .then(main)
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
