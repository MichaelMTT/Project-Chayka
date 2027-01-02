// After build:game, run electron tests/electron/marketVisibility.cjs.
const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  assert = require("node:assert/strict");
const root = process.cwd();
const f = (n) => require(path.join(root, "src", "renderer", "sim", "franchise", n + ".mts"));
const { createLeague, defaultConfig } = f("create");
const { overall } = f("core");
const { ahlQuote } = f("market");
const { viewerKnowledge } = f("viewerKnowledge");
const { checkLeague } = f("storage");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-mixed-probe-"));
console.log("QA", dir);
app.disableHardwareAcceleration();
app.on("window-all-closed", () => {});
app.setPath("userData", dir);
const bootstrap = `
 window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.until=async (f,label)=>{for(let i=0;i<160;i++){const v=f();if(v)return v;await wait(50)}throw Error(label+" / "+document.body.innerText.slice(0,1300))};
 window.button=(text,root=document)=>[...root.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===text&&!b.disabled);
 window.press=async (text,root)=>{(await until(()=>button(text,root),text)).click();await wait(100)};
`;
app
  .whenReady()
  .then(async () => {
    const { agentFor } = f("agents");
    const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 26 });
    const players = Object.values(l.players);
    const agent = (p) => agentFor(l, p).name;
    const p = players.find(
      (q) =>
        q.status === "pool" &&
        players.some((a) => a.status === "club" && a.clubId === l.user && agent(q) === agent(a)),
    );
    const visible = players.find(
      (q) => q.status === "club" && q.clubId === l.user && agent(q) === agent(p),
    );
    Object.assign(p, {
      status: "rights",
      clubId: l.user,
      drafted: { year: l.season, round: 2, overall: 9, clubId: l.user },
    });
    const free = players.find(
      (q) => ahlQuote(l, q) && q.position !== "G" && viewerKnowledge(l, q)?.label === "?",
    );
    const observed = [];
    for (const [i, n] of [40, 98, 98].entries()) {
      const s = structuredClone(l),
        q = s.players[p.id];
      for (const key of Object.keys(q.ratings)) q.ratings[key] = n;
      q.potential = 99;
      s.scouting.drafted = { [p.id]: [s.date, 71, 84, "Low"] };
      const candidate = s.players[free.id];
      for (const key of Object.keys(candidate.ratings)) candidate.ratings[key] = i ? 59 : 49;
      candidate.potential = 62;
      assert.equal(ahlQuote(s, candidate), 80000);
      assert.equal(viewerKnowledge(s, candidate).label, "?");
      if (i === 2) {
        s.scouting.knowledge[p.id] = 100;
        s.scouting.views ??= {};
        s.scouting.views[p.id] = { former: [s.date, s.date, 68, 83, 0, 4, 95, 100] };
      }
      const label = viewerKnowledge(s, q).label;
      assert.equal(label, i === 2 ? "~68" : "?");
      const win = new BrowserWindow({
        width: 1440,
        height: 900,
        useContentSize: true,
        show: false,
        webPreferences: { backgroundThrottling: false, offscreen: true, partition: "qa-" + i },
      });
      const wc = win.webContents,
        run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
      async function load() {
        await win.loadFile(
          process.argv.includes("--span")
            ? path.join(root, "trials", "career238", "franchise.html")
            : path.join(root, "dist", "franchise", "franchise.html"),
        );
        await run(bootstrap);
        await run(
          'await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"),"career screen")',
        );
      }
      await load();
      await run(`await new Promise((resolve,reject)=>{const req=indexedDB.open("project-chayka",1);req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(checkLeague(JSON.parse(JSON.stringify(s))))});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
      await load();

      const result =
        await run(`await press("Continue");await press("Contracts & Cap");await press("Agents");await press(${JSON.stringify(agent(p))});
      const list=()=>[...document.querySelectorAll(".fx-mocknotes .fx-close button")].map(b=>b.innerText);
      const order=list();

      await press("Roster");await press("Development");
      const playerRow=()=>[...document.querySelectorAll(".fx-sheet tr[data-row]")].find(r=>r.dataset.row===${JSON.stringify(p.id)});
      const read=(row,key)=>row.querySelector('[data-col="'+key+'"]').textContent.trim();
      const signed=read(document.querySelector('tr[data-row="'+${JSON.stringify(visible.id)}+'"]'),"ovr");
      const current=playerRow().innerText, estimate=read(playerRow(),"ovr");
      const room=[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Room to grow"))?.textContent;
      const show=[...document.querySelectorAll("select")].find(s=>s.querySelector("option[value=History]"));
      show.value="History";show.dispatchEvent(new Event("change",{bubbles:true}));await wait(200);
      const history=playerRow().innerText, prior=read(playerRow(),"ovr"), draft=read(playerRow(),"draft");
      await press("Players");await press("AHL");await press("AHL contracts (0)");
      const select = await until(()=>document.querySelector('[aria-label="AHL candidate"]'),"candidates");
      return {order,current,history,estimate,prior,draft,room,signed,options:[...select.options].map(o=>[o.value,o.textContent])}`);
      assert(result.order.includes(p.name) && result.order.includes(visible.name));
      const option = result.options.find(([id]) => id === free.id);
      assert(option);
      assert.equal(result.estimate, label);
      assert.equal(result.prior, label);
      assert.match(result.draft, /71.84/);
      assert.equal(result.signed, String(overall(visible)));
      assert.match(option[1], /Est\. OVR \?/);
      console.log(
        "Signed and unsigned",
        result.signed,
        result.estimate,
        result.prior,
        result.draft,
      );
      observed.push(result);
      win.destroy();
    }
    assert.deepEqual(observed[0], observed[1]);

    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
