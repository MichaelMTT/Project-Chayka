// Native renderer and IndexedDB test. The fixture bundle is never part of the game.
const { app, BrowserWindow } = require("electron"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-guard-"));
app.setPath("userData", profile);
app.setPath("sessionData", profile);
app.disableHardwareAcceleration();
app
  .whenReady()
  .then(async () => {
    const { l, x, a, b, summer } = await require("../js/jobFixture.cjs")();
    const source = x.issueInvitation(l);
    const html = path.join(profile, "guard.html");
    fs.writeFileSync(
      html,
      '<!doctype html><script src="' +
        require("node:url").pathToFileURL(path.resolve("node_modules/guard/fixture.js")).href +
        '"></script>',
    );
    const w = new BrowserWindow({
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    const wc = w.webContents;
    const run = (s) => wc.executeJavaScript(s);
    const idle = async () => {
      for (let i = 0; i < 150; i++) {
        if (await run('!!window.ui && ui.useFranchise.getState().saveStatus==="Saved"')) return;
        await new Promise((r) => setTimeout(r, 30));
      }
      throw Error("Save unavailable");
    };
    await w.loadFile(html);
    assert.ok(await run("!!window.ui"));
    const install = async (league) => {
      await run("window.source=" + JSON.stringify(league) + ";ui.enter(source);true");
      await idle();
    };
    await install(source);
    assert.equal(
      await run(`(async()=>{const n=structuredClone(source);n.block.push("test");
 await db.saveLeague(n);
 try{await db.commitInvitation(source,source.employment.offer.id);return false}catch{return (await db.loadLeague(source.id)).block.includes("test")}})()`),
      true,
    );
    await run("ui.saveNow()");
    await idle();
    // Abort after the slot write is queued, before the index can commit.
    assert.equal(
      await run(`(async()=>{const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(v,...args){if(v?.snapshot?.tenures?.length===2){queueMicrotask(()=>this.transaction.abort());return;}return put.call(this,v,...args)};
 try{return await ui.changeClub(source,source.employment.offer.id)}finally{IDBObjectStore.prototype.put=put}})()`),
      false,
    );
    assert.ok(
      await run(
        `(async()=>ui.useFranchise.getState().league===source&&(await db.loadLeague(source.id)).user===source.user&&!(await db.listBackups(source.id)).some(b=>b.why==="appointment"))()`,
      ),
    );
    async function change() {
      const loaded = new Promise((resolve) => wc.once("did-finish-load", resolve));
      await run(`ui.askFirst({text:'test',yes:'yes',run:()=>{sessionStorage.setItem("bad","old command")}});window.old=ui.useFranchise.getState().ask.run;ui.useFranchise.setState({ask:null,draft:{id:"private"},reviewedExtensions:new Set(["private"]),trail:[{}]});
 ui.saveNow();void ui.changeClub(source,source.employment.offer.id);old();
 if(ui.act(l=>l)||ui.use(source))sessionStorage.setItem("bad","write");
 ui.enter(source);true`);
      await loaded;
      assert.equal(await run("sessionStorage.getItem('bad')"), null);
      assert.ok(
        await run(
          "!window.old&&!ui.useFranchise.getState().league&&!ui.useFranchise.getState().draft&&!ui.useFranchise.getState().trail.length&&!ui.useFranchise.getState().reviewedExtensions",
        ),
      );
      return run("db.loadLeague(" + JSON.stringify(l.id) + ")");
    }
    const next = await change();
    assert.equal(next.user, b);
    const stale = async (old) =>
      assert.equal(
        await run(
          "(async()=>{try{await db.saveLeague(" +
            JSON.stringify(old) +
            ");return false}catch{return true}})()",
        ),
        true,
      );
    await stale(source);
    summer(next, a);
    const back = x.issueInvitation(next);
    await install(back);
    assert.equal(await run("ui.use(" + JSON.stringify(source) + ")"), false);
    const again = await change();
    assert.equal(again.user, a);
    await stale(source);
    await stale(back);
    const check = await run(
      `(async()=>{const l=(await db.listLeagues())[0].league;const entry=(await db.listCareerIndex([{id:l.id,league:l}]))[0];return [l.user,entry.snapshot.seasons.map(s=>s.clubId),(await db.listBackups(l.id)).filter(b=>b.why==="appointment").length]})()`,
    );
    assert.deepEqual(check, [a, [a, b, a], 2]);
    await run("db.resetCareerIndex()");
    await stale(source);
    const restored = await run(
      "(async()=>{const l=(await db.listLeagues())[0].league;const copy=(await db.listBackups(l.id)).find(b=>b.why==='appointment'&&b.date===" +
        JSON.stringify(back.date) +
        ");const prior=await db.restore(copy.key);await db.saveLeague(prior);return (await db.loadLeague(l.id)).user})()",
    );
    assert.equal(restored, b);
    await stale(again);
    console.log(
      "A-B-A confirmed with two backups, stale commands, slot conflict, rollback, save queue and reload",
    );
    w.destroy();
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
