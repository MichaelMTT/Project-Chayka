// Plays through the built game in its own window: start a career, sign, simulate, reload, continue.
// Run by "electron . --smoke" and by the packaged app with --smoke. Uses a new, empty data folder.
const { app, nativeImage } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");

const helpers = `
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.button = (t) => {
    const buttons = [...document.querySelectorAll("button")].filter(b => b.offsetParent && !b.disabled);
    return buttons.find(b => b.textContent.trim() === t || b.getAttribute("aria-label") === t) || buttons.find(b => b.textContent.trim().startsWith(t));
  };
  window.until = async (what, test, ms = 60000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(50)) { const v = test(); if (v) return v; }
    throw Error("Timed out: " + what);
  };
  window.press = async (t) => { (await until("button " + t, () => button(t), 15000)).click(); await wait(80); };
  window.head = () => document.querySelector(".club-wire")?.innerText.replace(/\\s+/g, " ") + " " + document.querySelector("time")?.dateTime;
  true`;
/** A folder of pictures made here, with invented clubs, to try the art folder with. */
module.exports.makeArt = (data) => {
  const folder = path.join(data, "Test art");
  fs.mkdirSync(path.join(folder, "data"), { recursive: true });
  const dot = nativeImage.createFromBitmap(Buffer.alloc(64 * 64 * 4, 200), {
    width: 64,
    height: 64,
  });
  fs.writeFileSync(path.join(folder, "dot é.png"), dot.toPNG());
  const rows = Array.from({ length: 32 }, (_, i) =>
    ["Test", "Club " + i, "T" + i, "#204060", "#80c0f0", "Group " + (i >> 3), "dot é.png"].join(),
  );
  fs.writeFileSync(
    path.join(folder, "data/clubs.csv"),
    ["city,nickname,short,field,trim,division,logo_file", ...rows].join("\n"),
  );
  fs.writeFileSync(path.join(data, "art.json"), JSON.stringify({ folder }));
};
module.exports.play = async (win) => {
  const run = (code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`);
  const errors = [];
  win.webContents.on("console-message", (e) => e.level === "error" && errors.push(e.message));
  const out = { version: app.getVersion(), electron: process.versions.electron, steps: [] };
  const step = async (name, code) => {
    const at = Date.now();
    out.steps.push({ name, result: await run(code), ms: Date.now() - at });
  };
  await run(helpers);
  if (app.isPackaged && require("../../package.json").chaykaPrivate === true) {
    await run(
      'await until("private start", () => !!button("New career")); if (button("Connect GitHub for updates")) throw Error("Updater active in private runtime")',
    );
  } else if (app.isPackaged)
    await run('await until("offline beta sign-in", () => !!button("Connect GitHub for updates"))');
  await step(
    "art folder",
    `await press("New career"); await until("a logo", () => document.querySelector(".fx-pickclub img")?.naturalWidth);
     if (!document.querySelector(".fx-pickclub").innerText.includes("Club 31")) throw Error("The folder's clubs are missing");
     const outside = new Image(); outside.src = "chayka-art://folder/..%2Fart.json"; await outside.decode().then(() => { throw Error("A file outside was read") }, () => 0);
     await press("Back"); return "ok"`,
  );
  await step(
    "new career",
    `await press("Create GM");
     await until("GM editor", () => document.querySelector(".ce-stage"));
     await press("Head"); await press("Head 3");
     await press("Identity");
     const name = document.querySelector(".ce-form input");
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(name, "Morgan Test");
     name.dispatchEvent(new Event("input",{bubbles:true}));
     await press("Head"); await press("Head 1");
     if(document.querySelector(".ce-plate strong").textContent !== "Morgan Test")throw Error("Custom name lost");
     await press("Save GM"); await press("New career"); await press("Next");
     if(document.querySelector(".db-leagues")) await press("Next");
     const defaults = ["Salary cap","Cap floor"].map(label=>document.querySelector('input[aria-label="'+label+'"]').value);
     const limit = async (label, amount, side) => {
       const field = document.querySelector('input[aria-label="' + label + '"]').parentElement;
       const preset = field.querySelector('select');
       preset.value = String(amount);
       preset.dispatchEvent(new Event("change",{bubbles:true}));
       await wait(50);
       if (!field.querySelectorAll("button")[side].disabled || field.querySelector("input").getAttribute("aria-invalid")) throw Error("Invalid step at " + label + " " + amount);
     };
     await limit("Salary cap",400000000,1); await limit("Cap floor",400000000,1);
     await limit("Cap floor",0,0); await limit("Salary cap",20000000,0);
     for(const [i,label] of ["Salary cap","Cap floor"].entries()){
       const el=document.querySelector('input[aria-label="'+label+'"]');
       Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,defaults[i]);
       el.dispatchEvent(new Event("input",{bubbles:true})); await wait(60);
     }
     await press("Start career"); await until("home", head); return head()`,
  );
  // At 125% a 1024-pixel window gives the toolbar only 819 CSS pixels.
  const initialSize = win.getContentSize(),
    initialZoom = win.webContents.getZoomFactor();
  try {
    win.setContentSize(1024, 768);
    win.webContents.setZoomFactor(1.25);
    await win.webContents.capturePage();
    await step(
      "zoomed calendar actions",
      `
     await until("zoomed layout",()=>Math.abs(innerWidth-819)<=1,5000);
     const bar=document.querySelector(".toolbar"),primary=bar.querySelector(".fx-advance .primary"),menu=bar.querySelector('select[aria-label="Advance the calendar"]');
     for(const action of [primary,menu]){
       const r=action.getBoundingClientRect();
       if(!r.width || r.left<0 || r.right>innerWidth+1 || action.scrollWidth>action.clientWidth+1 ||
          !action.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
         throw Error("Calendar action is clipped or covered");
       action.focus();
       if(document.activeElement!==action)throw Error("Cannot focus calendar action");
     }
     menu.blur();
     return innerWidth`,
    );
  } finally {
    win.webContents.setZoomFactor(initialZoom);
    win.setContentSize(...initialSize);
    await win.webContents.capturePage();
  }
  await step(
    "team and schedule navigation",
    `const visit=async (selector, destination) => {
       const trigger = document.querySelector(selector);
       trigger.focus(); trigger.click(); await wait(200);
       if(!document.querySelector('nav button[aria-current="page"][aria-label="'+destination+'"]')) throw Error("Wrong destination from " + selector);
       document.querySelector(".fx-history").click();await wait(180);
       await until("Back focus from "+selector,()=>document.activeElement===trigger,5000);
     };
     await visit(".club-wire","League");await visit(".crumb","Schedule");
     await press("League");
     const sheet=()=>document.querySelector(".fx-sheet");
     const team=()=>sheet().querySelectorAll("tbody tr button.fx-name")[9];
     sheet().querySelectorAll("th button")[1].click(); await wait(100);
     const order=()=>[...sheet().querySelectorAll("tbody tr")].map(r=>r.dataset.row).join("|");
     const original=order();
     team().focus(); const top=sheet().scrollTop;team().click();await wait(180);
     if(!document.querySelector('main [role=tab][aria-selected=true]')?.textContent.includes("Teams"))throw Error("Standings did not open Teams");
     document.querySelector(".fx-history").click();await wait(180);
     await until("standings focus",()=>team()===document.activeElement,5000); if(order()!==original||sheet().scrollTop!==top) throw Error("Back lost standings state");
     await press("Home");return "ok"`,
  );
  await step(
    "every page opens",
    `const seen = [];
     for (const p of ["Inbox","Social","Schedule","Roster","Lines & Systems","Contracts & Cap","Trades","Free Agents & Waivers","Scouting & Draft","League","Stats","Staff & Ownership","Settings","Home"]) {
       await press(p); seen.push((await until(p, () => document.querySelector("h1")?.textContent, 5000)));
     }
     return seen`,
  );
  await step(
    "every page fits the window",
    `const seen = [];
     for (const p of ["Inbox","Social","Schedule","Roster","Lines & Systems","Contracts & Cap","Trades","Free Agents & Waivers","Scouting & Draft","League","Stats","Staff & Ownership","Settings","Home"]) {
       await press(p); await wait(250);
       const over = Math.max(...[document.scrollingElement, document.querySelector("main")].map((x) => x.scrollHeight - x.clientHeight));
       if (over > 2) throw Error(p + " is " + over + " pixels taller than the window");
       seen.push(p);
     }
     await press("Home");
     return seen.length`,
  );
  await step(
    "payroll planner",
    `await press("Contracts"); await press("Roster planner");
     const outlook = document.querySelector("main .fx-panel");
     const rows = outlook.querySelectorAll(".fx-list li");
     if(rows.length !== 5) throw Error("Missing payroll seasons");
     const choice = outlook.querySelector("select");
     const before = rows[4].textContent;
     choice.value = "High"; choice.dispatchEvent(new Event("change",{bubbles:true}));
     await until("high cap scenario", () => rows[4].textContent !== before, 5000);
     rows[4].querySelector("button").click();
     await until("selected season", () => rows[4].querySelector("button").getAttribute("aria-pressed") === "true", 5000);
     const page = document.querySelector("main");
     if(page.scrollWidth > page.clientWidth + 2 || page.scrollHeight > page.clientHeight + 2) throw Error("Payroll planner overflows");
     await press("Current payroll"); await press("Home"); return "ok"`,
  );
  await step(
    "filter the roster and trade partners",
    `await press("Roster"); await press("Players");
     const menu = () => [...document.querySelectorAll("main select")].filter(s=>s.querySelector('option[value="LW"]'));
     const choose = async (s,v) => {s.value=v;s.dispatchEvent(new Event("change",{bubbles:true}));await wait(65)};
     const positions=()=>{const t=document.querySelector("main table");if(!t)return [];
       const index=[...t.querySelectorAll("thead th")].findIndex(h=>h.textContent.includes("Pos"));
       return [...t.querySelectorAll("tbody tr")].map(tr=>tr.cells[index].textContent.split("/"))};
     const before=positions();
     if(!before.length)throw Error("No skaters");
     for(const [v,allowed] of Object.entries({C:["C"],LW:["LW"],RW:["RW"],W:["LW","RW"],D:["LD","RD"],LD:["LD"],RD:["RD"]})){
       await choose(menu()[0],v);
       const matches=row=>row.some(p=>allowed.includes(p));
       if(positions().length!==before.filter(matches).length || !positions().every(matches))throw Error("Roster filter "+v);
     }
     await choose(menu()[0],"");await press("Goalies");
     if(!positions().length||positions().some(row=>row[0]!=="G")) throw Error("Goalies");
     await press("Skaters");
     if(positions().length!==before.length) throw Error("Reset positions");
     await press("Trades"); await press("Build trade");
     const assets=()=>document.querySelectorAll(".fx-assets");
     const compare=assets()[1].querySelector(".trade-fit");
     compare.focus();compare.click();await wait(120);
     if (!document.querySelector(".trade-player-info[open]"))throw Error("Missing system fit review");
     document.querySelector(".trade-player-info button").click();await wait(120);
     if(document.activeElement!==compare||assets()[1].querySelector(":checked"))throw Error("Review changed the offer or lost focus");
     assets()[0].querySelector("input").click();await wait(90);
     await choose(menu()[0],"D");await choose(menu()[1],"G");
     const goalies=[...assets()[1].querySelectorAll(".trade-piece")];
     if(menu()[0].value!=="D"||!assets()[0].querySelector(":checked")||menu()[1].value!=="G"||!goalies.length||
       goalies.some(row=>!row.querySelector('input[type="checkbox"]')||
         !row.querySelector(".trade-piece-facts > small")?.textContent.startsWith("G ")))throw Error("Trading filters");
     await choose(menu()[0],"");await choose(menu()[1],"");await press("Clear");await press("Home");return "ok"`,
  );
  await step(
    "the affiliate has the same pages",
    `const team=()=>document.querySelector(".club-wire strong").textContent, club=team();
     const level=async n=>{document.querySelectorAll(".fx-level button")[n].click();await wait(250)};
     const spots=()=>[...document.querySelectorAll(".le-spot")];
     const lineup=()=>spots().map(el=>el.closest(".lineup-card").innerText).join("|");
     const tactic=()=>document.querySelector(".mx-tactics select");
     await press("Lines & Systems");await press("Systems");const nhlTactic=tactic().value;
     await press("Lines");const nhlLines=lineup();
     const checkLock=async label=>{
       spots()[1].click();await wait(100);
       await press(label);
       if(document.activeElement!==spots()[1])throw Error("Lock did not return focus to the centre");
     };
     await press("Lineup presets");await press("Spread Out Lines");
     const preview=document.querySelector(".lineup-presets[open]");
     if(!preview?.querySelector("tbody")||!preview.innerText.includes("Apply Spread Out Lines"))throw Error("Missing lineup review");
     await press("Cancel");
     if(lineup()!==nhlLines||document.activeElement.textContent!=="Lineup presets")throw Error("Closing a preview changed lines or lost focus");
     await checkLock("Lock");
     if(!spots()[1].closest(".lineup-card").hasAttribute("data-locked"))throw Error("NHL slot not locked");
     await level(1);
     if(spots().some(s=>s.closest(".lineup-card").hasAttribute("data-locked")))throw Error("NHL lock leaked into the AHL");
     await level(0);await checkLock("Unlock");
     if(lineup()!==nhlLines)throw Error("Unlock changed the lineup");
     await level(1); const farm=team();
     if(farm===club)throw Error("The switch did not change the club");
     for(const [page,tabs] of [["Home",[]],["Schedule",[]],["Roster",["Players","Development","Injuries"]],
       ["Lines & Systems",["Lines","Ice time","Systems","Player instructions"]],
       ["League",["Standings","Playoffs","Awards","Teams","History"]],
       ["Stats",["Leaders","Skaters","Goalies","Player impact","Teams","Game analysis"]]]){
       await press(page);
       for(const tab of tabs)await press(tab);
       if(team()!==farm||!document.querySelector("main.work"))throw Error(page+" lost the affiliate");
     }
     await press("Lines & Systems");await press("Lines");
     if(document.querySelectorAll(".le-spot").length<20)throw Error("Missing affiliate slots");
     const farmLines=lineup();
     spots()[0].click();await wait(90);spots()[3].click();await wait(250);
     const saved=()=>document.querySelector('.coaching-lineup-tools [aria-pressed]').getAttribute("aria-pressed");
     if(saved()!=="false"||lineup()===farmLines)throw Error("Affiliate lines were not saved");
     await level(0);
     if(!nhlLines||lineup()!==nhlLines)throw Error("Affiliate lines changed the NHL club");
     await level(1);await press("Best lines");
     if(saved()!=="true")throw Error("Best lines");
     await press("Systems");
     const other=[...tactic().options].find(o=>o.value!==nhlTactic).value;
     tactic().value=other;tactic().dispatchEvent(new Event("change",{bubbles:true}));await wait(150);
     await level(0);if(tactic().value!==nhlTactic)throw Error("Affiliate tactics changed the NHL club");
     await level(1);if(tactic().value!==other)throw Error("Affiliate tactics were lost");
     await level(0);await press("Home");
     if(team()!==club)throw Error("The NHL club did not come back");return "ok"`,
  );
  await step(
    "hold a player and build a large trade",
    `await press("Lines & Systems"); await press("Lines");
     const hero = () => document.querySelector(".fx-spot-hero")?.innerText;
     const hover = el => el.dispatchEvent(new MouseEvent("mouseover", {bubbles:true}));
     const slots=()=>[...document.querySelectorAll(".le-spot")];
     const bounds=()=>slots().map(el=>{const r=el.getBoundingClientRect();return [r.left,r.top,r.width,r.height]});
     const before=bounds();
     const stable=()=>bounds().every((rect,i)=>rect.every((v,j)=>Math.abs(v-before[i][j])<1));
     hover(slots()[1]); await wait(140);
     if(!stable())throw Error("Hover moved the lines");
     slots()[0].click(); await wait(180);
     if(!stable())throw Error("Choosing a player resized the lines");
     const held = hero();
     hover(document.querySelectorAll(".le-spot")[3]); await wait(140);
     if (!held || held !== hero()) throw Error("Hover changed the player being moved");
     if(!stable())throw Error("The selected line moved");
     await press("Cancel");
     for(const [tab,count,choices] of [["Penalty kill",8,4],["Power play",10,3]]){
       await press(tab);
       const system=document.querySelector(".unit-settings select");
       if(!system||system.options.length!==choices||document.querySelectorAll(".unit-ice > canvas").length!==2||document.querySelectorAll(".unit-face :is(canvas, img)").length!==count)throw Error(tab+" units missing");
       const people=()=>slots().map(b=>b.ariaLabel).join("|"), original=people();
       const order=Array.from(system.options,o=>o.value), first=system.value, shapes=new Set();
       for(const value of [...order.filter(v=>v!==first),first]){
         system.value=value;system.dispatchEvent(new Event("change",{bubbles:true}));await wait(90);
         if(slots().length!==count||people()!==original||slots().some(b=>!b.ariaLabel||!b.closest(".unit-skater")?.querySelector("button.unit-surname")?.textContent||!b.parentElement.style.top||!b.parentElement.style.left))
           throw Error(tab+" lost a skater on "+value);
         shapes.add(slots().map(b=>b.parentElement.style.left+","+b.parentElement.style.top).join("|"));
       }
       if(shapes.size!==choices)throw Error(tab+" failed to reposition skaters");
       slots()[0].click();await wait(100);await press("Cancel");
       if(document.activeElement!==slots()[0]||people()!==original)throw Error(tab+" lost focus or changed on cancel");
       await press("List view");
       if(people()!==original)throw Error(tab+" list differs from rink");
       if(count===8)await press("Rink view");
     }
     if(slots().length!==10||slots().some(el=>{const name=el.closest(".lineup-card")?.querySelector("button.lineup-player-name");return !name||name.scrollWidth>name.clientWidth+1||name.scrollHeight>name.clientHeight+1}))throw Error("Power play names do not fit");
     const units=()=>slots().map(el=>el.closest(".lineup-card").querySelector(".lineup-player-name").textContent);
     const names=units();slots()[0].click();await wait(80);slots()[5].click();await wait(170);
     if(units()[0]!==names[5]||units()[5]!==names[0])throw Error("Power-play point swap did not cross units");
     slots()[0].click();await wait(80);slots()[5].click();await wait(170);
     if(units().join("|")!==names.join("|"))throw Error("Power-play swap not reversible");
     await press("Even strength");
     await press("Trades");
     for (let side of [0,1]) for (let j of [0,1,2,3,-1,-2,-3,-4]) {
       [...document.querySelectorAll(".fx-assets")[side].querySelectorAll("input")].at(j).click();
       await wait(40);
     }
     const selected = hero();
     hover(document.querySelectorAll(".fx-assets label")[6]); await wait(200);
     if (!selected || selected !== hero()) throw Error("Hover replaced the selected player");
     const verdict = document.querySelector(".fx-verdict");
     verdict.scrollTop = verdict.scrollHeight;
     const actions = document.querySelector(".fx-trade-actions");
     if (document.querySelectorAll(".fx-term").length !== 16 ||
         actions.getBoundingClientRect().bottom > innerHeight ||
         actions.getBoundingClientRect().top < verdict.getBoundingClientRect().bottom - 1 ||
         [actions,verdict,...document.querySelectorAll(".fx-assets")].some(x => x.scrollWidth > x.clientWidth + 2))
       throw Error("A large proposal does not fit");
     await press("Clear"); await press("Home"); return "ok"`,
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
  await step(
    "manual save",
    `await press("Save"); await until("saved", () => document.body.innerText.includes("Career saved."), 5000); return head()`,
  );
  await win.loadURL(win.webContents.getURL());
  await run(helpers);
  await step(
    "reload and continue",
    `await until("GM profile saved", () => document.body.innerText.includes("Morgan Test"));
     await press("Continue"); await until("home", head);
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
