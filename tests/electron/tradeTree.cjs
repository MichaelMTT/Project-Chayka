const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "tree288-"));
app.setPath("userData", dir);
app.disableHardwareAcceleration();
app
  .whenReady()
  .then(async () => {
    const { l, x } = await require("../js/tradeHistoryFixture.cjs")();
    const [a, b, c] = l.clubs.filter((t) => t.id !== l.user).map((t) => t.id);
    const pick = (club, round) => l.picks.find((k) => k.owner === club && k.round === round).id;
    const first = pick(a, 1),
      second = pick(a, 2);
    function swap(partner, give, get) {
      x.swap(l, {
        clubs: [l.user, partner],
        date: l.date,
        id: "test" + partner,
        players: [[], []],
        picks: [give, get],
      });
    }
    swap(a, [pick(l.user, 1), pick(l.user, 2)], [first, second]);
    swap(b, [first], [pick(b, 1)]);
    swap(c, [second], [pick(c, 2)]);
    x.checkLeague(JSON.parse(JSON.stringify(l)));
    const win = new BrowserWindow({
      width: 1440,
      height: 900,
      useContentSize: true,
      show: false,
      webPreferences: { backgroundThrottling: false, offscreen: true },
    });
    const wc = win.webContents,
      run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
    const capture = async (name) => {
      wc.invalidate();
      await run("await wait(900)");
      fs.writeFileSync(path.join(dir, name + ".png"), (await wc.capturePage()).toPNG());
    };
    console.log(dir);
    async function load() {
      await win.loadFile(path.resolve("dist/franchise/franchise.html"));
      await run(`window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.until=async f=>{for(let i=0;i<140;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,900))};
 window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
 window.press=async t=>{await until(()=>button(t));button(t).click();await wait(160)};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
    }
    await load();
    await run(`await new Promise((resolve,reject)=>{const req=indexedDB.open("project-chayka",1);req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
    await load();
    const open = async () => {
      await run(`await press("Continue");await press("League");await press("History");
       const tab=[...document.querySelectorAll('[data-tabs="History"] button')].find(b=>b.textContent==="Trades");
       tab.click();window.links=()=>[...document.querySelectorAll(".trade-tree li button")];
       await until(()=>links().length===1);`);
      assert.match(await run("return links()[0].innerText"), /Earlier/);
      await run("links()[0].click();await until(()=>links().length===2)");
      assert.equal(await run('return document.activeElement.matches(".fx-mocknotes")'), true);
      assert.ok(
        await run('return links().every(b=>b.parentElement.innerText.includes("Received"))'),
      );
      assert.deepEqual(
        await run('return links().map(b=>b.innerText.split(" ").at(-1)).sort()'),
        [b, c].map((id) => x.clubOf(l, id).short).sort(),
      );
    };
    await open();
    for (const [w, h] of [
      [1024, 768],
      [1280, 720],
      [1440, 900],
      [1920, 1080],
    ]) {
      win.setContentSize(w, h);
      await run("await wait(350)");
      const overflow = await run(
        `return [document.documentElement,document.querySelector(".fx-mocknotes"),document.querySelector(".trade-tree")].map(el=>el.scrollWidth-el.clientWidth)`,
      );
      assert.ok(
        overflow.every((n) => n <= 1),
        w + " " + overflow.join(),
      );
      if (w === 1024 || w === 1440) await capture("trade-tree-" + w);
    }
    for (const i of [0, 1]) {
      await run(`links()[${i}].click();await until(()=>links().length===1)`);
      assert.match(await run("return links()[0].innerText"), /Earlier/);
      await run("links()[0].click();await until(()=>links().length===2)");
    }
    await load();
    await open();
    console.log("PASS two branches, reverse links, reload and fit", dir);
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
