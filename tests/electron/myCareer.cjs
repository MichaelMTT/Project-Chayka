// Run after build:game with Electron. Only generated data, in an isolated Chromium profile.
const { app, BrowserWindow } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-247-"));
app.setPath("userData", profile);
app.setPath("sessionData", profile);
app.commandLine.appendSwitch("disable-background-networking");
app.disableHardwareAcceleration();
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
app
  .whenReady()
  .then(async () => {
    const w = new BrowserWindow({
      show: false,
      paintWhenInitiallyHidden: true,
      width: 1440,
      height: 900,
      useContentSize: true,
      webPreferences: {
        offscreen: true,
        backgroundThrottling: false,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    const wc = w.webContents;
    let last;
    wc.on("paint", (_e, _rect, img) => {
      last = img.toPNG();
    });
    const run = (code) => wc.executeJavaScript(code);
    const wait = async (condition) => {
      for (let n = 0; n < 90; n++) {
        if (await run(condition)) return;
        await pause(100);
      }
      throw Error(condition + ":" + (await run("document.body.innerText.slice(0,300)")));
    };
    const ready = () => wait("!!document.querySelector('.fx-career-entry:enabled')");
    const key = async (keyCode) => {
      wc.focus();
      for (const type of keyCode === "Enter" ? ["keyDown", "char", "keyUp"] : ["keyDown", "keyUp"])
        wc.sendInputEvent({ type, keyCode: type === "char" ? "\r" : keyCode });
      await pause(190);
    };

    const board = async () => {
      await run("document.querySelector('.fx-career-entry').focus()");
      await key("Enter");
      await wait(
        "!!document.querySelector('.fx-career') && document.body.innerText.toLowerCase().includes('my career')",
      );
    };
    const load = async () => {
      await w.loadFile(path.join(__dirname, "../../dist/franchise/franchise.html"));
      await ready();
    };
    await load();

    const click = async (name) => {
      const q = `[...document.querySelectorAll('button')].find(b=>!b.disabled&&(b.getAttribute("aria-label")===${JSON.stringify(name)}||b.textContent.trim()===${JSON.stringify(name)}))`;
      await wait("!!" + q);
      await run(q + ".click()");
      await pause(200);
    };
    const read = () =>
      run(
        `new Promise(resolve=>{const r=indexedDB.open('project-chayka',1);r.onsuccess=()=>{const a=r.result.transaction('careers').objectStore('careers').getAll();a.onsuccess=()=>{r.result.close();resolve(a.result.map(l=>({gm:l.gm,legacy:l.coach,user:l.user,staff:l.staff.filter(s=>s.clubId===l.user)})))}}})`,
      );

    await board();
    await wait("document.body.innerText.includes('No career history yet')");
    await key("Escape");
    await ready();
    assert.ok(await run("document.activeElement.matches('.fx-career-entry')"));
    w.setContentSize(1024, 768);
    await click("Create GM");
    await wait("!!document.querySelector('.ce-form select')");
    assert.equal(await run("document.querySelector('.ce-form select').value"), "");
    await run("document.querySelector('.ce-form select').focus()");
    for (const type of ["keyDown", "keyUp"]) wc.sendInputEvent({ type, keyCode: "End" });
    await wait("document.querySelector('.ce-plate').textContent.includes('United States')");
    wc.invalidate();
    await pause(1250);
    assert.ok(
      await run(
        "document.querySelector('.ce-form select').getBoundingClientRect().right <= innerWidth",
      ),
    );

    await click("Head");
    await click("Head 3");
    await click("Identity");
    await run(
      `(()=>{const el=document.querySelector('.ce-form input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'Taylor Morgan');el.dispatchEvent(new Event('input',{bubbles:true}));})()`,
    );
    await click("Head");
    await click("Head 1");
    wc.invalidate();
    await pause(1250);
    assert.equal(
      await run("document.querySelector('.ce-plate strong').textContent"),
      "Taylor Morgan",
    );
    assert.ok(
      await run("document.querySelector('.ce-plate').textContent.includes('United States')"),
    );
    fs.writeFileSync(path.join(profile, "nationality.png"), last);
    await click("Identity");
    await pause(500);
    fs.writeFileSync(path.join(profile, "identity.png"), last);
    console.log(profile);
    await click("Save GM");
    w.setContentSize(1440, 900);
    await ready();
    await load();
    await wait("!!document.querySelector('.gm-profile select')");
    const gm = await run("JSON.parse(localStorage.getItem('chayka.gm.v1')).profiles[0]");
    assert.equal(gm.name, "Taylor Morgan");
    assert.equal(gm.nation, "USA");
    await click("New career");
    await click("Next");
    assert.doesNotMatch(await run("document.body.innerText"), /Create (a )?coach/i);
    await click("Start career");
    await wait("!!document.querySelector('nav') || document.body.innerText.includes('Roster')");
    const rows = await read();
    console.log(
      "new gm",
      rows.map((r) => r.gm?.name),
    );
    const row = rows.find((r) => r.gm?.name === gm.name);
    assert.ok(row);
    assert.deepEqual(row.gm, gm);
    assert.ok(!row.legacy);
    assert.ok(!row.staff.some((s) => s.id === "you"));
    assert.equal(row.staff.filter((s) => s.role === "Head coach").length, 1);
    await load();
    await wait("document.body.innerText.includes('GM Taylor Morgan \u00b7 United States')");
    const resume = async (name) => {
      await run(
        `[...document.querySelectorAll('li[data-club]')].find(l=>l.innerText.includes('${name}')).querySelector('button.primary').click()`,
      );
      await wait("!document.querySelector('.fx-career-entry')");
      await pause(520);
      console.log("resumed", name, await run("document.body.innerText.slice(0,85)"));
    };
    await resume("Taylor Morgan");

    const { createLeague, defaultConfig } =
      await import("../../src/renderer/sim/franchise/create.mts");
    const { beCoach } = await import("../../src/renderer/sim/franchise/coach.mts");
    const legacy = beCoach(
      createLeague({ ...defaultConfig(), seed: 41, clubs: 8, playoffClubs: 4, games: 28 }),
      { name: "Jordan Legacy", nation: "CAN", birth: "1980-01-01", past: "forward", look: gm.look },
    );
    await run(
      `new Promise(resolve=>{const r=indexedDB.open('project-chayka',1);r.onsuccess=()=>{const tx=r.result.transaction('careers','readwrite');tx.objectStore('careers').put(${JSON.stringify(legacy)});tx.oncomplete=()=>{r.result.close();resolve(true)}}})`,
    );
    await load();
    await wait("document.body.innerText.includes('Legacy GM Jordan Legacy')");
    await resume("Jordan Legacy");
    const old = (await read()).find((r) => r.legacy);
    assert.deepEqual(old.legacy, legacy.coach);
    assert.deepEqual(
      old.staff,
      legacy.staff.filter((s) => s.clubId === legacy.user),
    );
    await load();
    await board();
    await wait("document.querySelectorAll('.cb-choice').length===3");
    await run("document.querySelectorAll('.cb-choice')[1].click()");
    await click("Forget career");
    await click("Cancel");
    assert.equal(await run("document.querySelectorAll('.cb-choice').length"), 3);
    await click("Forget career");
    await click("Forget history");
    await wait("document.querySelectorAll('.cb-choice').length===2");
    await run("document.querySelector('.cb-policy summary').click()");
    await click("Reset all history");
    await click("Reset history");
    await wait("document.body.innerText.includes('No career history yet')");
    assert.equal((await read()).length, 2);
    console.log(
      "GM profiles, generated staff, legacy resume, keyboard and history controls passed",
    );
    w.destroy();
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
