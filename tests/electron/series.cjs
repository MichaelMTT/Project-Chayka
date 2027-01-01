// After npm run build:game, run electron tests/electron/series.cjs
const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const bracket = require("../fixtures/shortBracket.cjs");
// Windows stops animation frames, and with them the game, in a window behind another one.
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-series-")));
async function test() {
  const { l, x } = await bracket();
  let a = l;
  for (
    let i = 0;
    i < 20 && !(a.series.at(-1).round === 2 && a.series.at(-1).wins.join() === "1,1");
    i++
  ) {
    a = (await x.advance(a, x.quickEngine, "day")).league;
  }
  if (!a.schedule.some((g) => !g.result && g.date === a.date))
    a = (await x.advance(a, x.quickEngine, "day")).league;
  assert.equal(a.series.at(-1).round, 2);
  // The first seed does not always win. Find both perspectives using the
  // current engine on copies before opening the untouched deciding game.
  const { engine } = await import("../../src/renderer/sim/engine/registry.mts");
  const benches = new Map();
  for (const user of a.series.at(-1).clubs) {
    const { league } = await x.advance({ ...a, user }, engine(), "day");
    const winner = league.series.at(-1).winner;
    assert.ok(a.series.at(-1).clubs.includes(winner), "The final must have a winner");
    benches.set(winner === user ? "on" : "off", user);
  }
  assert.equal(benches.size, 2, "Cover the Cup ceremony and an eliminated club");
  const errors = [],
    titles = new Set();
  for (const recaps of ["off", "on"])
    for (const watched of [false, true]) {
      // Watched from both benches, so one ends with the Cup and one without.
      a.user = benches.get(recaps);
      console.log("Testing", recaps, watched);
      const win = new BrowserWindow({
        show: false,
        width: 1024,
        height: 768,
        useContentSize: true,
        webPreferences: {
          offscreen: true,
          partition: "series-" + recaps + watched,
          backgroundThrottling: false,
        },
      });
      const wc = win.webContents;
      wc.on("console-message", (e) => {
        if (e.level === "error") errors.push(e.message);
      });
      const run = (code) => wc.executeJavaScript(`(async()=>{${code}})()`);
      const load = async () => {
        await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
        await run(`
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async f=>{for(let i=0;i<300;i++){if(f())return;await wait(100)}throw Error(document.body.innerText.slice(0,500))};
window.press=async t=>{const find=()=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&!b.disabled&&b.textContent.trim()===t);await until(find);find().click();await wait(100)};
window.result=()=>[...document.querySelectorAll('[aria-label="Series result"]')].filter(b=>b.offsetParent);
await until(()=>document.querySelector(".fx-start")&&(document.body.innerText.includes("No careers yet")||document.body.innerText.includes("Continue")));
`);
      };
      await load();
      await run(`
await new Promise((resolve,reject)=>{const req=indexedDB.open("project-chayka",1);req.onsuccess=()=>{const t=req.result.transaction("careers","readwrite");t.objectStore("careers").add(${JSON.stringify(a)});t.oncomplete=()=>resolve();t.onabort=()=>reject(Error("storage"));}});
localStorage.setItem("project-chayka-recap","${recaps}");
localStorage.setItem("blue-line-match-playback",JSON.stringify({mode:"Instant"}));`);
      await load();
      await run('await press("Continue");await press("Schedule")');
      if (watched) {
        await run('await press("Watch game");await press("Drop the puck");');
        // The final horn says what the game decided, with the trophy only for the winner.
        const [title, trophy, stars] = await run(
          `await until(()=>document.querySelector(".mx-final"));const e=document.querySelector(".mx-final");return [e.querySelector("h2").textContent,!!e.querySelector(".fx-trophy"),[...e.querySelectorAll(".fx-gamestars")].filter(s=>s.getBoundingClientRect().height>10).length]`,
        );
        assert.match(title, /^(You are champions|Your season is over)$/);
        titles.add(title);
        assert.equal(trophy, recaps === "on");
        assert.equal(trophy, title === "You are champions");
        assert.equal(stars, 3);
        if (process.env.SHOTS) {
          await run("await wait(1500)");
          fs.writeFileSync(
            path.join(process.env.SHOTS, `final-${recaps}.png`),
            (await wc.capturePage()).toPNG(),
          );
        }
        await run('await press("Record result")');
      } else
        await run(
          `const s=document.querySelector('select[aria-label="Advance the calendar"]');s.value="day";s.dispatchEvent(new Event("change",{bubbles:true}))`,
        );
      // With recaps on, the champions page comes first.
      if (recaps === "on") {
        // Your own championship starts with the trophy. It plays by itself, or can be skipped.
        await run(
          `await until(()=>document.querySelector(".fx-cupscene .fx-trophy"));${watched ? 'await press("Skip");' : ""}await press("See how it was won")`,
        );
        await run(
          `await until(()=>document.querySelector(".fx-crown-mvp")?.getBoundingClientRect().height>100);await until(()=>document.querySelector(".fx-crown-rounds")?.innerText.includes("Game 3"))`,
        );
        await run('await press("What happened to your club")');
      }
      const read = () => run(`await until(()=>result().length===1);return result()[0].innerText`);
      const text = await read();
      assert.match(text, /Champions|Lost the final/);
      assert.match(text, /Game 3/);
      assert.match(text, /Season review/);
      assert.match(text, /Draft/);
      assert.equal(
        await run("return !!document.querySelector('.fx-home')?.offsetParent"),
        recaps === "off",
      );
      await run("result()[0].querySelector('button').focus()");
      for (const keyCode of ["Tab", "Space"]) {
        for (const type of ["keyDown", "keyUp"]) wc.sendInputEvent({ type, keyCode });
        await run("await wait(150)");
        if (keyCode === "Tab")
          assert.equal(await run("return document.activeElement.textContent"), "Bracket");
      }
      await run('await until(()=>document.querySelector(".fx-bracket"))');
      await load();
      await run('await press("Continue")');
      assert.equal(await read(), text);
      console.log(recaps, watched, text.split("\n")[0]);
      win.destroy();
    }
  assert.equal(titles.size, 2);
  assert.deepEqual(errors, []);
}
app.on("window-all-closed", () => {});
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
