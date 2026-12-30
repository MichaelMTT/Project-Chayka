// After npm run build:game, run electron tests/electron/centerIce.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow, ipcMain, nativeImage } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const profile = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-ice-"));
app.setPath("userData", profile);

async function test() {
  const { x, l } = await require("../fixtures/shortBracket.cjs")();
  const { liveEngine } = await import("../../src/renderer/sim/engine/liveEngine.mts");
  const { archive } = await import("../../src/renderer/sim/franchise/replay.mts");
  const { league } = await x.advance(l, x.quickEngine, "day");
  const game = x.userGame(league);
  const name = (id) => {
    const c = league.clubs.find((c) => c.id === id);
    return c.city + " " + c.nickname;
  };
  const home = name(game.home),
    away = name(game.away);
  const folder = path.join(profile, "art");
  fs.mkdirSync(path.join(folder, "data"), { recursive: true });
  fs.writeFileSync(path.join(profile, "art.json"), JSON.stringify({ folder }));
  const png = nativeImage
    .createFromBitmap(Buffer.alloc(80 * 40 * 4, 200), { width: 80, height: 40 })
    .toPNG();
  for (const file of ["home.png", "away.png"]) fs.writeFileSync(path.join(folder, file), png);
  const square = nativeImage.createFromBitmap(Buffer.alloc(64 * 64 * 4, 255), {
    width: 64,
    height: 64,
  });
  fs.writeFileSync(path.join(folder, "square.png"), square.toPNG());
  const win = new BrowserWindow({
    show: false,
    useContentSize: true,
    width: 1024,
    height: 768,
    webPreferences: {
      backgroundThrottling: false,
      preload: path.resolve(__dirname, "../../src/main/chayka-preload.cjs"),
    },
  });
  ipcMain.handle("beta:action", () => null);
  art.start(win);
  const wc = win.webContents;
  const run = (code) => wc.executeJavaScript(`(async()=>{${code}})()`);
  async function load(file) {
    fs.writeFileSync(
      path.join(folder, "data", "teams.csv"),
      ["name,logo_file", away + ",away.png", home + "," + file].join("\n"),
    );
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
      window.wait=ms=>new Promise(r=>setTimeout(r,ms));
      window.until=async f=>{for(let i=0;i<200;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,600))};
      window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&!b.disabled&&b.textContent.trim()===t);
      window.press=async t=>{await until(()=>button(t));button(t).click();await wait(100)};
      await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"));
      // Observe the cached ice that actually reaches the visible rink.
      const ctx=CanvasRenderingContext2D.prototype;
      const {drawImage,fillText}=ctx;
      ctx.fillText=function(t,x,y,...rest){
        if(x===0 && y===0.6)this.canvas.mark=t;
        return fillText.call(this,t,x,y,...rest);
      };
      ctx.drawImage=function(img,...args){
        if(img instanceof HTMLImageElement)this.canvas.mark=[new URL(img.src).pathname,...args];
        if(this.canvas.matches(".mx-ice")) window.mark=img.mark;
        return drawImage.call(this,img,...args);
      };
    `);
  }
  async function save(career, recording) {
    await run(`await new Promise((resolve,reject)=>{
      const req=indexedDB.open("project-chayka",1);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const tx=req.result.transaction(["careers","games"],"readwrite");
        tx.objectStore("careers").put(${JSON.stringify(career)});
        ${recording ? 'tx.objectStore("games").put(' + JSON.stringify(recording) + ");" : ""}
        tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
      }
    })`);
  }
  await load("");
  await save(league);
  for (const [replay, file] of [
    [false, ""],
    [false, "square.png"],
    [false, "home.png"],
    [true, "home.png"],
    [true, ""],
    [true, "missing.png"],
  ]) {
    if (replay) win.setContentSize(1440, 900);
    const mapped = file === "home.png" || file === "square.png";
    await load(file);
    await run('await press("Continue")');
    if (replay)
      await run(`
      const score=()=>document.querySelector(".fx-strip [data-outcome]:not([data-outcome=''])");
      await until(score); score().closest("button").click();await press("Watch the game")`);
    else await run('await press("Watch game")');
    const result = await run(`
      await until(()=>window.mark && ${mapped ? "Array.isArray(window.mark)" : "true"});
      await document.fonts.ready;await wait(250);
      const canvas=document.querySelector(".mx-ice"), rect=canvas.getBoundingClientRect();
      return [window.mark,canvas.getAttribute("aria-label"),rect.width>0&&rect.left>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight,document.querySelectorAll(".ev").length]`);
    console.log(replay ? "replay" : "live", file || "unmapped", result);
    const [mark, label, fit, cards] = result;
    assert.ok(label.includes(home));
    assert.ok(fit);
    assert.equal(cards, 0);
    if (mapped) {
      const [src, x, y, w, h] = mark;
      assert.equal(src, "/" + file);
      assert.equal(w, file === "square.png" ? h : 2 * h);
      assert.equal(x, -w / 2);
      assert.equal(y, -h / 2);
      assert.ok(Math.hypot(w, h) <= 30);
    } else assert.equal(mark, league.clubs.find((c) => c.id === game.home).short);
    if (file === "home.png") {
      // Exercise the viewer's shortcuts with focus outside the controls.
      const times = await run(`
        document.activeElement.blur();
        const key=key=>document.body.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true}));
        const time=()=>+document.querySelector(".mx-timeline input").value;
        for(let i=0;i<10;i++)key("-");
        key("=");
        key(" ");
        await until(()=>time()>0);
        for(let i=0;i<10;i++)key("=");
        await until(()=>time()>11);
        key(" ");
        await wait(100);
        const now=time();
        key("ArrowLeft");await wait(100);
        const before=time();
        key("ArrowRight");await wait(100);
        return [now,before,time()];
      `);
      console.log("seek", times);
      assert.ok(Math.abs(times[0] - times[1] - 10) < 0.2 && Math.abs(times[0] - times[2]) < 0.2);
    }
    if (!replay && file === "home.png") {
      league.user = game.away;
      let recording;
      const next = await x.advance(
        league,
        liveEngine,
        "day",
        undefined,
        undefined,
        (l, g, s, r) => {
          recording = archive(l, g, s, [], r);
        },
      );
      assert.ok(recording);
      await save(next.league, recording);
    }
  }
}
app
  .whenReady()
  .then(test)
  .then(
    () => app.quit(),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
