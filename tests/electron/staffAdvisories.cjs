// After a game build, run with Electron. Uses a disposable generated career and simulated usage.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const art = require("../../src/main/chayka-art.cjs");
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-238-"));
app.setPath("userData", dir);
async function test() {
  console.log(dir);
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    useContentSize: true,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      preload: path.resolve(__dirname, "../../src/main/chayka-preload.cjs"),
    },
  });
  const wc = win.webContents,
    errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") {
      errors.push(e.message);
      console.log(e.message);
    }
  });
  art.start(win);
  ipcMain.handle("beta:action", () => null);
  const run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
 window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.until=async f=>{for(let i=0;i<90;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(-760))};
 window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&b.textContent.trim().toLowerCase()===t.toLowerCase());
 window.press=async t=>{await until(()=>button(t));button(t).click();await wait(120)};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }

  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "lines", "plans", "staffMarket", "staffBadges", "storage"].map(
        (k) => import("../../src/renderer/sim/franchise/" + k + ".mts"),
      ),
    )),
  );
  let l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
  const club = x.clubOf(l, l.user);
  club.lines = x.bestLines(l, club);
  const id = club.lines.forwards[2].find((id) => x.canPlan(l, l.players[id]));
  l = x.savePlan(l, id, { where: "club", target: 18 });
  const game = l.schedule.find((g) => g.home === l.user || g.away === l.user);
  for (let i = 0; i < 10; i++) {
    l.date = x.addDays(l.date, 1);
    x.watchPlans(l, "club", game, {
      final: { players: { [id]: { toi: 720 } }, goalies: ["a", "b"] },
      injuries: [],
    });
  }
  function selectFixtureBadge(s) {
    for (let i = 1; i <= 1000; i++) {
      s.id = "fiction-" + s.role + "-" + (s.clubId ? "post" : "candidate") + i;
      if (x.staffBadge(l, s)) return s;
    }
    throw Error("missing fixture");
  }
  const own = (role) =>
    selectFixtureBadge(l.staff.find((s) => s.clubId === l.user && s.role === role));
  const coach = own("Assistant coach"),
    net = own("Goalie coach");
  const applicant = selectFixtureBadge(
    l.staff.find((s) => !s.clubId && s.role === "Assistant coach"),
  );
  coach.name = "Miles Greer";
  applicant.name = "Alexei Frost";
  applicant.rating = 89;
  const [first] = club.lines.goalies,
    other = l.clubs.find((c) => c.id !== l.user).id;
  const next = { home: l.user, away: other, date: l.date, id: "upcoming" };
  l.schedule = [
    ...Array.from({ length: 6 }, (_, i) => ({
      ...next,
      date: x.addDays(l.date, -11 + i * 2),
      id: "played" + i,
      result: {
        goalies: [first, x.roster(l, other).find((p) => p.position === "G").id],
        score: [2, 1],
        finish: "Regulation",
        shots: [29, 31],
        engine: "synthetic",
        preview: false,
        byPeriod: [
          [1, 0, 1],
          [0, 1, 0],
        ],
        stars: [],
        goals: [],
      },
    })),
    next,
  ];
  for (const s of [coach, net]) assert.ok(x.badgeReview(l, s.id));
  x.checkLeague(structuredClone(l));
  await load();
  await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  const snap = async (width) => {
    const pic = await wc.capturePage({ stayHidden: true });
    fs.writeFileSync(path.join(dir, width + ".png"), pic.toPNG());
    fs.writeFileSync(path.join(dir, width + "-check.png"), pic.resize({ width: 780 }).toPNG());
  };

  await load();
  await run(
    'await press("Continue");await press("Staff & Ownership");await press("Staff");await wait(450)',
  );

  const key = async (keyCode) => {
    wc.sendInputEvent({ type: "keyDown", keyCode });
    if (keyCode === "Enter") wc.sendInputEvent({ type: "char", keyCode: "\r" });
    wc.sendInputEvent({ type: "keyUp", keyCode });
    await run("await wait(250)");
  };
  await run(`window.service=()=>[...document.querySelectorAll('button.staff-service')].find(b=>b.getAttribute("aria-label").includes('Alexei Frost'));
 await until(()=>service());await wait(1400);`);
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
  ]) {
    win.setContentSize(width, height);
    await run(
      `await until(()=>innerWidth===${width});await wait(550);service().scrollIntoView({block:"nearest"});`,
    );
    for (const tag of ["Shift Review", "Rest Window"]) {
      const box = await run(
        `const d=[...document.querySelectorAll(".fx-staff .staff-advice")].find(n=>n.innerText.includes("${tag}"));d.parentNode.scrollIntoView({block:"center"});await wait(270);return [d.innerText,d.scrollWidth-d.clientWidth,d.getBoundingClientRect().bottom,document.scrollingElement.scrollWidth-innerWidth]`,
      );
      console.log(width, tag, box.slice(1));
      assert.ok(box[1] <= 2 && box[3] <= 2 && box[2] <= height);
      assert.ok(box[0].includes(tag === "Shift Review" ? "Largest cut" : "Next starter"));
      await snap(width + (tag === "Shift Review" ? "-shift" : "-rest"));
    }
    await run("service().focus()");
    await key("Enter");
    assert.ok(await run('return !!document.querySelector(":popover-open")'));
    const info = await run(
      'return document.querySelector(".staff-service-info:popover-open")?.innerText',
    );
    assert.match(info || "", /per season/);
    assert.match(info, /over budget/);
    await snap(width + "-cost");
    await key("Escape");
    assert.ok(
      await run(
        'return !document.querySelector(":popover-open") && document.activeElement===service()',
      ),
    );
    await run(
      'service().closest("tr").querySelector("td:last-child button").click();await wait(320)',
    );
    assert.ok(
      await run(
        'return document.querySelector(".fx-stafftalks").innerText.includes("Shift Review")',
      ),
    );
    await snap(width + "-offer");
    await run('document.querySelector(".fx-stafftalks button").click();await wait(350)');
  }

  const prior = l.schedule.at(-2).result;
  delete prior.goalies;
  assert.equal(x.badgeReview(l, net.id), null);
  assert.deepEqual(errors, []);
}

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
