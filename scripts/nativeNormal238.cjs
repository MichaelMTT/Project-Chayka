const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "chayka-ui238-"));
app.setPath("userData", dir);
app.disableHardwareAcceleration();
app.on("window-all-closed", () => {});
const root = process.cwd();
const file = path.resolve(root, "trials/normal238/franchise.html");
const src = path.resolve(root, "src/renderer/sim/franchise");
const { createLeague, defaultConfig } = require(path.join(src, "create.mts"));
const { checkLeague } = require(path.join(src, "storage.mts"));
const { advance, userGame } = require(path.join(src, "season.mts"));
const { liveEngine } = require(path.resolve(src, "../engine/liveEngine.mts"));
const { digest } = require(path.resolve(src, "../engine/digest.mts"));
app
  .whenReady()
  .then(async () => {
    for (const width of [1024, 1920])
      for (const bench of [false, true]) {
        const seed = (bench ? 20406 : 20405) + width;
        const league = (
          await advance(
            createLeague({ ...defaultConfig(), seed, clubs: 32, playoffClubs: 16, games: 84 }),
            liveEngine,
            "game",
          )
        ).league;
        league.previewEngine = {
          id: "blue-line-live",
          version: "0.36.0-lab.draw204-9c1b65ecd851b8d9",
        };
        const game = userGame(league);
        assert.ok(game);
        // Controlled fictional first line. Keep the legal dressed roster intact.
        const club = league.clubs.find((c) => c.id === league.user);
        club.lines = require(path.join(src, "lines.mts")).repairLines(league, club).lines;
        const first = club.lines.forwards[0];
        const [w, c] = first.map((id) => league.players[id]);
        assert.ok(!w.real && !c.real);
        w.position = "LW";
        w.alternate = "C";
        w.ratings.faceoffs = 95;
        c.position = "C";
        c.ratings.faceoffs = 35;
        [first[0], first[1]] = [first[1], first[0]];
        const win = new BrowserWindow({
          show: false,
          width,
          height: width === 1024 ? 768 : 1080,
          useContentSize: true,
          webPreferences: {
            partition: "persist:qa-" + seed,
            backgroundThrottling: false,
            offscreen: true,
          },
        });
        const wc = win.webContents;
        const run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
        async function load() {
          await win.loadFile(file);
          await run(`
 window.wait=ms=>new Promise(ok=>setTimeout(ok,ms));
 window.until=async(f,k)=>{for(let j=0;j<150;j++){if(f())return f();await wait(50)}throw Error(k+" "+document.body.innerText.slice(-470))};
 window.btn=t=>[...document.querySelectorAll("button")].find(x=>x.offsetParent&&x.textContent.trim()===t&&!x.disabled);
 window.press=async t=>{const b=await until(()=>btn(t),t);b.scrollIntoView({block:"center"});b.click();await wait(120)};
 await until(()=>window.ordersQA&&document.body.innerText.length>60,"load");
 `);
        }
        await load();
        await run(
          `await new Promise((ok,fail)=>{const q=indexedDB.open("project-chayka",1);q.onsuccess=()=>{const t=q.result.transaction("careers","readwrite");t.objectStore("careers").put(${JSON.stringify(checkLeague(league))});t.oncomplete=ok;t.onabort=fail}})`,
        );
        await load();
        const result = await run(`
await press("Continue");
const {get,watchGame,finishGame,loadGame}=ordersQA;
await until(()=>get().league,"league");
if(get().league.config.seed!==${seed})throw Error("wrong career");
await watchGame(get().league.schedule.find(g=>g.id===${JSON.stringify(game.id)}));
const {match:m,side,game}=await until(()=>get().open,"open");
if(m.engine.version!==get().league.previewEngine.version || "lab" in m.setup)throw Error("live selection");
const i=side==="home"?0:1;
m.autoReplay=false;m.whistles=false;m.mode="Full match";m.speed=1;m.play(false);
async function to(s){
 for(let n=0;n<3000;n++){
   if(m.front.clock>0&&m.front.clock<=1200-s){m.play(false);await wait(120);return}
   m.play(true);m.tick(.1);m.play(false);
   if(n%20===0)await wait(3);
 }
 throw Error("clock "+JSON.stringify(m.front));
}
const bench=${bench};
await to(bench?4:6);
const face=m.tape.events.find(e=>e.type==="faceoff");
if(!face || ![face.player,face.other].includes(${JSON.stringify(w.id)}))throw Error("alternate did not take opening draw "+JSON.stringify(face));
if(bench){
 const s=await until(()=>[...document.querySelectorAll("select")].find(s=>s.offsetParent&&s.querySelector('option[value="forwards-1"]')),"next");
 s.value="forwards-1";s.dispatchEvent(new Event("change",{bubbles:true}));
}else{await press("Coach");await press("Goalie");await press("Pull the goalie")}
await until(()=>m.log.length===1,"first");
await to(bench?69:11);
if(!bench&&!m.state().netEmpty[i])throw Error("Goalie did not leave");
if(bench){await press("Coach");await press("Goalie");await press("Call timeout")}
else await press("Put the goalie back");
await until(()=>m.log.length===2,"second");
await to(bench?74:15);
if(!bench&&m.state().netEmpty[i])throw Error("Goalie did not return");
if(!bench)await until(()=>btn("Pull the goalie"),"restored");
await m.advanceTo("end");
const effects=m.receipts.map(r=>m.effect(r));
if(effects.some(e=>!e||e==="replaced"))throw Error("effect "+JSON.stringify(effects));
const log=m.log;
const receipt=m.receipts.map(r=>[r.clock,r.status]);
await finishGame();
const record=await loadGame(get().league.id,game.id);
if(!record||JSON.stringify(record.log)!==JSON.stringify(log))throw Error("tape "+get().error);
if(!record.binding||!record.setup.lab?.startsWith("lab-gzip1:"))throw Error("missing private envelope");
return {log,receipt,effects,digest:record.digest,score:m.report.score};
`);
        await load();
        const again = await run(`
await press("Continue");await until(()=>ordersQA.get().league,"league");
await press("Stats");
await press("Game analysis");
await press("Watch the game");
const m=await until(()=>ordersQA.get().open?.match,"replay open");
if(m.engine.version!==${JSON.stringify(league.previewEngine.version)} || "lab" in m.setup)throw Error("mismatched or exposed preview");
let error="";
try{await m.send("home",{type:"timeout"})}catch(e){error=e.message}
if(!error.includes("recording"))throw Error("writable archive");
await m.advanceTo("end");return m.report;
`);
        assert.equal(digest(again), result.digest);
        const draw = again.events.find((e) => e.type === "faceoff");
        assert.ok([draw.player, draw.other].includes(w.id));
        console.log(width, bench, JSON.stringify(result));
        await load();
        const test =
          await run(`await press("Continue");const {get,moveOn,reopen,loadGame}=ordersQA;await until(()=>get().league,"career");
const prev=get().league;
const next=prev.schedule.find(g=>!g.result&&(g.home===prev.user||g.away===prev.user)&&g.date>prev.date);
for(let n=0;n<12&&!get().league.schedule.find(g=>g.id===next.id).result;n++){
 await moveOn("day");if(get().error)throw Error(get().error);
}
const rec=await loadGame(prev.id,next.id);
if(!rec?.binding||!rec.setup.lab?.startsWith("lab-gzip1:"))throw Error("worker archive missing "+get().league.date+" "+next.date);
const played=await reopen(next.id);
await played.advanceTo("end");
return {report:played.report,expected:rec.digest};`);
        assert.equal(digest(test.report), test.expected);
        console.log("worker replay", width, bench, test.expected);
        win.destroy();
      }
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
