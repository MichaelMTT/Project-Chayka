const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "world271-"));
app.setPath("userData", dir);
app.disableHardwareAcceleration();
app
  .whenReady()
  .then(async () => {
    const l = process.env.WORLD_CAREER
      ? JSON.parse(fs.readFileSync(process.env.WORLD_CAREER, "utf8"))
      : (await require("../js/tradeHistoryFixture.cjs")()).l;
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
      await run("await document.fonts.ready");
      wc.invalidate();
      await run("await wait(900)");
      fs.writeFileSync(path.join(dir, name + ".png"), (await wc.capturePage()).toPNG());
    };
    console.log(dir);
    async function load() {
      await win.loadFile(
        path.resolve(process.env.WORLD_APP || ".", "dist/franchise/franchise.html"),
      );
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
    const open = async () =>
      await run(`await press("Continue");window.hub=async()=>{document.querySelector('nav [aria-label="Hockey World"]').click();await until(()=>document.querySelector(".fx-directory"));await wait(160)};
      window.row=()=>document.querySelector('[data-league="njl"]');window.tab=async name=>{const b=[...document.querySelectorAll('[data-tabs="World view"] button')].find(b=>b.textContent===name);if(!b)throw Error(name);b.click();await wait(150)};
      await hub();`);
    await open();
    await run(
      'row().querySelector(".world-favorite").click();await wait(150);document.querySelector("[data-key=favorites]").click();await wait(170)',
    );
    assert.equal(await run('return document.querySelectorAll("[data-league]").length'), 1);
    await run('document.querySelector("[data-key=favorites]").click();await wait(170)');
    await capture("directory");
    const { D1, D3 } = await import("../../src/renderer/sim/franchise/collegeData.mts");
    for (const [division, rows] of [
      ["local-d1", D1],
      ["local-d3", D3],
    ]) {
      const count = await run(`const entry=document.querySelector('[data-league="${division}"]');
      if(!entry?.innerText.includes("Directory only")) throw Error("Missing roster coverage");
      entry.querySelector(".fx-name").click();await until(()=>document.querySelector('[aria-label="College scouting"]'));
      await press("Players");await until(()=>document.querySelector("[data-college]"));
      return document.querySelector("[data-college]").parentElement.firstElementChild.querySelectorAll("button").length`);
      console.log(division, count);
      assert.ok(count > 0);
      assert.equal(count, rows.length);
      await run(`const card=()=>document.querySelector("[data-college]");
      const original=card().dataset.college;
      const choice=card().parentElement.firstElementChild.querySelector('button[aria-pressed="false"]');
      const name=choice.textContent.split(" · ")[0];
      choice.click();await until(()=>card()?.dataset.college!==original && card()?.innerText.includes(name))`);
      await capture(division);
      await run("await hub()");
    }
    for (const [w, h, zoom] of [
      [1280, 720, 1],
      [1920, 1080, 1],
      [2560, 1080, 1],
      [5120, 1440, 1],
      [1440, 900, 1],
      [1024, 768, 1],
      [1024, 768, 1.25],
    ]) {
      win.setContentSize(w, h);
      wc.setZoomFactor(zoom);
      await run(
        'await wait(300);await hub();row().querySelector(".fx-name").click();await until(()=>document.querySelector(".fx-worldhead"));await wait(300)',
      );
      await run(
        'await tab("Overview");await until(()=>document.querySelector(".fx-worldnext .fixture-link")?.offsetHeight>0)',
      );
      const actual = await run("return [innerWidth, innerHeight]");
      assert.ok(
        Math.abs(actual[0] * zoom - w) < 2 && Math.abs(actual[1] * zoom - h) < 2,
        JSON.stringify({ actual, w, h, zoom }),
      );
      console.log("viewport", w, h, zoom);
      await capture(zoom === 1 ? "competition-" + w : "competition-125");
      for (const view of ["Overview", "Standings", "Teams", "Leaders", "Players", "Games"]) {
        await run("await tab(" + JSON.stringify(view) + ")");
        const loose = await run(
          `return [...document.querySelectorAll("nav[aria-label=Main],main,main .fx-fill,main .fx-worldhead,main .fx-grid,main .fx-top")].filter(el=>el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2).map(el=>[el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])`,
        );
        assert.deepEqual(loose, [], w + " " + zoom + " " + view + " " + JSON.stringify(loose));
      }
      await run(
        'document.querySelector(".fixture-link").click();await until(()=>document.querySelector(".world-fixture[open]"))',
      );
      assert.ok(
        await run(
          `const boxes=[...document.querySelectorAll(".fx-worlddays section")].map(el=>el.getBoundingClientRect());return boxes.every((a,i)=>boxes.slice(i+1).every(b=>a.right<=b.left||a.bottom<=b.top||b.right<=a.left))`,
        ),
        "days must not overlap",
      );
      if (zoom === 1.25) await capture("fixture-125");
      await wc.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
      await run('await until(()=>!document.querySelector("dialog[open]"))');
    }
    wc.setZoomFactor(1);
    await load();
    await open();
    assert.equal(
      await run('return row().querySelector(".world-favorite").getAttribute("aria-pressed")'),
      "true",
    );
    await run(`await press("Home");await press("League");await until(()=>document.querySelector('nav [aria-current=page][aria-label=League]'));
    const input=document.querySelector(".quick input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"Northland Junior League");input.dispatchEvent(new Event("input",{bubbles:true}));
    await until(()=>document.querySelector(".quick section button"));input.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
    await until(()=>document.querySelector(".fx-worldhead"));await tab("Teams");
    document.querySelector(".fx-world tr[data-row] button").click();await wait(200);
    document.querySelector(".fx-history").click();await until(()=>document.querySelector('[data-tabs="World view"] [aria-selected=true]')?.textContent==="Teams")`);
    await run(`await tab("Players");
      const link=()=>document.querySelector('.fx-world tbody [data-col="name"] button');
      await until(link);link().focus();link().click();
      const facts=()=>[...document.querySelectorAll(".fx-playerpage dt")].find(x=>x.textContent==="Current team")?.nextElementSibling;
      await until(()=>facts()?.querySelectorAll("button").length===2);
      for(const i of [0,1]){
        const b=facts().querySelectorAll("button")[i],name=b.textContent.trim();
        b.click();await until(()=>document.querySelector(".fx-worldhead h2")?.textContent===name && !document.querySelector(".fx-playerpage"));
        document.querySelector(".fx-history").click();await until(()=>facts()?.querySelectorAll("button").length===2);
      }
      document.querySelector(".fx-history").click();await until(()=>link()&&document.activeElement===link());`);
    win.setContentSize(1440, 900);
    await run(`document.querySelector('nav button[aria-label="Scouting & Draft"]').click();
    await press("Prospects");
    const source=()=>document.querySelector('tbody [data-col=league] button');
    await until(source);const name=source().textContent.trim();
    source().focus();source().click();
    await until(()=>document.querySelector(".fx-worldhead h2")?.textContent.startsWith(name));
    document.querySelector(".fx-history").click();
    await until(()=>source()&&document.activeElement===source());`);
    await capture("scouting-back");
    console.log("PASS player team, league, prospect league and Back");
    console.log("PASS world directory, favorites, tabs, fixtures and reload");
  })
  .then(
    () => app.exit(0),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
