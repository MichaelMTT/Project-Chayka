// Hockey World in the built game, with a local roster folder and optionally a directory pack.
// electron tests/electron/hockeyWorld.cjs ASSETS [PACK_FOLDER|-] [SCREENSHOT_FOLDER] [navigation|layout|prospects|database|keyboard]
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
  if (part === "keyboard") return keyboard();
  if (part === "prospects") return prospects();
  if (part === "database") return database();
  await run(
    `await press("New career");await until(()=>document.querySelector(".fx-pickclub"));await press("Next");
     const opt=document.querySelector("[data-unofficial]");if(opt)opt.click();
     if(${!!sports}){(await until(()=>document.querySelector("[data-sports]"))).click()}
     await press("Start career");await until(()=>button("League"));await wait(1200)`,
  );
  const week = `const s=document.querySelector('[aria-label="Advance the calendar"]'),today=()=>document.querySelector("time").dateTime,was=today();s.value="week";s.dispatchEvent(new Event("change",{bubbles:true}));await until(()=>today()!==was&&button("Settings")&&!button("Stop"));await wait(500);return today()`;
  console.log("Date", await run(week), await run(week));

  if (part !== "layout") await navigation();
  if (part !== "navigation") await layout();
  if (!part) await prospects();
  assert.deepEqual(errors, []);
  console.log("Hockey World passed. Screenshots", out);

  // Follow the real tab order, including the optional database step. Never focus a target by script.
  async function keyboard() {
    const key = async (keyCode, reverse = false) => {
      for (const type of ["keyDown", "keyUp"])
        win.webContents.sendInputEvent({ type, keyCode, modifiers: reverse ? ["shift"] : [] });
      await run(keyCode === "Tab" ? "await wait(15)" : "await wait(240)");
    };
    async function choose(label, reverse = false) {
      for (let i = 0; i < 120; i++) {
        const name = await run(
          'const b=document.activeElement;return b.tagName==="BUTTON"?(b.querySelector("b")??b).textContent.trim():null',
        );
        if (name === label) {
          assert(
            await run(
              "const b=document.activeElement.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth",
            ),
            label + " is outside the visible area",
          );
          await key("Space");
          return;
        }
        await key("Tab", reverse);
      }
      throw Error(
        "Keyboard could not reach " +
          label +
          ": " +
          (await run(
            "return [document.activeElement.outerHTML.slice(0,120),document.body.innerText.slice(0,220)]",
          )),
      );
    }
    win.setContentSize(1024, 768);
    win.webContents.setZoomFactor(1.25);
    await run('await until(()=>button("New career")&&Math.abs(innerWidth-819.2)<2)');
    await choose("New career");
    await choose("Next");
    await run('await until(()=>document.querySelector(".db-leagues"))');
    await choose("Small");
    assert.equal(await run('return document.querySelector(".db-sum strong").textContent'), "Small");
    await choose("Start career", true);
    await run('await until(()=>button("League"));await wait(500)');
    assert.equal(await run('return document.querySelector("time").dateTime'), "2026-09-16");
    assert.deepEqual(errors, []);
    console.log("Keyboard-only new career reached training camp at 1024x768, 125%");
  }

  // The choice of leagues before a career, and again inside it.
  async function database() {
    await run(
      `await press("New career");await until(()=>document.querySelector(".fx-pickclub"));await press("Next");await until(()=>document.querySelector(".db-leagues"));
       window.size=()=>document.querySelector(".db-sum strong").textContent;
       window.sums=()=>Object.fromEntries([...document.querySelectorAll(".db-sum dl > div")].map(x=>[x.children[0].textContent,+x.children[1].textContent.replace(/,/g,"")]));
       window.pick=async s=>{[...document.querySelectorAll('[aria-label="Database size"] button')].find(b=>b.querySelector("b").textContent===s).click();await wait(120)};
       window.depth=async(of,d)=>{const g=[...document.querySelectorAll(".db-depth")].find(x=>x.getAttribute("aria-label")===of);if(!g)throw Error("No "+of);[...g.children].find(b=>b.textContent===d).click();await wait(120)}`,
    );
    assert.equal(await run("return size()"), "Large");
    const large = await run("return sums()");
    assert.ok(large["Named players"] > 0);
    if (sports) {
      await run(
        'document.querySelector("[data-unofficial]").click();(await until(()=>document.querySelector("[data-sports]"))).click();await wait(300)',
      );
      const more = await run("return sums()");
      assert.ok(more["Outside leagues"] >= large["Outside leagues"] + sports.fields.length);
      assert.equal(await run("return size()"), "Large");
    }
    await snap("database-large");
    const wrong = [];
    for (const [w, h, zoom] of [
      [1024, 768, 1.25],
      [1024, 768, 1],
      [1280, 720, 1],
      [1440, 900, 1.25],
      [1920, 1080, 1],
    ]) {
      win.setContentSize(w, h);
      win.webContents.setZoomFactor(zoom);
      const bad = await run(
        `await until(()=>Math.abs(innerWidth-${w / zoom})<2);await wait(250);return loose().concat([...document.querySelectorAll(".db-depth")].filter(x=>x.scrollWidth>x.clientWidth+1||x.getBoundingClientRect().right>x.closest("td").getBoundingClientRect().right+1).slice(0,2).map(x=>["depth",x.scrollWidth,x.clientWidth]))`,
      );
      if (bad.length) wrong.push([w, h, zoom, bad]);
      if (w === 1024) await snap("database-" + w + "-" + zoom);
    }
    assert.equal(wrong.map((x) => JSON.stringify(x)).join("\n"), "");
    await run('await pick("Minimal")');
    assert.equal((await run("return sums()"))["Outside leagues"], 0);
    await run('await pick("Small");await depth("SHL","Results only")');
    assert.equal(await run("return size()"), "Custom");
    await snap("database-custom");
    const chosen = await run(
      'return [...document.querySelectorAll("[data-choice]")].filter(r=>r.dataset.depth!=="off").map(r=>r.dataset.choice).sort()',
    );
    await run(
      'await press("Start career");await until(()=>button("League"));await wait(1200);window.outside=()=>[...document.querySelectorAll(".fx-leagues tr[data-league]")].map(r=>r.dataset.league).filter(x=>!["main","affiliate","cup"].includes(x)&&!x.startsWith("missing:")).sort()',
    );
    assert.deepEqual(await run("await root();return outside()"), chosen);
    assert.match(
      await run(
        'await league("SHL");await press("Players");return document.querySelector(".fx-world").innerText',
      ),
      /No named players/,
    );
    // Added in the running career, and still there after a restart.
    await run(
      'await root();await press("Manage leagues");await until(()=>document.querySelector(".db-leagues"));await depth("SHL","Full");await depth("Liiga","Full");await press("Save leagues");await until(()=>document.querySelector(".fx-leagues"));await wait(900)',
    );
    const after = await run("return outside()");
    assert.equal(after.length, chosen.length + 1);
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(helpers);
    assert.deepEqual(
      await run(
        'await press("Continue");await root();return [...document.querySelectorAll(".fx-leagues tr[data-league]")].map(r=>r.dataset.league).filter(x=>!["main","affiliate","cup"].includes(x)&&!x.startsWith("missing:")).sort()',
      ),
      after,
    );
    await run(
      'await league("SHL");await press("Players");await until(()=>document.querySelector("tr[data-row]"))',
    );
    await run(
      'await root();await press("Manage leagues");await until(()=>document.querySelector(".db-leagues"))',
    );
    await snap("database-manage");
    assert.deepEqual(await run("return loose()"), []);
    win.setContentSize(1024, 768);
    for (const zoom of [1, 1.25]) {
      win.webContents.setZoomFactor(zoom);
      await run("await until(()=>Math.abs(innerWidth-" + 1024 / zoom + ")<2);await wait(300)");
      await snap("database-manage-1024-" + zoom);
      assert.deepEqual(
        await run(
          'return loose().concat([...document.querySelectorAll(".db-depth")].filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>e.closest("td").getBoundingClientRect().right+1).slice(0,2).map(e=>e.getAttribute("aria-label")))',
        ),
        [],
      );
      assert(
        await run(
          'return ["Save leagues","Cancel"].every(label=>{const b=button(label).getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth})',
        ),
      );
    }
    assert.deepEqual(errors, []);
    console.log("Database passed", chosen.length, "then", after.length);
  }
  // A generated career in its second season, where unsigned picks play for teams the game knows.
  async function prospects() {
    const { createLeague, defaultConfig } =
      await import("../../src/renderer/sim/franchise/create.mts");
    const { playWorld, leagueOf } = await import("../../src/renderer/sim/franchise/world.mts");
    const l = createLeague({ ...defaultConfig(), seed: 161, clubs: 8, playoffClubs: 4, games: 28 });
    l.date = "2027-02-06";
    playWorld(l);
    const pool = Object.values(l.players).filter((p) => p.status === "pool" && l.world.stats[p.id]);
    for (const [i, p] of pool.entries()) {
      const s = l.world.stats[p.id];
      // An earlier season for everyone, so there are peers to compare with. Test numbers only.
      p.world = [
        {
          ...s,
          season: l.season - 1,
          g: Math.round((s.g * (4 + (i % 5))) / 7),
          a: Math.round((s.a * (5 + (i % 3))) / 7),
        },
      ];
    }
    const picks = pool.filter((p) => l.world.stats[p.id].gp > 15).slice(0, 40);
    for (const [i, p] of picks.entries()) {
      if (i === 0) p.name = "Jean-Christophe Gauthier";
      const clubId = i % 4 ? l.clubs[i % l.clubs.length].id : l.user;
      Object.assign(p, {
        status: "rights",
        clubId,
        drafted: { year: l.season, round: 1 + (i % 7), overall: i + 1, clubId },
      });
    }
    await run(`await new Promise((resolve,reject)=>{const req=indexedDB.open("project-chayka",1);req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").put(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(helpers + `await until(()=>button("Continue"));await wait(200)`);
    // The newest career may be another one, so open this one by its own row when there are several.
    await run('await press("Continue");await root()');
    const groups = await run(
      'return [...document.querySelectorAll(".fx-leagues tr[data-league]")].map(r=>r.dataset.league)',
    );
    for (const id of ["njl", "uca", "nju", "cju"])
      assert.ok(groups.includes(id), id + " in " + groups);
    // Tournaments have a dedicated tab and are excluded from the directory.
    assert.ok(await run('return !!button("World juniors")'));
    await run(
      'await press("Drafted prospects");if(button("Clear"))await press("Clear");await until(()=>document.querySelector("tr[data-row]"))',
    );
    const rows = await run(
      `const f=document.querySelector('select[data-key="rights"]');f.value="";f.dispatchEvent(new Event("change",{bubbles:true}));await wait(200);return document.querySelectorAll("tr[data-row]").length`,
    );
    assert.equal(rows, Math.min(25, picks.filter((p) => p.position !== "G").length));
    await snap("drafted-prospects-generated");
    const wrong = [];
    for (const [w, h, zoom] of [
      [1024, 768, 1.25],
      [1024, 768, 1],
      [1152, 768, 1.25],
      [1280, 720, 1],
      [1920, 1080, 1],
    ]) {
      win.setContentSize(w, h);
      win.webContents.setZoomFactor(zoom);
      const bad = await run(
        `await until(()=>Math.abs(innerWidth-${w / zoom})<2);await wait(250);return loose()`,
      );
      if (bad.length) wrong.push([w, zoom, bad]);
      if (w !== 1024) continue;
      await snap("drafted-" + w + "-" + zoom);
      const dimensions = () =>
        run(`
        const sheet=document.querySelector('.fx-sheet[aria-label="Drafted prospects"]');
        return [sheet.clientWidth,sheet.scrollWidth,sheet.querySelector('tr[data-row]').offsetHeight,
          ...[...sheet.querySelectorAll("th")].map(th=>th.offsetWidth)]`);
      const first = await dimensions();
      const key = async (keyCode) => {
        for (const type of ["keyDown", "keyUp"]) win.webContents.sendInputEvent({ type, keyCode });
        await run("await wait(160)");
      };
      await run(`document.querySelector('.fx-sheet[aria-label="Drafted prospects"]').focus()`);
      await key("PageDown");
      assert.ok(await run(`const s=document.activeElement; return s.scrollTop>0 && !s.scrollLeft`));
      await run('button("Next").focus()');
      await key("Space");
      assert.ok(await run('return !!button("Previous") && !button("Next")'));
      const second = await dimensions();
      assert.ok(
        first.every((x, i) => Math.abs(x - second[i]) <= 1),
        JSON.stringify({ first, second }),
      );
      await run('await press("Previous");await press("Goalies")');
      assert.deepEqual(await run("return loose()"), []);
      await run('await press("Skaters")');
    }
    assert.equal(wrong.map((x) => JSON.stringify(x)).join("\n"), "");
    // Rights and current team are two different things on the player's page, and both open.
    const pick = picks.find((p) => p.position !== "G" && p.clubId === l.user);
    const team = l.world.stats[pick.id].team;
    await run(
      `await fill(document.querySelector('.fx-world input[type=search]'),${JSON.stringify(pick.name)});
       (await until(()=>document.querySelector("tr[data-row] button.fx-name"))).click();await until(()=>document.querySelector(".fx-playerpage"))`,
    );
    const facts = await run(
      'await wait(400);return document.querySelector(".fx-playerpage").innerText',
    );
    assert.match(facts, /NHL rights/);
    assert.match(facts, /Current team/);
    assert.ok(facts.includes(team) && facts.includes(leagueOf(pick).name), facts.slice(0, 600));
    assert.match(facts, /Rights: /);
    await snap("prospect-profile");
    await run(
      `button(${JSON.stringify(team)},document.querySelector(".fx-playerpage")).click();await until(()=>crumbs().endsWith(${JSON.stringify(team)}))`,
    );
    assert.ok(
      await run('return document.querySelector(".fx-world").innerText.includes("NHL rights")'),
    );
    await snap("team-profile-generated");
    assert.deepEqual(errors, []);
    console.log("Drafted prospects passed", team);
  }
  async function navigation() {
    // The directory: search, filters and the way to the leagues that have pages of their own.
    await run("await root()");
    await snap("world-directory");
    const names = await run(
      'return [...document.querySelectorAll(".fx-leagues tr[data-league]")].map(r=>r.dataset.league)',
    );
    assert.equal(new Set(names).size, names.length, "every league is listed once");
    if (sports) for (const w of sports.fields) assert.ok(names.includes(w.id), w.name);
    assert.deepEqual(
      await run(`const seek=document.querySelector('.fx-world input[type=search]');
      await fill(seek,"Frölunda");const teams=[...document.querySelectorAll(".fx-worldteams li")].map(x=>x.querySelector("button>span").innerText+" / "+x.querySelector("small").innerText);
      await fill(seek,"");return teams`),
      [
        "Frölunda HC / SHL",
        ...(sports
          ? [
              "Frölunda HC - Spengler / Spengler Cup",
              "Frölunda U20 / SuperElit U20 (Sweden)",
              "Frölunda W / SDHL Women (Sweden)",
            ]
          : []),
      ],
    );
    assert.ok(
      await run(
        `await press("Sweden"+[...document.querySelectorAll(".fx-places button")].find(b=>b.innerText.startsWith("Sweden")).querySelector("small").textContent);
       const all=[...document.querySelectorAll(".fx-leagues tr[data-league] td:nth-child(2)")].map(x=>x.innerText);
       await press("Clear");return all.length>1&&all.every(x=>x==="Sweden")`,
      ),
    );
    for (const [name, title] of [
      ["NHL", "NHL"],
      ["AHL", "AHL"],
    ]) {
      await run(
        `await league("${name}");await until(()=>document.querySelector(".fx-ranks tbody .fx-club"))`,
      );
      assert.equal(
        await run('return document.querySelector(".fx-top h1").innerText.trim()'),
        title,
      );
      await run(
        'document.querySelector(".fx-history").click();await until(()=>document.querySelector(".fx-directory"))',
      );
    }
    console.log("Directory", names.length, "leagues");

    // League to team to player, then Back and Forward through all of it.
    await run('await league("SHL")');
    await snap("european-league-shl");
    const trail = await run(`
    const seen=[crumbs()];
    document.querySelector(".fx-sheet tbody tr button.fx-name").click();await until(()=>crumbs()!==seen[0]);await wait(150);seen.push(crumbs());
    const player=await until(()=>document.querySelector('[aria-label="Skaters"] tbody tr button.fx-name'));player.focus();player.click();await until(()=>crumbs()!==seen[1]);await wait(150);seen.push(crumbs());
    for(const [key,want] of [["ArrowLeft",1],["ArrowLeft",0],["ArrowRight",1],["ArrowRight",2],["ArrowLeft",1]]){
      dispatchEvent(new KeyboardEvent("keydown",{key,altKey:true,bubbles:true,cancelable:true}));
      await until(()=>crumbs()===seen[want],key+" to "+seen[want]);await wait(120)}
    return seen`);
    assert.match(trail[2], /^Hockey World \/ Sweden \/ SHL \/ .+ \/ .+$/);
    await snap("team-profile");
    const heights = await run(
      'return [...new Set([...document.querySelectorAll("tr[data-row]")].map(r=>Math.round(r.getBoundingClientRect().height)))]',
    );
    assert.equal(heights.length, 1, "one row height, with or without a photo: " + heights);
    await run(
      `document.querySelector('[aria-label="Skaters"] tbody tr button.fx-name').click();await until(()=>document.querySelector(".fx-worldnumbers"))`,
    );
    // The whole photo, as on every other player page: no circle and no crop to the face.
    const portrait =
      await run(`const f=document.querySelector(".fx-card-art .fx-face"),c=getComputedStyle(f),r=f.getBoundingClientRect();
      return {tag:f.tagName,radius:c.borderRadius,crop:c.objectViewBox,fit:c.objectFit,height:r.height}`);
    assert.equal(portrait.radius, "0px");
    if (portrait.tag === "IMG")
      assert.deepEqual([portrait.crop, portrait.fit], ["none", "contain"]);
    assert.ok(portrait.height > 130, "portrait height " + portrait.height);
    await snap("listed-player-profile");
    const plain = await run(
      `await press("Rögle BK").catch(()=>{});const b=[...document.querySelectorAll("tr[data-row] button.fx-name")].find(b=>b.querySelector(".fx-noface"));if(!b)return false;b.click();await until(()=>document.querySelector(".fx-card-art .fx-noface"));return true`,
    );
    if (plain) await snap("listed-player-no-photo");
    console.log("Trail", trail[2]);
  }
  async function layout() {
    // Every league opens, and nothing is wider or taller than its box at the sizes people use.
    const views = [
      ["SHL"],
      ["NCAA"],
      ["USHL"],
      ["OHL"],
      ["Champions Hockey League"],
      ["World juniors (simulation)"],
      ["PWHL"],
    ];
    const present = await run(
      'await root();return [...document.querySelectorAll(".fx-leagues tr[data-league] td:first-child")].map(r=>r.innerText.trim())',
    );
    const wrong = [];
    for (const [w, h, zoom] of [
      [1024, 768, 1],
      [1280, 720, 1],
      [1440, 900, 1.25],
      [1920, 1080, 1.1],
      [1920, 1080, 1],
    ]) {
      win.setContentSize(w, h);
      win.webContents.setZoomFactor(zoom);
      await run(`await until(()=>Math.abs(innerWidth-${w / zoom})<2);await wait(150)`);
      const check = async (at) => {
        const bad = await run("await wait(180);return loose()");
        if (bad.length) wrong.push([w, h, zoom, at, bad]);
      };
      await run("await root()");
      await check("directory");
      if (w === 1024) await snap("directory-1024");
      for (const [name] of views) {
        if (!present.some((x) => x.endsWith(name))) continue;
        await run(`await league(${JSON.stringify(name)})`);
        await check(name);
        if (w === 1024 && name === "SHL") await snap("league-1024");
        await run(`await press("Games")`);
        await check(name + " games");
        await run(`await press("Players")`);
        await check(name + " players");
        await run(`await press("Overview")`);
        if (w === 1920 && zoom === 1 && name === "NCAA") await snap("ncaa");
        if (w === 1920 && zoom === 1 && name === "Champions Hockey League")
          await snap("tournament");
        const team = await run(
          `const b=document.querySelector(".fx-sheet tbody tr button.fx-name");if(!b)return false;b.click();await until(()=>crumbs().split(" / ").length===4);return true`,
        );
        if (team) await check(name + " team");
      }
      await run('await root();await press("Drafted prospects")');
      await check("drafted");
      if (w === 1920 && zoom === 1) await snap("drafted-prospects");
      await run('await press("Leagues and teams")');
    }
    assert.equal(wrong.map((x) => JSON.stringify(x)).join("\n"), "");
    console.log("Layouts checked");

    // Keyboard: what can be clicked can be reached, and it says what it is.
    assert.deepEqual(
      await run(`await league("SHL");
      return [...document.querySelectorAll("main button, main select, main [role=region]")].filter(b=>b.offsetParent&&!(b.getAttribute("aria-label")||b.closest("label")?.innerText||b.innerText).trim()).map(b=>b.outerHTML.slice(0,160))`),
      [],
    );
  }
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
