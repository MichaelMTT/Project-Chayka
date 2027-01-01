// electron tests/electron/awardCap.cjs [BUILD_HTML] [--legacy]
// Uses a temporary profile and generated summer checkpoints.
const assert = require("node:assert/strict");
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const entry = path.resolve(process.argv[2] ?? "dist/franchise/franchise.html");
const legacy = process.argv.includes("--legacy");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-award-cap-")));
app.disableHardwareAcceleration();

async function main() {
  const root = "../../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "restricted", "storage"].map(
        (name) => import(root + name + ".mts"),
      ),
    )),
  );
  const base = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 3,
  });
  const foe = base.clubs.find((club) => club.id !== base.user);
  assert.ok(foe);
  const hearingDay = x.summerDates(base.season).hearings;
  base.phase = "Free agency";
  base.date = x.addDays(hearingDay, -1);
  base.picks = base.picks.filter((pick) => pick.year > base.season + 1);
  for (const id of [base.user, foe.id]) {
    const skater = x
      .roster(base, id)
      .filter((p) => p.position !== "G")
      .sort((a, b) => x.overall(b) - x.overall(a))[2];
    skater.birth = base.season - 23 + "-01-01";
    Object.assign(skater, { status: "rights", contract: null });
    x.roster(base, id)
      .slice(0, 6)
      .forEach((p, index) => {
        p.contract.salary = base.config.minimum;
        if (index === 5) p.status = "minors";
      });
    if (id === foe.id) base.hearings.push({ playerId: skater.id, clubId: id, date: hearingDay });
  }
  const hearing = base.hearings[0];
  const id = hearing.playerId;
  const name = base.players[id].name;
  const backup = x.roster(base, foe.id).find((p) => p.position === "G");
  backup.status = "minors";
  assert.equal(x.shortOf([...x.roster(base, foe.id), base.players[id]]), "G");
  const award = 8_000_000;
  const hold = x.payroll(base, foe.id).space - award - base.config.minimum;
  assert.ok(hold > 0);

  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    show: false,
    webPreferences: { backgroundThrottling: false, offscreen: true },
  });
  win.webContents.on("render-process-gone", (_event, details) => {
    console.error("Renderer exited unexpectedly", details);
    app.exit(1);
  });
  const run = (code) => win.webContents.executeJavaScript("(async()=>{" + code + "})()");
  const load = async () => {
    await win.loadFile(entry);
    await run(`
      window.until = async (read, label) => {
        for (let i = 0; i < 320; i++) {
          const value = await read();
          if (value) return value;
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        throw Error("Timed out waiting for " + label + " / " + document.body.innerText.slice(0, 500));
      };
      window.button = label => [...document.querySelectorAll("button")]
        .find(b => b.offsetParent && !b.disabled && b.textContent.trim() === label);
      window.record = (mode, action) => new Promise((resolve, reject) => {
        const open = indexedDB.open("project-chayka", 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const transaction = db.transaction("careers", mode);
          const request = action(transaction.objectStore("careers"));
          transaction.oncomplete = () => { db.close(); resolve(request.result); };
          transaction.onabort = () => { db.close(); reject(transaction.error); };
        };
      });
      window.resume = async () => {
        (await until(() => button("Continue"), "saved career")).click();
        await until(() => document.querySelector(".quick"), "career dashboard");
      };
      await until(() => button("New career"), "main menu");
    `);
  };
  const lookup = "record('readonly', store => store.get(" + JSON.stringify(base.id) + "))";
  const inspect = (l) => ({
    adjustment: l.dead.find((charge) => charge.playerId === "former").amount,
    player: [l.players[id].clubId, l.players[id].status, l.players[id].contract?.salary ?? null],
    hearing: l.hearings.some((pending) => pending.playerId === id),
    outcome: l.moves.filter((move) => move.kind === "Arbitration" && move.text.includes(name)),
    capSpace: x.payroll(l, foe.id).space,
  });

  await load();
  for (const [label, salary, extra, paid, age = 26, filedBy = "player"] of [
    ["optional too tight", award, 25_000, legacy ? award : null],
    ["optional fits exactly", award, 0, award],
    ["binding below threshold", 3_000_000, 5_025_000, 3_000_000],
    ["two years", award, 25000, award, 23],
    ["club election", award, 25000, award, 26, "club"],
    ["legacy unknown", award, 25000, award, 26, null],
  ]) {
    const state = structuredClone(base);
    state.dead.push({ clubId: foe.id, playerId: "former", amount: hold + extra, years: 2 });
    state.players[id].birth = state.season - age + "-01-01";
    Object.assign(state.hearings[0], { club: salary, player: salary, ...(filedBy && { filedBy }) });
    await run(
      `await record("readwrite", store => store.put(${JSON.stringify(x.checkLeague(state))}));`,
    );
    await load();
    await run(`
      await resume();
      const calendar = await until(() => document.querySelector('[aria-label="Advance the calendar"]'), "calendar");
      if (calendar.querySelector('option[value="day"]').disabled) throw Error("One day disabled");
      calendar.value = "day";
      calendar.dispatchEvent(new Event("change", { bubbles: true }));
    `);
    const saved = await run(`
      return until(async () => {
        const career = await ${lookup};
        return career?.date === ${JSON.stringify(hearingDay)} && career;
      }, "saved hearing day");
    `);
    const result = inspect(saved);
    assert.equal(result.adjustment, hold + extra, "existing buyout charge");
    assert.equal(result.hearing, false, "hearing settled");
    assert.equal(result.outcome.length, paid ? 1 : 2, "arbitration events");
    assert.ok(result.outcome.some((move) => move.text.includes("awarded")));
    if (paid) {
      assert.equal(saved.players[id].contract.years, age === 23 ? 2 : 1);
      assert.deepEqual(result.player, [foe.id, "club", paid], label + " signed award");
      if (label === "optional fits exactly") assert.equal(result.capSpace, base.config.minimum);
    } else {
      assert.deepEqual(result.player, [null, "free", null], label + " released player");
      assert.ok(result.outcome.some((move) => move.text.includes("released after")));
      assert.ok(result.capSpace >= base.config.minimum);
    }
    await load();
    await run("await resume()");
    assert.deepEqual(
      inspect(await run("return " + lookup)),
      result,
      label + " persisted after Continue",
    );
    console.log(
      label + ": " + result.player.slice(1).join(",") + "; cap space $" + result.capSpace,
    );
    await load();
  }
}

app
  .whenReady()
  .then(main)
  .then(
    () => app.exit(0),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
