// Run after build:game. Uses a hidden Electron window and a disposable career.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-abilities-")));

async function test() {
  const { l, x } = await require("../fixtures/shortBracket.cjs")();
  const { abilities } = await import("../../src/renderer/sim/franchise/abilities.mts");
  const { engine } = await import("../../src/renderer/sim/engine/registry.mts");
  const { league } = await x.advance(l, x.quickEngine, "day");
  const game = x.userGame(league);
  assert.ok(game);
  const player = Object.values(league.players).find(
    (p) => p.clubId === league.user && p.status === "club" && p.position === "C",
  );
  const prospect = Object.values(league.players).find((p) => p.status === "pool");
  const held = Object.entries(abilities).filter(([, a]) => a.who.includes("C"));
  for (const p of Object.values(league.players))
    if (p.clubId === game.home || p.clubId === game.away)
      p.abilities = [{ key: p.position === "G" ? "smother" : "block", tier: 1 }];
  player.abilities = held.map(([key], i) => ({ key, tier: (i % 3) + 1 }));
  prospect.abilities = [{ key: "burst", tier: 3 }];
  assert.equal(held.length, 13);

  const setup = x.setupFor(league, game);
  const sim = await engine().open(setup);
  try {
    const { events } = await sim.advance(Infinity);
    const own = game.home === league.user ? "home" : "away";
    const shots = events.filter((e) => e.type === "shot" && e.outcome !== "goal").slice(-120);
    const smother = shots.findLast((e) => e.side !== own && e.outcome === "saved" && e.t > 20);
    const blocker = shots.findLast((e) => e.side !== own && e.outcome === "blocked" && e.t > 20);
    const opponent = shots.findLast((e) => e.side === own && e.outcome === "saved");
    assert.ok(smother && blocker && opponent);
    await verify({ league, player, prospect, held, smother, blocker, opponent });
  } finally {
    sim.close();
  }
}

async function verify({ league, player, prospect, held, smother, blocker, opponent }) {
  const out = process.env.CHAYKA_ABILITY_SCREENSHOTS;
  if (out) fs.mkdirSync(out, { recursive: true });
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    useContentSize: true,
    webPreferences: { backgroundThrottling: false },
  });
  const wc = win.webContents;
  const errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  wc.debugger.attach("1.3");
  const cdp = (method, args) => wc.debugger.sendCommand(method, args);
  const run = (body) => wc.executeJavaScript("(async()=>{" + body + "})()");
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
    await run(`
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async f=>{for(let i=0;i<220;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,900))};
window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&!b.disabled&&b.textContent.trim()===t);
window.press=async t=>{await until(()=>button(t));button(t).click();await wait(100)};
window.pick=(s,v)=>{s.value=v;s.dispatchEvent(new Event("change",{bubbles:true}))};
window.timeline=()=>document.querySelector("input[aria-label='Game timeline']");
window.seek=async t=>{
  const s=timeline();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(s,String(t));
  s.dispatchEvent(new Event("input",{bubbles:true}));await wait(80)
};
window.find=async name=>{
  const el=document.querySelector("input[aria-label='Find a player or team']");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,name);
  el.dispatchEvent(new Event("input",{bubbles:true}));
  const result=()=>[...document.querySelectorAll(".quick button")].find(b=>b.querySelector("strong")?.textContent===name);
  await until(()=>result());result().click();
  await until(()=>document.querySelector(".fx-playerpage h1")?.textContent===name)
};
window.playButton=text=>[...document.querySelectorAll(".mx-plays button")].find(b=>b.querySelector("strong")?.textContent===text);
window.note=()=>document.querySelector(".mx-ability-note");
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"));`);
  }
  async function size(width, height, zoom = 1) {
    await cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    wc.setZoomFactor(zoom);
    await run("await wait(180)");
  }
  async function space() {
    for (const type of ["keyDown", "keyUp"])
      await cdp("Input.dispatchKeyEvent", {
        type,
        key: " ",
        code: "Space",
        windowsVirtualKeyCode: 32,
        text: type === "keyDown" ? " " : undefined,
      });
    await run("await wait(120)");
  }
  async function shot(name) {
    if (!out) return;
    await run("await wait(160)");
    const { data } = await cdp("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(path.join(out, name + ".png"), Buffer.from(data, "base64"));
  }
  const openProfile = (p) => run("await find(" + JSON.stringify(p.name) + ")");
  const replay = (event) =>
    run(`
    const b=playButton(${JSON.stringify(event.text)});if(!b)throw Error("Play missing");b.click();
    await press("End replay");`);

  await load();
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka");
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");
tx.objectStore("careers").add(${JSON.stringify(league)});
tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)}});
localStorage.setItem("blue-line-match-playback",JSON.stringify({mode:"Instant",autoReplay:false}));`);
  await load();
  await run(`
    await press("Continue");await press("Lines & Systems");
    const player=()=>[...document.querySelectorAll(".lineup-player-name")].find(el=>el.textContent===${JSON.stringify(player.name)});
    await until(()=>player());player().closest("button").focus();
    await until(()=>document.querySelector(".fx-spot h2")?.textContent===${JSON.stringify(player.name)});`);
  assert.ok(
    await run(
      'return document.querySelector(".fx-spot .fx-actions").textContent.includes("13 abilities")',
    ),
  );
  await shot("after-compact-1440");
  await run('await press("Full profile")');
  await run('await press("Personality");await press("Abilities")');
  const list = `return [...document.querySelectorAll(".fx-player-abilities li")].map(el=>[
    el.querySelector("strong").textContent,el.querySelector("span").textContent,el.querySelector("p").textContent
  ])`;
  const descriptions = held.map(([, a], i) => [
    a.name,
    ["Bronze", "Silver", "Gold"][i % 3],
    a.about,
  ]);
  for (const [width, height, zoom] of [
    [1024, 768, 1],
    [1024, 768, 1.25],
    [1280, 720, 1],
    [1440, 900, 1],
    [1920, 1080, 1],
  ]) {
    await size(width, height, zoom);
    await run('await press("Overview")');
    assert.ok(
      await run(`const graph=document.querySelector('.fx-ratingbox [role="img"].fx-radar');
        const bounds=graph.getBoundingClientRect(), names=graph.getAttribute("aria-label");
        const captions=[...graph.querySelectorAll(".radar-caption")];
        return captions.length===6 && captions.every(label=>{
          const number=label.querySelector("b"), r=label.getBoundingClientRect();
          return names.includes(label.firstChild.textContent+" "+number.textContent) &&
            parseFloat(getComputedStyle(label).fontSize)>=14 && parseFloat(getComputedStyle(number).fontSize)>=17 &&
            r.left>=bounds.left-1 && r.right<=bounds.right+1 && r.top>=bounds.top-1 && r.bottom<=bounds.bottom+1 &&
            label.scrollWidth<=label.clientWidth+1 && label.scrollHeight<=label.clientHeight+1;
        })`),
      "Readable player radar at " + width + " zoom " + zoom,
    );
    await run('await press("Abilities")');
    assert.deepEqual(await run(list), descriptions);
    assert.ok(
      await run(`const el=document.querySelector(".fx-player-abilities");
      return [...el.children].every(li=>li.scrollWidth<=li.clientWidth+1)&&el.scrollWidth<=el.clientWidth+1;`),
    );
    assert.ok(
      await run(`
      const inside=(a,b)=>a.top>=b.top-1&&a.left>=b.left-1&&a.bottom<=b.bottom+1&&a.right<=b.right+1;
      const hero=document.querySelector(".fx-card-hero").getBoundingClientRect();
      return [...document.querySelectorAll(".fx-card-name > p,.fx-card-name h1,.fx-card-name dl,.fx-card-hero .fx-ring")]
        .every(el=>inside(el.getBoundingClientRect(),hero));`),
      "Profile header at " + width,
    );
    await shot("after-profile-" + width + (zoom === 1 ? "" : "-125"));
    assert.ok(
      await run(`
      const last=document.querySelector(".fx-player-abilities li:last-child");
      const panel=last.closest(".fx-panel-body");
      panel.scrollTop=panel.scrollHeight;
      const inside=last.getBoundingClientRect().bottom<=panel.getBoundingClientRect().bottom+1;
      panel.scrollTop=0;
      return inside;`),
      "Last ability can be reached at " + width,
    );
  }
  await run(
    'await press("Back");await press("Saved");await until(()=>document.body.innerText.includes("Career saved."))',
  );
  await load();
  await run('await press("Continue")');
  await openProfile(player);
  await run('await press("Abilities")');
  assert.deepEqual(await run(list), descriptions);
  await run('await press("Back")');
  await openProfile(prospect);
  assert.equal(
    await run('return !!button("Abilities") || !!document.querySelector(".fx-player-abilities")'),
    false,
  );

  await size(1440, 900);
  await run(`
await press("Back");await press("Home");await press("Watch game");await press("Plays");await press("Play");
await until(()=>button("Watch again"));
pick(document.querySelector(".mx-filter select"),"Shots");
await until(()=>playButton(${JSON.stringify(smother.text)}));`);
  assert.equal(await run("return !!note()"), false);
  await run(`playButton(${JSON.stringify(smother.text)}).focus()`);
  await space();
  assert.equal(
    await run('return document.activeElement===document.querySelector(".mx-filter select")'),
    true,
  );
  assert.ok(await run('return !!button("End replay") && !note()'));
  await run('await press("End replay");await until(()=>note())');
  assert.equal(await run("return note().open"), false);
  await run('note().querySelector("summary").focus()');
  await space();
  assert.match(
    await run('return note().open && note().querySelector("p").textContent'),
    /Smother.*after this save/,
  );
  assert.equal(await run('return !!button("Watch again")'), true);
  await shot("after-smother-1440");
  await size(1024, 768, 1.25);
  assert.ok(await run("return note().getBoundingClientRect().right<=innerWidth"));
  assert.ok(
    await run(`const rows=[...document.querySelectorAll(".mx-onice li > small")];
    return rows.length>0 && rows.every(row=>{
      const [role,time]=[...row.children].map(s=>s.getBoundingClientRect());
      return (role.right<=time.left || role.bottom<=time.top) &&
        row.scrollWidth<=row.clientWidth+1 && time.bottom<=innerHeight+1;
    })`),
    "Position and ice time fit separately on a zoomed bench",
  );
  await shot("after-smother-1024-125");
  await run("await seek(" + (smother.t + 0.3) + ");await until(()=>note())");
  assert.match(
    await run('return note().querySelector("p").textContent'),
    /Smother.*after this save/,
  );
  await size(1440, 900);
  await shot("after-smother-at-play-1440");
  await run("await seek(0)");
  assert.equal(await run("return !!note()"), false);
  await run("await seek(Number(timeline().max));await until(()=>button('Watch again'))");
  await replay(opponent);
  assert.equal(await run("return !!note()"), false);
  await replay(blocker);
  await run('await until(()=>note());note().querySelector("summary").click()');
  assert.match(
    await run('return note().querySelector("p").textContent'),
    /Shot blocker.*shooting lane/,
  );
  await size(1920, 1080);
  await shot("after-shot-blocker-1920");

  await run(`
await press("Record result");await until(()=>document.querySelector(".fx-ticker [id^=home-score]:not([disabled])"));
document.querySelector(".fx-ticker [id^=home-score]:not([disabled])").click();
await press("Watch the game");
await until(()=>document.querySelector(".mx-plays"));
if(button("Play"))await press("Play");
await until(()=>button("Watch again"));
pick(document.querySelector(".mx-filter select"),"Shots");
await until(()=>playButton(${JSON.stringify(smother.text)}));`);
  await replay(smother);
  assert.equal(await run("return !!note()"), false);
  assert.deepEqual(errors, []);
  console.log(
    "Verified 13 abilities after reload, hidden prospect abilities, two live effects and no opponent, unseen or recorded note.",
  );
  win.destroy();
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
