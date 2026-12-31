const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "player287-"));
app.setPath("userData", dir);
app.disableHardwareAcceleration();
app
  .whenReady()
  .then(async () => {
    const { l, x, p, q } = await require("../js/tradeHistoryFixture.cjs")();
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
      await run(`await press("Continue");await press("Trades");await press("Transactions");
        await until(()=>[...document.querySelectorAll("tr[data-row]")].some(r=>r.innerText.includes("send ")));
        const trade = [...document.querySelectorAll("tr[data-row]")].find(r=>r.innerText.includes("send "));
        [...trade.querySelectorAll("button.fx-name")].filter(b=>b.textContent==="Sam Jones")[1].click();
        await until(()=>document.querySelector(".fx-playerpage"));
        await press("Transactions");await until(()=>document.querySelector(".fx-player-moves"));
        window.moves=()=>document.querySelector(".fx-player-moves");
        moves().querySelector("summary").click();await wait(200)`);
      assert.deepEqual(
        await run('return [...moves().querySelectorAll("li strong")].map(b=>b.innerText)'),
        ["Extension", "Recall", "Assignment", "Waivers", "Trade"],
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
      const metrics =
        await run(`const box=moves().querySelector(".fx-panel-body"),tab=document.querySelector('[data-tabs="Player"] [aria-selected=true]');
      return [innerWidth,innerHeight,box.clientHeight,box.scrollHeight,box.scrollWidth-box.clientWidth,document.documentElement.scrollWidth-innerWidth,tab.getBoundingClientRect().right]`);
      console.log(metrics);
      assert.equal(metrics[0], w);
      assert.ok(
        metrics[2] > 80 && metrics[4] <= 1 && metrics[5] <= 1 && metrics[6] <= w,
        metrics.join(),
      );
      if (w === 1440 || w === 1024) await capture("transactions-" + w);
    }
    await run('moves().querySelector("details button").click();await wait(300)');
    assert.ok(
      (await run('return document.querySelector(".fx-playerpage").innerText')).includes(
        x.clubName(x.clubOf(l, l.players[p.id].clubId)),
      ),
    );
    await run('await press("Back");await wait(200)');
    assert.ok(
      (await run('return document.querySelector(".fx-playerpage").innerText')).includes(
        x.clubName(x.clubOf(l, l.players[q.id].clubId)),
      ),
    );
    await load();
    await open();
    await run(
      'moves().querySelector(".move-clubs button").click();await until(()=>!document.querySelector(".fx-playerpage"))',
    );
    console.log("PASS namesakes, trade, back, reload, team");
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
