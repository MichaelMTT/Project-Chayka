// After npm run build:game, run electron tests/electron/extensionOrder.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-extensions-")));
async function test() {
  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    show: false,
    webPreferences: { backgroundThrottling: false },
  });
  const wc = win.webContents,
    errors = [];
  wc.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  const run = (code) => wc.executeJavaScript(`(async()=>{${code}})()`);
  async function load() {
    await win.loadFile(path.resolve(__dirname, "../../dist/franchise/franchise.html"));
    await run(`
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async f=>{for(let i=0;i<600;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(0,500))};
window.button=t=>[...document.querySelectorAll(t==="Back"?"[data-player-back]":"button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
window.press=async t=>{await until(()=>button(t));button(t).click();await wait(100)};
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  await load();
  const { x } = await require("../fixtures/shortBracket.cjs")();
  const { addDays } = await import("../../src/renderer/sim/franchise/core.mts");
  const { sendDown } = await import("../../src/renderer/sim/franchise/market.mts");
  const l = sendDown(
    x.createLeague({
      ...x.defaultConfig(),
      clubs: 16,
      playoffClubs: 8,
      games: 60,
      seed: 5,
    }),
    "p5",
  ); // Leave room for a signing on the market.
  l.players.p17.request = { date: l.date, reason: "Wants a trade" };
  const unavailable = Object.values(l.players).find((p) => p.status === "free");
  l.talks[unavailable.id] = { until: addDays(l.date, 7), rounds: 1, patience: 0, on: l.date };
  let goalies = 0;
  for (const p of Object.values(l.players)) {
    if (p.clubId !== l.user || !p.contract) continue;
    // A scrolling Wings list and one remaining eligible goalie for the empty state.
    if (p.position === "C") p.alternate = "LW";
    p.contract.years = p.position === "G" && goalies++ > 0 ? 2 : 1;
  }
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(`
    await press("Continue"); await press("Contracts & Cap"); await press("Extensions");
    const position = document.querySelector("main .fx-actions select");
    position.value = "W";
    position.dispatchEvent(new Event("change", { bubbles: true }));
    let sheet = document.querySelector('.fx-sheet[aria-label="Extensions"]');
    sheet.querySelector("th button").click();
    await wait(150);
    const rows = () => [...sheet.querySelectorAll("tbody tr")];
    const index = rows().length - 4;
    const name = i => rows()[i].querySelector(".fx-name").textContent.trim();
    const next = name(index + 3);
    const blockedName = name(index + 1);
    const rejectedName = name(index + 2);
    const player = () => document.querySelector(".fx-playerpage h1")?.textContent;
    const backFocused = () => !!button("Back") && document.activeElement === button("Back");
    let scrollBefore;
    const open = async i => {
      const talk = rows()[i].querySelector("td:last-child button");
      talk.scrollIntoView({block:"center"});
      talk.focus();
      scrollBefore = sheet.scrollTop;
      talk.click();
      await until(backFocused);
      return talk;
    };
    // Visiting a player and leaving without an offer must not mark him reviewed.
    const untouched = await open(index + 3);
    const type = document.querySelector(".fx-pair option[value='Two-way']").parentElement;
    const choose = async value => {
      type.focus();
      type.value = value;
      type.dispatchEvent(new Event("change", { bubbles: true }));
      await wait(120);
    };
    await choose("Two-way");
    const pay = [...document.querySelectorAll(".fx-talks .fx-field input")];
    if (pay.length !== 2 || pay[0].ariaLabel !== "NHL cap hit per season" || pay[1].ariaLabel !== "AHL salary")
      throw Error("Expected NHL and AHL terms in reading order");
    for (const field of [type, ...pay]) {
      const r = field.getBoundingClientRect();
      if (document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !== field)
        throw Error("Extension field obscured");
    }
    await choose("One-way");
    if (pay[1].isConnected || document.activeElement !== type) throw Error("One-way focus or fields changed");
    // Applying explicitly replaces even an invalid draft, without submitting.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(pay[0], "abc");
    pay[0].dispatchEvent(new Event("input", { bubbles: true }));
    await until(() => !pay[0].validity.valid);
    document.querySelector(".fx-contract-advice summary").click();
    await press("Apply suggestion");
    const filled = document.querySelector('input[aria-label="NHL cap hit per season"]');
    if (!filled.validity.valid || document.querySelector(".fx-reply") || document.querySelector(".fx-contract-advice").open)
      throw Error("Advice did not replace the draft cleanly");
    await press("Back");
    await until(() => document.activeElement === untouched);
    const focusReturned = document.activeElement === untouched;
    const blocked = await open(index + 1);
    await press("Put on the trade block");
    await until(() => button("Take off the trade block"));
    await press("Back");
    await open(index + 2);
    const salary = document.querySelector('input[aria-label="NHL cap hit per season"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(salary, "${l.config.minimum}");
    salary.dispatchEvent(new Event("input", { bubbles: true }));
    await press("Send offer");
    await until(() => document.querySelector(".fx-playerpage").innerText.includes("ends negotiations"));
    await press("Back");
    for (const filter of ["D", "W"]) {
      position.value = filter;
      position.dispatchEvent(new Event("change", { bubbles: true }));
      await until(() => filter === "D" ? !blocked.isConnected : rows().length > index + 1 && name(index + 1) === blockedName);
    }
    const visible = rows()[index + 1].offsetParent && name(index + 2) === rejectedName && position.value === "W"
      && sheet.querySelector("th[aria-sort=ascending]")?.innerText === "Player";
    const talk = await open(index);
    await press("Send offer");
    await until(() => !talk.isConnected);
    const forward = document.querySelector(".fx-playerpage .fx-actions .primary");
    window.result = { next, actual: forward?.innerText, focusReturned, visible };
    forward.focus();
    forward.click();
    await until(backFocused);
    window.result.opened = player() === next;
    window.result.focusAfterNext = backFocused();
    window.result.end = button("No more unreviewed players ahead")?.disabled;
    await press("Previous extension");
    window.result.canRevisit = player() === rejectedName;
    await until(backFocused);
    window.result.scrollBefore = scrollBefore;
    window.checkReset = async () => {
      await press("Payroll");
      await press("Extensions");
      sheet = document.querySelector('.fx-sheet[aria-label="Extensions"]');
      sheet.querySelector("th button").click();
      await until(() => name(index) === blockedName);
      await open(index - 1);
      window.result.reset = !!button("Next unreviewed: " + blockedName);
      await press("Back");
      const filter = document.querySelector("main .fx-actions select");
      filter.value = "G";
      filter.dispatchEvent(new Event("change", { bubbles: true }));
      await until(() => rows().length === 1);
      const goalie = await open(0);
      await press("Send offer");
      // A big signing gets a page of its own first.
      await until(() => !goalie.isConnected || button("Continue"));
      if (button("Continue")) await press("Continue");
      await until(() => !goalie.isConnected);
      await press("Back");
      await until(() => !button("Back"));
      await until(() => document.activeElement === button("Extensions"));
      window.result.empty = !sheet.isConnected && filter.value === "G" && document.activeElement === button("Extensions");
    };
    window.backToList = async () => {
      await until(() => !button("Back"));
      await until(() => document.activeElement.closest("tr"));
      await until(() => document.activeElement.closest("tr[data-lit]"));
      const active = document.activeElement;
      const row = active.closest("tr");
      const maxScroll = sheet.scrollHeight - sheet.clientHeight;
      window.result.returnedTo = row?.querySelector(".fx-name")?.textContent.trim() ?? active.tagName;
      window.result.scrollAfter = sheet.scrollTop;
      window.result.maxScroll = maxScroll;
      window.result.lit = row?.hasAttribute("data-lit");
    };
  `);
  for (const type of ["keyDown", "keyUp"]) wc.sendInputEvent({ type, keyCode: "Space" });
  await run(`
    await backToList();
    if (button("Back")) throw Error("Space did not activate Back");
    await checkReset();
  `);
  const result = await run("return result");
  console.log(result);
  assert.equal(result.actual, "Next unreviewed: " + result.next);
  assert.equal(result.returnedTo, result.next);
  assert.ok(result.scrollBefore > 0 && result.scrollAfter > 0 && result.lit);
  assert.equal(result.scrollAfter, Math.min(result.scrollBefore, result.maxScroll));
  assert.ok(result.empty);
  assert.ok(result.opened && result.focusReturned && result.visible);
  assert.ok(result.focusAfterNext && result.end && result.canRevisit && result.reset);
  await run(`
    const filter=document.querySelector("main .fx-actions select");
    filter.value="D";filter.dispatchEvent(new Event("change",{bubbles:true}));
    const sheet=()=>document.querySelector(".fx-sheet[aria-label=Extensions]");
    await until(sheet);
    if(!sheet().querySelector("th:first-child[aria-sort=ascending]"))
      sheet().querySelector("th button").click();
    const row=id=>sheet().querySelector('tr[data-row="'+id+'"]');
    const talk=id=>row(id).querySelector("td:last-child button");
    const sign=async id=>{
      talk(id).focus();talk(id).click();
      await press("Send offer");
      await until(()=>!row(id));
      if(button("Continue")) await press("Continue");
    };
    // p17 is between these two, but his trade request rules out a renewal.
    await until(()=>row("p33")?.nextElementSibling===row("p17")&&row("p17")?.nextElementSibling===row("p15"));
    const next=row("p15").querySelector(".fx-name").innerText;
    await sign("p33");
    await until(()=>button("Next unreviewed: "+next));
    await press("Back");
    await until(()=>row("p15").contains(document.activeElement));
    await sign("p15");
    await press("Back");
    await until(()=>row("p17").contains(document.activeElement));

    await press("Free Agents & Waivers");await press("All free agents");
    const market=()=>document.querySelector('.fx-sheet[aria-label="Free agents"]');
    const willing=document.querySelector("button[data-key=talk]");
    willing.click();await wait(150);
    market().querySelector("th button").click();await wait(150);
    const rows=market().querySelectorAll("tbody tr");
    const from=rows[29].querySelector("td:last-child button"),following=rows[30];
    from.scrollIntoView({block:"center"});from.focus();
    const top=market().scrollTop;
    from.click();await press("Send offer");
    await until(()=>!from.isConnected);
    if(button("Continue")) await press("Continue");
    await press("Back");
    await until(()=>following.contains(document.activeElement)&&following.hasAttribute("data-lit"));
    if(!top||market().scrollTop!==top||willing.ariaPressed!=="true"||
       !market().querySelector("th:first-child[aria-sort=ascending]"))
      throw Error("Lost market filters, sort or scroll after signing");
  `);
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
