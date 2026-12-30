// Run from the project root with node tests/electron/runtimeMath.cjs.
// Build the real app in a temporary directory. Only this build exposes the store's
// reopen function so we can inspect the exact tape from IndexedDB.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const cases = [
  "power-play",
  "overtime",
  "shootout",
  "coached",
  "playoff",
  "divergence",
  "receiver",
  "archive",
];
function fixture(kind) {
  const suffix =
    kind === "archive"
      ? "0.25.0-coached"
      : kind === "divergence"
        ? "0.21.0-overtime"
        : "0.29.0-" + kind;
  const { setup, log } = require("../fixtures/engine/blue-line-live-" + suffix + ".json");
  return { setup, log };
}
// Also executed inside the sandboxed renderer. Chunk the frames so a complete
// game never needs to be serialized as a single giant string.
async function fingerprint(report, tape) {
  async function hash(value) {
    const data = new TextEncoder().encode(JSON.stringify(value));
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  const blocks = [];
  for (let i = 0; i < tape.frames.length; i += 500) {
    const frames = tape.frames.slice(i, i + 500);
    // Preserve the exact Float32 bits, including signed zero.
    blocks.push(
      await hash(
        frames.map(({ motion, ...frame }) => ({
          ...frame,
          motion: Array.from(new Uint32Array(motion.buffer, motion.byteOffset, motion.length)),
        })),
      ),
    );
  }
  return {
    score: report.score,
    finish: report.finish,
    report: await hash(report),
    events: await hash(tape.events),
    states: await hash(tape.states),
    frames: await hash(blocks),
  };
}
async function simulate(kind) {
  const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
  const { digest } = await import("../../src/renderer/sim/engine/digest.mts");
  const engine = engineFor({
    id: "blue-line-live",
    version: kind === "archive" ? "0.25.0" : "0.29.0",
  });
  const { setup, log } = fixture(kind);
  const session = await engine.open(setup, log);
  const tape = await session.advance(Infinity),
    report = session.report();
  session.close();
  assert.equal(digest(await engine.result(setup, log)), digest(report));
  return { report, proof: await fingerprint(report, tape) };
}
async function reference() {
  const { build } = await import("vite");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "chayka-math-"));
  const expected = {};
  for (const kind of cases) expected[kind] = (await simulate(kind)).proof;
  fs.writeFileSync(path.join(dir, "expected.json"), JSON.stringify(expected));
  await build({
    logLevel: "error",
    build: { outDir: path.join(dir, "app") },
    plugins: [
      {
        name: "runtime-reopen-test",
        enforce: "pre",
        transform(source, id) {
          if (id.replaceAll("\\", "/").endsWith("/src/renderer/sim/ui/store.ts"))
            return source + "\nglobalThis.testReopen = reopen;\n";
        },
      },
    ],
  });
  const child = require("node:child_process").spawnSync(require("electron"), [__filename, dir], {
    stdio: "inherit",
  });
  if (child.error) throw child.error;
  assert.equal(child.status, 0);
}
async function native(dir, BrowserWindow) {
  const expected = JSON.parse(fs.readFileSync(path.join(dir, "expected.json")));
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { recordWatched } = await import("../../src/renderer/sim/franchise/season.mts");
  const { archive } = await import("../../src/renderer/sim/franchise/replay.mts");
  for (const kind of cases) {
    const { setup, log } = fixture(kind);
    const { proof, report } = await simulate(kind);
    assert.deepEqual(proof, expected[kind], kind + " Electron main");
    const l = createLeague(
      kind === "receiver"
        ? { ...defaultConfig(), seed: 100 }
        : { ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 31 },
    );
    const g = l.schedule.find((game) => game.id === setup.matchId);
    l.user = g.home;
    l.date = g.date;
    const saved = recordWatched(l, g.id, report, setup);
    const recording = archive(saved, g, setup, log, report);
    const win = new BrowserWindow({
      show: false,
      width: 1024,
      height: 768,
      webPreferences: { partition: "math-" + kind, backgroundThrottling: false },
    });
    const wc = win.webContents,
      errors = [];
    wc.on("console-message", (e) => {
      if (e.level === "error") errors.push(e.message);
    });
    const run = (code) => wc.executeJavaScript("(async()=>{" + code + "})()");
    async function load() {
      await win.loadFile(path.join(dir, "app/franchise.html"));
      await run(`window.until=async f=>{for(let i=0;i<500;i++){if(f())return;await new Promise(r=>setTimeout(r,50))}throw Error(document.body.innerText.slice(0,400))};
 window.button=t=>[...document.querySelectorAll("button")].find(b=>b.offsetParent&&!b.disabled&&b.textContent.trim()===t);
 window.press=async t=>{await until(()=>button(t));button(t).click()};
 await until(()=>button("Continue")||document.body.innerText.includes("No careers yet"))`);
    }
    try {
      await load();
      await run(`await new Promise((resolve,reject)=>{
 const req=indexedDB.open("project-chayka",1);
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const tx=req.result.transaction(["careers","games"],"readwrite");
 tx.objectStore("careers").add(${JSON.stringify(saved)});
 tx.objectStore("games").add(${JSON.stringify(recording)});
 tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)}})`);
      await load();
      const scoreId = JSON.stringify("home-score-" + g.id);
      const got =
        await run(`await press("Continue");await until(()=>document.getElementById(${scoreId})?.offsetParent);
 const m=await window.testReopen(${JSON.stringify(g.id)},{mode:"Instant"});
 try{return await (${fingerprint.toString()})(m.report,m.tape)}finally{m.close()}`);
      assert.deepEqual(got, proof, kind + " bundled renderer");
      await run(
        `document.getElementById(${scoreId}).click();await press("Watch the game");await until(()=>document.body.innerText.includes("20:00"));await press("Back");await until(()=>button("Watch the game"))`,
      );
      assert.deepEqual(errors, []);
      console.log(
        kind,
        proof.finish,
        proof.score.join("-"),
        proof.frames.slice(0, 16),
        "matched and reopened",
      );
    } finally {
      win.destroy();
    }
  }
}
if (process.versions.electron) {
  const { app, BrowserWindow } = require("electron");
  const dir = process.argv[2];
  app.setPath("userData", fs.mkdtempSync(path.join(dir, "profile-")));
  app.on("window-all-closed", () => {});
  app
    .whenReady()
    .then(() => native(dir, BrowserWindow))
    .then(
      () => app.exit(0),
      (e) => {
        console.error(e);
        app.exit(1);
      },
    );
} else
  reference().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
