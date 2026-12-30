const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow } = require("electron");

app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-assistant-")));

async function test() {
  const { l, x } = await require("../js/emergencyFixture.cjs")();
  const plan = x.rosterPlan(l);
  const id = plan.steps[0].playerId;
  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    show: false,
    webPreferences: { backgroundThrottling: false },
  });
  const wc = win.webContents;
  const proof = async (name) => {
    win.setContentSize(1024, 769);
    await run("await wait(200)");
    win.setContentSize(1024, 768);
    await run("await wait(550)");
    const pic = await wc.capturePage({ stayHidden: true });
    fs.writeFileSync(path.join(app.getPath("userData"), name + ".png"), pic.toPNG());
    fs.writeFileSync(
      path.join(app.getPath("userData"), name + "-small.png"),
      pic.resize({ width: 680 }).toPNG(),
    );
  };
  console.log("Evidence", app.getPath("userData"));
  const errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  const run = (code) => wc.executeJavaScript("(async () => {" + code + "})()");
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
      window.wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      window.until = async (read) => {
        for (let i = 0; i < 200; i++) {
          const value = read();
          if (value) return value;
          await wait(25);
        }
        throw Error(document.body.innerText.slice(0, 1000));
      };
      window.button = (name, root = document) => root && [...root.querySelectorAll("button")]
        .find((b) => b.offsetParent && b.textContent.trim() === name);
      window.press = async (name, root) => {
        const b = await until(() => button(name, root));
        b.focus();
        b.click();
      };
      window.db = (mode, operation) => new Promise((resolve, reject) => {
        const open = indexedDB.open("project-chayka", 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("careers", mode);
          const request = operation(tx.objectStore("careers"));
          tx.oncomplete = () => { open.result.close(); resolve(request.result); };
          tx.onabort = () => { open.result.close(); reject(tx.error); };
        };
      });
      await until(() => button("Continue") || document.body.innerText.includes("No careers yet"));
    `);
  }
  const saved = () => run('return (await db("readonly", (store) => store.getAll()))[0]');
  const openRoster = () =>
    run(
      'await press("Roster"); await until(() => document.querySelector(\'[aria-label="Players"] table\'))',
    );

  await load();
  await run('await db("readwrite",store=>store.add(' + JSON.stringify(l) + "))");
  async function review() {
    await load();
    await run('await press("Continue")');
    await openRoster();
    await run(
      'await press("Ask the assistant");await until(()=>document.querySelector(".fx-plan"))',
    );
  }
  await review();
  await run(
    'await press("Review emergency contract");await until(()=>document.querySelector(".fx-sure"))',
  );
  assert.equal(await run("return document.activeElement.textContent"), "Cancel");
  await proof("155-contract");
  const text = await run('return document.querySelector(".fx-sure").innerText');
  assert.ok(text.includes(plan.after.players[id].name));
  assert.match(text, /one-way contract pays the same salary in the NHL and AHL/);
  assert.match(text, /one year at \$850,000/);
  await run('await press("Cancel");await wait(200)');
  assert.equal((await saved()).players[id].status, "free");
  await review();
  assert.equal(await run('return !!document.querySelector(".fx-sure")'), false);
  await run(
    'await press("Review emergency contract");await press("Approve these moves once");await until(()=>!document.querySelector(".fx-plan"));await press("Saved");await wait(250)',
  );
  await review();
  const reopened = await saved();
  assert.equal(reopened.players[id].contract.salary, l.config.minimum);
  assert.equal(reopened.players[id].contract.years, 1);
  assert.equal(reopened.players[id].contract.oneWay, true);
  assert.equal(reopened.players[id].contract.minorSalary, undefined);
  assert.equal(
    reopened.moves.filter((m) => m.kind === "Signing" && m.text.includes(l.players[id].name))
      .length,
    1,
  );
  assert.equal(await run('return !!button("Review emergency contract")'), false);
  const blocked = structuredClone(l);
  blocked.config.cap = x.payroll(l, l.user).used;
  await run('await db("readwrite",store=>store.put(' + JSON.stringify(blocked) + "))");
  await review();
  assert.ok(await run('return button("Review emergency contract").disabled'));
  assert.match(await run('return document.querySelector(".fx-plan").innerText'), /salary cap/);
  assert.equal((await saved()).players[id].status, "free");
  // The same confirmation surface must continue to protect seed-3 emergency recalls.
  const recovered = structuredClone(l);
  for (const p of Object.values(recovered.players)) {
    if (p.clubId !== l.user || !p.contract) continue;
    p.injury = null;
    p.birth = l.season - 28 + "-01-01";
    p.firstDeal = { age: 20, season: l.season - 8 };
    delete p.contract.entry;
    delete p.contract.clause;
  }
  const hurt = x
    .roster(recovered, l.user)
    .filter((p) => ["C", "LW", "RW"].includes(p.position))
    .slice(0, 5);
  for (const p of hurt) p.injury = { description: "Knee", until: x.addDays(l.date, 30) };
  assert.deepEqual(
    x.tend(recovered).map((s) => s.playerId),
    ["p24", "p25", "p27"],
  );
  for (const p of hurt) p.injury = null;
  await run('await db("readwrite",store=>store.put(' + JSON.stringify(recovered) + "))");
  await review();
  await run(
    'await press("Review waiver risk");await until(()=>document.querySelector(".fx-sure"))',
  );
  assert.equal(await run("return document.activeElement.textContent"), "Cancel");
  assert.ok(
    (await run('return document.querySelector(".fx-sure").innerText')).includes(l.players.p24.name),
  );
  await run('await press("Cancel")');
  assert.equal((await saved()).waivers.length, 0);
  await proof("155-waivers");
  await run(
    "await press(" +
      JSON.stringify("Protect " + l.players.p24.name) +
      ');await press("Saved");await wait(200)',
  );
  await review();
  const protectedSave = await saved();
  assert.ok(protectedSave.assistant.keep.includes("p24"));
  assert.equal(protectedSave.waivers.length, 0);
  await run(
    'await press("Review waiver risk");await press("Approve these moves once");await until(()=>!document.querySelector(".fx-plan"));await press("Saved");await wait(250)',
  );
  await review();
  const approved = await saved();
  assert.equal(approved.waivers.length, 3);
  assert.ok(approved.waivers.every((w) => w.playerId !== "p24"));
  assert.equal(await run('return !!button("Review waiver risk")'), false);
  assert.deepEqual(errors, []);
  console.log(
    "Verified named emergency terms, cancel, reload, cap refusal, explicit approval, protected waiver alternative and no duplicate",
  );
  win.destroy();
}
app
  .whenReady()
  .then(test)
  .then(
    () => app.exit(0),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
