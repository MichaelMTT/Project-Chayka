const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "trade100-"));
app.setPath("userData", dir);
app.disableHardwareAcceleration();
app
  .whenReady()
  .then(async () => {
    const { l, x, p, q } = await require("../js/tradeHistoryFixture.cjs")();
    const star = x.roster(l, l.user).find((t) => t.id !== q.id && t.position !== "G");
    star.birth = "1999-10-10";
    star.contract = { salary: 9000000, years: 4 };
    for (const k in star.ratings) star.ratings[k] = 99;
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
    await run(`await press("Continue");await press("Trades");await until(()=>document.querySelector(".trade-index"));
 const el=document.querySelector('option[value="Market value"]').parentElement;el.value="Market value";el.dispatchEvent(new Event("change",{bubbles:true}));await wait(250);`);
    for (const [w, h] of [
      [1024, 768],
      [1440, 900],
    ]) {
      win.setContentSize(w, h);
      await run("await wait(250)");
      const values = await run(
        `return [...document.querySelector(".trade-team").querySelectorAll(".trade-index meter")].map(m=>Number(m.getAttribute("aria-valuetext")))`,
      );
      assert.ok(values[0] > 100 && values.length > 3, values.join());
      assert.deepEqual(
        values,
        values.slice().sort((a, b) => b - a),
      );
      assert.equal(await run("return document.documentElement.scrollWidth>innerWidth"), false);
      console.log(w, values.slice(0, 4));
      await capture("market-" + w);
    }
    await run(
      `await press("Transactions"); window.names=()=>[...document.querySelectorAll('tr[data-row]')].find(r=>r.innerText.includes("send "))?.querySelectorAll('button.fx-name');await until(()=>names()?.length>=2)`,
    );
    await capture("transaction-history");
    const clubs = [];
    for (const i of [0, 1]) {
      const result = await run(
        `[...names()].filter(b=>b.textContent==="Sam Jones")[${i}].click();await until(()=>document.querySelector(".fx-playerpage"));return document.querySelector(".fx-playerpage").innerText.slice(0,240)`,
      );
      console.log(result.slice(0, 100));
      assert.ok(result.includes("Sam Jones"));
      clubs.push(result);
      await run('await press("Back");await until(()=>names()?.length>=2)');
    }
    assert.notEqual(clubs[0], clubs[1]);
    assert.ok(clubs[0].includes(x.clubName(x.clubOf(l, l.players[p.id].clubId))));
    assert.ok(clubs[1].includes(x.clubName(x.clubOf(l, l.players[q.id].clubId))));
    await run(
      `const f=document.querySelector('input[type=search][placeholder*="Player, pick"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(f,"Sam Jones");f.dispatchEvent(new Event("input",{bubbles:true}));await wait(320)`,
    );
    const rows = await run(
      `return [...document.querySelectorAll("tr[data-row]")].map(r=>r.innerText)`,
    );
    assert.equal(rows.length, 5, rows.join());
    assert.ok(rows.every((t) => t.includes("Sam Jones")));
    console.log("PASS filtered transactions and two profiles", p.id, q.id);
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
