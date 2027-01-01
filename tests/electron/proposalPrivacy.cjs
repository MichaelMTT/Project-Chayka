// After build:game, run Electron against two disposable careers with identical public records.
const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  assert = require("node:assert/strict");
const root = process.cwd();
const f = (n) => require(path.join(root, "src", "renderer", "sim", "franchise", n + ".mts"));
const { createLeague, defaultConfig } = f("create");
const { judge, release, pickLabel } = f("market");
const { ageOf } = f("core");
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
 window.fill=(input,text)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,text);input.dispatchEvent(new Event("input",{bubbles:true}));};
`;
app
  .whenReady()
  .then(async () => {
    const l = createLeague({
      ...defaultConfig(),
      seed: 77,
      clubs: 32,
      nhlRules: true,
      clubIdentity: true,
      floor: 0,
      cap: 175000000,
    });
    l.date = "2027-01-10";
    l.phase = "Regular season";
    const p = Object.values(l.players).find(
      (p) =>
        p.clubId &&
        p.clubId !== l.user &&
        p.status === "club" &&
        p.position === "C" &&
        ageOf(l, p) >= 25 &&
        ageOf(l, p) <= 29 &&
        !p.contract.clause,
    );
    const outgoing = Object.values(l.players).find(
      (p) => p.clubId === l.user && p.status === "club" && p.position === "C" && !p.contract.clause,
    );
    release(outgoing);
    l.stats[p.id] = {
      season: l.season,
      playoffs: false,
      clubId: p.clubId,
      gp: 24,
      toi: 24 * 16 * 60,
      g: 6,
      a: 10,
      sa: 0,
      ga: 0,
    };
    const pick = l.picks.find(
      (k) => k.owner === l.user && k.year === l.season + 1 && k.round === 7,
    );
    const d = { clubs: [l.user, p.clubId], players: [[], [p.id]], picks: [[pick.id], []] };
    const meta = { name: p.name, id: p.id, pick: pickLabel(l, pick) };
    const variants = [55, 96];
    const observed = [];
    for (const [i, n] of variants.entries()) {
      const s = structuredClone(l);
      const q = s.players[p.id];
      for (const k of Object.keys(q.ratings)) q.ratings[k] = n;
      q.potential = n;
      s.scouting.views = {
        [p.id]: {
          ["pro:" + s.user]: ["2027-01-09", "2027-01-09", n, n, 0, 1, 90, (100 * 24) / 34],
        },
      };

      const expected = judge(s, d);
      assert.deepEqual(expected.problems, []);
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
        await win.loadFile(path.join(root, "dist", "franchise", "franchise.html"));
        await run(bootstrap);
        await run(
          'await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"),"career screen")',
        );
      }
      await load();
      await run(`await new Promise((resolve,reject)=>{const req=indexedDB.open("project-chayka",1);req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(checkLeague(JSON.parse(JSON.stringify(s))))});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
      await load();
      const legacy = await run(
        `await press("Continue");await press("Trades");await press("Pro scouting");const find=await until(()=>document.querySelector('[aria-label="Find a pro"]'),"pro search");fill(find,${JSON.stringify(meta.name)});return await until(()=>{const e=document.querySelector('[aria-label="Pro report"] [aria-live="polite"]');return e?.innerText.includes('Older report')&&e.innerText;},"legacy report");`,
      );
      assert.match(legacy, /Projected peak\s+Unknown/);
      assert.match(legacy, /Estimated cost\s+Too uncertain/);
      await load();
      const chosen =
        await run(`await press("Continue");const search=await until(()=>document.querySelector('.quick [aria-label="Find a player or team"]'),"career search");
 fill(search,${JSON.stringify(meta.name)});
 const hit=await until(()=>[...document.querySelectorAll(".quick section button")].find(e=>e.querySelector("strong")?.textContent===${JSON.stringify(meta.name)}),"target search result");
 const label=hit.innerText;
 hit.click();
 await press("Propose a trade");
 const table=await until(()=>document.querySelector(".fx-trade"),"trade desk");
 const home=table.querySelector("section.trade-team");
 const check=await until(()=>[...home.querySelectorAll("label")].find(e=>e.innerText.trim()===${JSON.stringify(meta.pick)}&&e.querySelector("input[type=checkbox]:not(:disabled)")),"exact seventh pick");
 check.querySelector("input").click();
 await wait(150);
 const terms=document.querySelector(".fx-terms").innerText;
 const before=document.querySelector(".fx-interest").innerText;
 const caps=document.querySelector(".fx-caps").innerText;
 await press("Ask what they want");
 const ask=document.querySelector(".fx-verdict").querySelector("p[role=status]")?.innerText;
 return {label,terms,before,caps,ask};`);
      console.log("Variant", i, JSON.stringify(chosen));
      assert.ok(chosen.terms.includes(meta.name) && chosen.terms.includes(meta.pick));
      const confirmText = await run(
        `await press("Review trade");await until(()=>button("Submit offer"),"submit");const text=document.body.innerText.split("Submit this offer").at(-1);await press("Cancel");await press("Ask what they want");return text;`,
      );
      chosen.legacy = legacy;
      chosen.confirmText = confirmText;
      observed.push(chosen);
      await run(`await press("Review trade");`);
      const verdict = await run(
        `await press("Submit offer");await until(()=>/Trade completed|declined this proposal/.test(document.body.innerText),"response");return document.body.innerText.split("\\n").filter(s=>/Trade completed|declined this proposal/.test(s))`,
      );
      console.log("Outcome", i, verdict);
      assert.ok(
        verdict.some((s) => s.includes(expected.ok ? "Trade completed" : "declined this proposal")),
      );
      wc.invalidate();
      await run("await wait(300)");
      fs.writeFileSync(path.join(dir, "variant-" + i + ".png"), (await wc.capturePage()).toPNG());
    }
    assert.equal(observed[0].legacy, observed[1].legacy);
    assert.equal(observed[0].label, observed[1].label);
    assert.equal(observed[0].before, observed[1].before);
    assert.equal(observed[0].caps, observed[1].caps);
    assert.equal(observed[0].terms, observed[1].terms);
    assert.ok(observed[0].terms.includes("gets 55 points"));
    assert.equal(observed[0].ask, observed[1].ask);
    assert.equal(observed[0].confirmText, observed[1].confirmText);
    console.log("PASS both pre-submission views identical");
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
