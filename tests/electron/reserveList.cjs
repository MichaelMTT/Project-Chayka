// Run after npm run build:game with electron tests/electron/reserveList.cjs
// and again with --full to check the last reserve slot and a blocked offer.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-reserve-")));
async function test() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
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
window.until=async f=>{for(let i=0;i<180;i++){if(f())return;await wait(50)}throw Error(document.body.innerText.slice(-1200))};
window.button=t=>[...document.querySelectorAll(t==="Back"?"[data-player-back]":"button")].find(b=>b.offsetParent&&b.textContent.trim()===t);
window.press=async t=>{await until(()=>button(t));button(t).click();await wait(100)};
await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
  }
  await load();

  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "market", "storage"].map(
        (k) => import("../../src/renderer/sim/franchise/" + k + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    seed: 26,
  });
  const p = l.players.p282;
  p.firstDeal = { age: 20, season: l.season };
  const count = process.argv.includes("--full") ? 90 : 89;
  for (let i = x.payroll(l, l.user).reserveCount; i < count; i++) {
    const id = "reserve-" + i;
    l.players[id] = {
      ...structuredClone(p),
      id,
      status: "rights",
      clubId: l.user,
      name: "Test " + i,
    };
  }
  assert.equal(x.payroll(l, l.user).count, 23);
  assert.equal(x.payroll(l, l.user).reserveCount, count);
  await run(`await new Promise((resolve,reject)=>{
const req=indexedDB.open("project-chayka",1);
req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const tx=req.result.transaction("careers","readwrite");tx.objectStore("careers").add(${JSON.stringify(l)});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
  await load();
  await run(`

  await press("Continue"); await press("Free Agents & Waivers");await press("All free agents");
  const find=()=>[...document.querySelectorAll('tbody tr')].find(r=>r.innerText.includes('Noah Hartwick'));
  await until(find);[...find().querySelectorAll('button')].find(b=>b.innerText.trim()==='Negotiate').click();
  await until(()=>document.querySelector('.fx-talks'));
  if (${count}===90) {
    await until(()=>document.querySelector('.fx-talks').innerText.includes("90 players"));
    if(button('Send offer'))throw Error('Unexpected offer button');
  } else {
    await until(()=>button("Send offer"));
    if(!button('Send offer').disabled)throw Error('NHL not blocked');
    const select=label=>[...document.querySelectorAll('.fx-talks label')].find(r=>r.innerText.includes(label)).querySelector('select');
    const type=select('Contract type');type.value='Two-way';type.dispatchEvent(new Event('change',{bubbles:true}));
    await until(()=>!button('Send offer').disabled);
    if(select('Initial assignment').value!=='AHL')throw Error('No AHL default');
    await press("Send offer");
    const counter=()=>[...document.querySelectorAll('.fx-reply button')].find(b=>b.textContent.startsWith('Use '));
    await until(counter);counter().click();
    await wait(100);
    if(select('Initial assignment').value!=='AHL')throw Error('Counter lost AHL selection');
    await press("Send offer");
    await until(()=>document.body.innerText.includes('reports to the AHL'));
    await wait(1200);
  }
  `);
  const saved = await run(`return await new Promise((resolve,reject)=>{
    const req=indexedDB.open('project-chayka',1);req.onsuccess=()=>{const q=req.result.transaction('careers','readonly').objectStore('careers').getAll();q.onsuccess=()=>resolve(q.result[0]);q.onerror=()=>reject(q.error)};});`);
  const n = x.checkLeague(saved),
    q = n.players[p.id],
    cap = x.payroll(n, n.user);
  console.log({
    count,
    nhl: cap.count,
    reserve: cap.reserveCount,
    status: q.status,
    contract: q.contract,
  });
  assert.equal(cap.count, 23);
  assert.equal(cap.reserveCount, 90);
  assert.equal(q.status, count === 90 ? "free" : "minors");
  if (count === 89) assert.deepEqual([q.contract.salary, q.contract.minorSalary], [900000, 218750]);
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
