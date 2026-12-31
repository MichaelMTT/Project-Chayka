// After a game build, run with Electron. Uses a disposable generated career and simulated usage.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-161-"));
app.setPath("userData", dir);
const folder = path.join(dir, "fictional"),
  data = path.join(folder, "data");
fs.mkdirSync(data, { recursive: true });
fs.writeFileSync(path.join(dir, "art.json"), JSON.stringify({ folder }));
const teams = [
  "Ashbridge Owls",
  "Lakeside Flyers",
  "Eastbank Pines",
  "Westport Rays",
  "Harbour Lynx",
  "Stonefield Oaks",
  "Ridgemont Rise",
  "Bayfield Bears",
  "Westwind Foxes",
  "Cliffside Hawks",
];
fs.writeFileSync(
  path.join(data, "teams.csv"),
  "team_id,name,league\n" +
    teams.map((t, i) => [i + 1, t, i < 7 ? "OHL" : "SHL"].join(",")).join("\n"),
);
const names = [
  "Amir",
  "Finn",
  "Milo",
  "Julian",
  "Harper",
  "Darcy",
  "Alex",
  "Cole",
  "Nils",
  "Eric",
  "Dan",
  "Arlo",
  "Luca",
  "Sam",
  "Rory",
  "Casey",
  "Nick",
  "Wes",
  "Robin",
  "Sasha",
];
const family = [
  "Auden",
  "Gale",
  "Thorne",
  "Lark",
  "Shore",
  "Porter",
  "Rivers",
  "Logan",
  "Marin",
  "Hill",
];
fs.writeFileSync(
  path.join(data, "players.csv"),
  "game_id,first_name,last_name,birth_date,position,league,team,legend\n" +
    teams
      .flatMap((t, i) =>
        names.map((name, j) =>
          [
            i * 20 + j + 1,
            name,
            family[i],
            2006 + (j % 3) + "-01-" + String(j + 1).padStart(2, "0"),
            j > 17 ? "G" : ["C", "LW", "RW", "LD", "RD"][j % 5],
            i < 7 ? "OHL" : "SHL",
            t,
            0,
          ].join(","),
        ),
      )
      .join("\n"),
);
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
 window.openLeague=async t=>{const row=[...document.querySelectorAll(".fx-leagues tr[data-league]")].find(r=>r.querySelector("button").innerText.trim().endsWith(t));if(!row)throw Error("No "+t);row.querySelector("button").click();await until(()=>document.querySelector('[aria-label="'+t+' standings"]'))};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { playWorld, leagueOf } = await import("../../src/renderer/sim/franchise/world.mts");
  const l = createLeague({ ...defaultConfig(), seed: 161, clubs: 8, playoffClubs: 4, games: 28 });
  l.date = "2027-02-06";
  playWorld(l);
  // Deliberately seed a prior season for a peer group and a rights-held player.
  const group = Object.values(l.players).filter(
    (p) => p.status === "pool" && leagueOf(p).id === "njl" && ["LD", "RD"].includes(p.position),
  );
  const [rights, prospect] = group;
  Object.assign(rights, {
    status: "rights",
    clubId: l.user,
    drafted: { year: l.season, round: 2, overall: 10, clubId: l.user },
  });
  for (const [i, p] of group.entries())
    p.world = [
      { season: l.season - 1, team: l.world.stats[p.id].team, gp: 40, g: i + 1, a: i * 2 },
    ];
  const goalie = Object.values(l.players).find(
    (p) => p.status === "pool" && p.position === "G" && l.world.stats[p.id]?.sa,
  );
  rights.name = "Emil Northwind";
  prospect.name = "Cole Ravenswick";
  goalie.name = "Lars Elmstead";
  Object.assign(goalie, {
    status: "rights",
    clubId: l.user,
    drafted: { year: l.season, round: 3, overall: 18, clubId: l.user },
  });
  const file = path.join(data, "players.csv");
  const csv = fs
    .readFileSync(file, "utf8")
    .replace("team,legend", "team,legend,career_id,career_player_id,career_season");
  const listing = (p, id, league, team) =>
    [id, ...p.name.split(" "), p.birth, p.position, league, team, 0, l.id, p.id, l.season].join(
      ",",
    );
  fs.writeFileSync(
    file,
    csv +
      "\n" +
      listing(rights, 801, "OHL", teams[0]) +
      "\n" +
      listing(goalie, 802, "SHL", teams[7]),
  );
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  const snap = async (width) => {
    const pic = await wc.capturePage({ stayHidden: true });
    fs.writeFileSync(path.join(dir, width + ".png"), pic.toPNG());
    fs.writeFileSync(path.join(dir, width + "-check.png"), pic.resize({ width: 780 }).toPNG());
  };
  async function open() {
    await load();
    await run(
      'await press("Continue");await press("League");await press("Hockey World");if(!document.querySelector(".fx-leagues"))await press("Hockey World");await openLeague("OHL");await document.fonts.ready;await wait(280)',
    );
  }
  await open();
  const table = () =>
    run("return document.querySelector('.fx-worldhome [aria-label$=\" standings\"]').innerText");
  const first = await table();
  assert.ok(first.includes("Ashbridge Owls"));
  await run(
    `await press("Players");const name=document.querySelector("tr[data-row] button.fx-name");name.focus();name.click();await until(()=>document.querySelector(".fx-worldnumbers"));await press("OHL");await press("Players")`,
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
 return [document.scrollingElement,document.querySelector("main"),...document.querySelectorAll("main .fx-actions,main .fx-top,main .fx-fill,main .fx-grid")].filter(e=>e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2).map(e=>[e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])`);
    console.log(width, JSON.stringify(overflow));
    if (width === 1440 || width === 1024) await snap(width);
    assert.deepEqual(overflow, []);
  }
  win.setContentSize(1440, 900);
  await run('await press("Goalies");await wait(250)');
  assert.ok(await run('return document.querySelector("main").innerText.includes("SV%")'));
  await snap("goalies");
  const count = await run(
    `const c=document.querySelector('select[data-key="team"]');if(!c)throw Error('No club picker');c.value=c.options[1].value;c.dispatchEvent(new Event('change',{bubbles:true}));await wait(200);return document.querySelectorAll("tr[data-row]").length`,
  );
  assert.equal(count, 2);
  await run(`await press("Overview");await press("Hockey World");await openLeague("SHL")`);
  assert.ok((await table()).includes("Westwind Foxes"));
  await open();
  assert.equal(await table(), first);
  for (const [label, p] of [
    ["unsigned", rights],
    ["prospect", prospect],
    ["goalie", goalie],
    ["assigned", rights],
  ]) {
    if (label === "assigned") {
      const { sign } = await import("../../src/renderer/sim/franchise/market.mts");
      const prior = structuredClone(l.world.stats[rights.id]);
      sign(l, rights, l.user, { salary: l.config.minimum, years: 3 });
      assert.equal(rights.status, "minors");
      l.date = "2027-03-28";
      playWorld(l);
      assert.deepEqual(l.world.stats[rights.id], prior);
      await run(`await new Promise((resolve,reject)=>{
      const req=indexedDB.open("project-chayka",1);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").put(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
      await load();
      await run('await press("Continue")');
    }
    const result = await run(
      `const inp=document.querySelector('input[aria-label="Find a player or team"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(inp,${JSON.stringify(p.name)});inp.dispatchEvent(new Event("input",{bubbles:true}));const target=()=>[...document.querySelectorAll(".quick section button")].find(b=>b.querySelector("strong")?.textContent===${JSON.stringify(p.name)});await until(()=>target());target().click();await until(()=>document.querySelector("main")?.innerText.includes(${JSON.stringify(p.name)})&&document.querySelector("[data-world-progress]"));const box=document.querySelector("[data-world-progress]");await wait(500);return box.innerText`,
    );
    assert.ok(result.includes("Production trend"), label);
    if (label === "goalie")
      assert.ok(result.includes("Not enough evidence") && result.includes("SV%"), result);
    else
      assert.ok(
        result.includes("2025/26") && result.includes("2026/27") && result.includes("vs peers"),
        result,
      );
    if (label === "assigned") {
      assert.equal(await run('return !!document.querySelector("main [data-affiliation]")'), false);
      await run('await press("Statistics");await wait(300)');
    } else if (label !== "prospect") {
      const clubs = await run('return document.querySelector("main [data-affiliation]").innerText');
      assert.ok(
        clubs.includes("Rights belong to") &&
          clubs.includes(label === "goalie" ? teams[7] : teams[0]),
        clubs,
      );
    }
    await snap(label);
    if (label === "unsigned") {
      await run(
        `await press("Statistics");await until(()=>document.querySelector(".fx-devbox")&&document.querySelector("[data-world-progress]"));await wait(280)`,
      );
      assert.ok(
        await run(
          `return document.querySelector("[data-world-progress]").innerText.includes("vs peers")`,
        ),
      );
      await snap("unsigned-stats");
    }
    console.log(label, "checked");
  }
  assert.deepEqual(errors, []);
  console.log("Local leagues, reopen and world player profiles verified");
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
