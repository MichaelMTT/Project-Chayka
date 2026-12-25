const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const path = require("node:path"),
  fs = require("node:fs/promises");
const { spawn } = require("node:child_process");
const runtime = path.join(__dirname, "runtime");
const portable = require("node:fs").existsSync(
  path.join(runtime, "python.exe"),
);
if (portable) {
  process.env.PATH = runtime + path.delimiter + process.env.PATH;
  process.env.BLUE_POWERSHELL = path.join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
}
// Development helpers launched with py must use the same ABI as the service.
if (!portable && process.platform === "win32") {
  process.env.VIRTUAL_ENV = path.join(__dirname, ".venv");
}
let child, snapshot, folder;
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => child?.stdin.end());
app
  .whenReady()
  .then(async () => {
    // A standalone career must never need the native-save service or game files.
    if (process.argv.includes("--standalone") || process.argv.includes("--standalone-smoke")) {
      const smoke = process.argv.includes("--standalone-smoke");
      const win = new BrowserWindow({
        width: 1360, height: 850, minWidth: 940, minHeight: 640,
        show: !smoke, backgroundColor: "#09121e", autoHideMenuBar: true,
        webPreferences: { sandbox: true, partition: smoke ? "standalone-test" : undefined },
      });
      win.webContents.setWindowOpenHandler(() => ({action:"deny"}));
      win.webContents.on("will-navigate", e => e.preventDefault());
      await win.loadFile(path.join(__dirname,"dist/index.html"), {query:{career:"yes"}});
      if (smoke) {
        const passed = await win.webContents.executeJavaScript(`(async()=>{
          const wait=()=>new Promise(r=>setTimeout(r,100));
          const click=async(text)=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text);if(!b||b.disabled)throw Error('Missing '+text);b.click();await wait();};
          for(let i=0;i<50&&!document.querySelector('.sa-start');i++)await wait();
          await click('Start career');await click('Watch match');await click('Play match');await wait();await click('Pause');await click('Skip to result');await click('Record result');
          await click('Simulate remaining round');await click('Standings');
          const c=JSON.parse(localStorage.getItem('blue-line-standalone-career-v1'));
          return c.results.length===3&&document.querySelectorAll('tbody tr').length===6&&!window.ice;
        })()`);
        console.log("Standalone smoke:",passed);
        app.exit(passed?0:1);
      }
      return;
    }
    const token = require("node:crypto").randomBytes(32).toString("hex");
    child = spawn(
      portable
        ? path.join(runtime, "python.exe")
        : path.join(__dirname, ".venv/Scripts/python.exe"),
      ["service.py"],
      {
        cwd: __dirname,
        windowsHide: true,
        stdio: ["pipe", "pipe", "inherit"],
        env: {
          ...process.env,
          ICE_TOKEN: token,
          ICE_DB: path.join(app.getPath("userData"), "history.db"),
        },
      },
    );
    const port = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", () => reject(Error("Backend stopped")));
      require("node:readline")
        .createInterface({ input: child.stdout })
        .once("line", resolve);
    });
    if (!/^\d+$/.test(port)) throw Error("Invalid service port");
    const locations = await require("./paths.cjs").setup(require("electron"));
    if (
      locations.saves &&
      (await fs.readdir(locations.saves).catch(() => [])).some((n) =>
        n.startsWith(".blue-"),
      )
    ) {
      const res = await fetch("http://127.0.0.1:" + port + "/recover", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ folder: locations.saves }),
      });
      const result = await res.json();
      if (!res.ok || result.length)
        await dialog.showMessageBox({
          message: res.ok
            ? "Recovered original slots: " + result.join(", ")
            : result.detail,
        });
    }
    require("./media.cjs").install(require("electron"), () => ({
      snapshot,
      locations,
      folder,
    }));
    const archive = require("./progress.cjs").archive(
      path.join(app.getPath("userData"), "checkpoints"),
    );
    ipcMain.handle("history", () => archive.list());
    let writePhase = "";
    let writing = false,
      exportJob;
    const trialBusy = require("./trial.cjs").install(
      require("electron"),
      () => ({ snapshot: writing ? null : snapshot, folder, locations }),
      archive,
      async (dir, league, sameDay = false, plan) => {
        const res = await fetch("http://127.0.0.1:" + port + "/trial", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            folder: dir,
            sameDay,
            before: league.overview.simulationDate,
            team: league.controlledTeam,
            version: league.version,
          }),
        });
        const result = await res.json();
        if (!res.ok) throw Error(String(result.detail));
        const finalGames = new Map(
          result.overview.season.games
            .filter((g) => g.result)
            .map((g) => [g.day + ":" + g.teams.join(","), g.result]),
        );
        for (const game of league.overview.season.games) {
          if (
            game.result &&
            JSON.stringify(game.result) !==
              JSON.stringify(
                finalGames.get(game.day + ":" + game.teams.join(",")),
              )
          )
            throw Error(
              "A previously completed game differs. Check the trial slot.",
            );
        }

        const prior = new Set(
          league.overview.season.games
            .filter((g) => g.result)
            .map((g) => g.day + ":" + g.teams.join(",")),
        );
        const games = result.overview.season.games.filter(
          (g) => g.result && !prior.has(g.day + ":" + g.teams.join(",")),
        );
        if (sameDay && games.length)
          throw Error("Management saves cannot add completed games.");
        if (
          plan?.dest != null &&
          !result.players.some(
            (p) =>
              p.playerId === plan.playerId &&
              p.team === plan.dest &&
              p.owner === plan.owner,
          )
        )
          throw Error("The saved roster does not contain the requested move.");
        if (plan && result.version === league.version)
          throw Error("No save changes detected.");
        await archive.save(dir, result, league.version);
        const club = games.filter((g) =>
          g.teams.includes(league.controlledTeam),
        );
        const summary = club
          .map(
            (g) =>
              result.teams[g.teams[1]] +
              " " +
              g.result.away +
              " at " +
              result.teams[g.teams[0]] +
              " " +
              g.result.home +
              " (" +
              g.result.finish +
              ")",
          )
          .join(", ");
        await fs.writeFile(
          path.join(dir, "../../../trial-results.json"),
          JSON.stringify(result, null, 2),
        );
        return {
          next: result.version,
          message:
            "Test copy verified through " +
            result.overview.simulationDate +
            ". " +
            games.length +
            " new NHL results. " +
            (summary || "No new game for your team."),
        };
      },
    );
    let operations = 0;
    const operation = (key, fn) =>
      ipcMain.handle(key, async (...args) => {
        if (writing) throw Error("Save replacement in progress.");
        operations++;
        try {
          return await fn(...args);
        } finally {
          operations--;
        }
      });
    app.on("before-quit", (event) => {
      if (writing) event.preventDefault();
    });
    require("./updates.cjs").install(
      require("electron"),
      () => writing || operations > 0 || trialBusy(),
    );
    function eligibility(version) {
      const active = !!(
        snapshot &&
        snapshot.version === version &&
        !snapshot.isTestCopy &&
        folder &&
        locations.saves &&
        /^BeAGM(?:[0-9]|10|11)$/.test(snapshot.slot) &&
        path.resolve(folder).toLowerCase() ===
          path.resolve(locations.saves, snapshot.slot).toLowerCase()
      );
      return {
        active,
        canApply:
          active &&
          exportJob?.version === version &&
          exportJob?.slot === snapshot.slot,
      };
    }
    async function writeSlot(action, version, job) {
      const response = await fetch("http://127.0.0.1:" + port + "/slot", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ folder, version, action, job }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.detail);
      if (action !== "list") {
        snapshot = null;
        exportJob = null;
      }
      return data;
    }
    ipcMain.handle("slot", async (_, action, version, job) => {
      if (action === "availability")
        return { ...eligibility(version), writePhase };
      if (!["list", "restore", "apply"].includes(action))
        throw Error("Unknown slot operation.");
      if (writing || operations || trialBusy())
        throw Error("A franchise operation is running.");
      if (
        !snapshot ||
        snapshot.version !== version ||
        !folder ||
        !locations.saves ||
        path.resolve(folder).toLowerCase() !==
          path.resolve(locations.saves, snapshot.slot).toLowerCase()
      )
        throw Error("Open a manual slot from the configured save folder.");
      if (
        action === "apply" &&
        (!exportJob ||
          exportJob.version !== version ||
          exportJob.slot !== snapshot.slot)
      )
        throw Error("Export a verified copy first.");
      writing = true;
      try {
        if (action !== "list") {
          const confirmation = await dialog.showMessageBox({
            type: "warning",
            buttons: [
              "Cancel",
              action === "apply" ? "Apply verified export" : "Restore backup",
            ],
            cancelId: 0,
            defaultId: 0,
            message: "Replace " + snapshot.slot + "?",
            detail:
              (action === "apply"
                ? "Export " + exportJob.job
                : "Backup " + job) +
              ". Close the game first. Blue Line will back up the current slot and verify the replacement. Reopen the franchise through Load afterwards.",
          });
          if (!confirmation.response) return null;
        }
        return await writeSlot(
          action,
          version,
          action === "apply" ? exportJob.job : job || "",
        );
      } finally {
        writing = false;
      }
    });
    operation("lineupReview", async (_, version, raw) => {
      if (!snapshot || version !== snapshot.version || typeof raw !== "string" ||
          Buffer.byteLength(raw, "utf8") > 65536)
        throw Error("Use a current lineup draft up to 64 KiB.");
      const response = await fetch("http://127.0.0.1:" + port + "/lineup/review", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ version, raw }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.detail || "Lineup review failed.");
      if (snapshot?.version !== version) throw Error("Reload the current franchise.");
      return result;
    });
    async function edit(action, payload, quiet = false) {
      if (
        !snapshot ||
        !["fields", "preview", "export"].includes(action) ||
        payload.version !== snapshot.version
      )
        throw Error("Reload the current snapshot.");
      const response = await fetch(
        "http://127.0.0.1:" + port + "/edit/" + action,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw Error(
          typeof result.detail === "string"
            ? result.detail
            : "Invalid player edits",
        );
      if (action === "export")
        exportJob = {
          job: path.basename(path.dirname(result.folder)),
          version: payload.version,
          slot: snapshot.slot,
        };
      if (!quiet && action === "export" && !process.argv.includes("--smoke"))
        require("electron").shell.showItemInFolder(
          path.join(result.folder, "DATA"),
        );
      return result;
    }
    operation("edit", async (_, action, payload) => {
      if (action !== "overwrite") return edit(action, payload);
      if (operations !== 1 || trialBusy())
        throw Error("Wait for the current operation to finish.");
      if (!payload?.ticket || !eligibility(payload.version).active)
        throw Error("Review changes on an active manual slot first.");
      writing = true;
      const slot = snapshot.slot;
      try {
        writePhase = "1 of 3 · Building and verifying the edited copy";
        const saved = await edit("export", payload, true);
        writePhase = "2 of 3 · Backing up and verifying the replacement";
        const applied = await writeSlot(
          "apply",
          payload.version,
          path.basename(path.dirname(saved.folder)),
        );
        try {
          writePhase = "3 of 3 · Refreshing the saved franchise";
          const league = await readFolder(folder, null);
          if (league.version !== applied.version)
            throw Error("Slot changed after verification.");
          return { ...saved, league, backup: applied.backup };
        } catch {
          throw Error(
            "Saved " +
              slot +
              " with backup " +
              applied.backup +
              ". Reload the slot before editing again.",
          );
        }
      } finally {
        writePhase = "";
        writing = false;
      }
    });
    operation("slots", async (_, inspect) => {
      if (!locations.saves) return [];
      if (inspect === "reveal") {
        await require("electron").shell.openPath(locations.saves);
        return [];
      }
      const response = await fetch("http://127.0.0.1:" + port + "/slots", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ folder: locations.saves, inspect }),
      });
      if (!response.ok) throw Error("Check the save folder in Settings.");
      return response.json();
    });
    operation("open", async (_, refresh) => {
      if (writing || trialBusy())
        throw Error("Finish the current operation before switching saves.");
      const selected =
        locations.saves &&
        typeof refresh === "string" &&
        /^BeAGM[0-9]+$/.test(refresh)
          ? path.join(locations.saves, refresh)
          : null;
      const target =
        !selected && typeof refresh === "string"
          ? await archive.verify(refresh)
          : null;
      const dir = selected
        ? selected
        : target
          ? target.folder
          : refresh
            ? folder
            : process.argv.includes("--smoke")
              ? process.argv.at(-1)
              : (
                  await dialog.showOpenDialog({
                    defaultPath: path.join(locations.saves),
                    properties: ["openDirectory"],
                  })
                ).filePaths[0];
      if (!dir) return;
      return readFolder(dir, target);
    });
    async function readFolder(dir, target) {
      const response = await fetch("http://127.0.0.1:" + port + "/import", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ folder: dir }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.detail);
      if (target && target.id !== data.version)
        throw Error("Checkpoint changed during read");
      folder = dir;
      data.isTestCopy = path
        .relative(path.join(__dirname, "trials"), dir)
        .split(path.sep)[0]
        .startsWith("blueline-");
      data.isTestCopy ||=
        !!target ||
        path.dirname(path.dirname(dir)) ===
          path.join(app.getPath("userData"), "checkpoints");
      snapshot = data;
      return data;
    }
    operation("export", async () => {
      if (!snapshot) return;
      const { filePath } = await dialog.showSaveDialog({
        defaultPath: "league.json",
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!filePath) return;
      if (!filePath.endsWith(".json")) throw Error("Choose a .json filename");
      await fs.writeFile(filePath, JSON.stringify(snapshot, null, 2), {
        flag: "wx",
      });
      return filePath;
    });
    const win = new BrowserWindow({
      width: 1360,
      height: 850,
      minWidth: 940,
      minHeight: 640,
      backgroundColor: "#09121e",
      autoHideMenuBar: true,
      webPreferences: {
        partition: process.argv.includes("--smoke") ? "smoke" : undefined,
        sandbox: true,
        preload: path.join(__dirname, "preload.cjs"),
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    if (process.argv.includes("--home")) {
      folder = path.join(
        locations.saves,
        process.argv.includes("--october") ? "BeAGM8" : "BeAGM0",
      );
    }
    if (process.argv.includes("--latest-checkpoint")) {
      const [latest] = await archive.list();
      if (latest) folder = (await archive.verify(latest.id)).folder;
    }
    const testArg = process.argv.find((arg) => arg.startsWith("--trial-slot="));
    if (testArg) {
      const relative = testArg.slice("--trial-slot=".length);
      if (!/^blueline-[a-f0-9]{32}\/BeAGM[0-9]+$/.test(relative))
        throw Error("Bad trial path");
      const [trial, slot] = relative.split("/");
      folder = path.join(
        __dirname,
        "trials",
        trial,
        "_SaveData",
        "PPSA34063",
        slot,
      );
    }
    await win.loadFile(path.join(__dirname, "dist/index.html"), {
      query: { home: folder ? "yes" : "no" },
    });
    if (process.argv.includes("--smoke")) {
      const ok = await win.webContents.executeJavaScript(`(async()=>{
      if(!location.search.includes('home=yes')) Array.from(document.querySelectorAll('header button')).find(b=>b.textContent.trim()==='Open franchise').click()
      for(let i=0;i<600;i++){
        await new Promise(r=>setTimeout(r,100))
        if(document.querySelector('.dashboard')){
          if(!['Ottawa Senators','October 22, 2026','Belleville Senators','Stephen Halliday','88 games','6–3–1','Anton Wahlberg','Carter Yakemchuk'].every(v=>document.body.innerText.includes(v)))return false
          const range=document.querySelector('select[aria-label="Schedule range"]')
          range.value='Results'
          range.dispatchEvent(new Event('change',{bubbles:true}))
          await new Promise(r=>setTimeout(r,200))
          if(!['W 8–3','W 4–2','L 2–3 SO','W 5–4 OT'].every(v=>document.body.innerText.includes(v)))return false
          if(document.querySelectorAll('.recharts-bar-rectangle').length===0)continue
          const first=document.querySelector('.person')
          const name=first.querySelector('strong').lastChild.textContent
          first.click()
          await new Promise(r=>setTimeout(r,300))
          const pause=()=>new Promise(r=>setTimeout(r,300))
          const tab=async name=>{Array.from(document.querySelectorAll('header button')).find(b=>b.innerText===name).click();await pause()}
          const check=(name,ok)=>{if(!ok)throw Error('Failed '+name+' '+document.querySelectorAll('main tbody tr').length+' '+document.body.innerText.slice(0,650))}
          const has=text=>document.body.innerText.includes(text)
          const change=async(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));await pause()}
          check('profile',document.querySelector('dialog h1')?.innerText===name)
          for(const [tabName, expected] of [['Statistics','Season statistics'],['Player attributes','Attributes'],['Portrait','Blue Line only'],['Overview','Born']]){
            const control=Array.from(document.querySelectorAll('.profileNav button')).find(b=>b.textContent===tabName)
            check(tabName,!!control)
            control.click()
            await pause()
            check(tabName+' content',document.querySelector('dialog > section:not(.editbox):not([hidden])')?.textContent.includes(expected))
          }
          document.querySelector('dialog button').click()
          await pause()
          await tab('Results')
          check('roster tools collapsed',!document.querySelector('.secondaryTools details[open]') && document.querySelector('.secondaryTools')?.textContent.includes('Open roster copy in Faceoff')&&!document.querySelector('main').textContent.includes('Import same-day edits'))
          check('no game launch controls',!document.querySelector('main').textContent.includes('Advance one day')&&!has('Simulate and save'))
          const apply = Array.from(document.querySelectorAll('main button')).find(b=>b.innerText==='Apply latest export')
          check('no export to apply',has('Active save ·') ? apply?.disabled : !apply)
          check('completed games',has('Save matches this snapshot')&&document.querySelectorAll('main tbody tr').length===14)
          await tab('Roster')
          check('NHL',document.querySelectorAll('main tbody tr').length===23)
          check('line units',Array.from(document.querySelectorAll('main details')).find(el=>el.querySelector('summary')?.textContent.startsWith('Line combinations'))?.querySelectorAll('select').length===38)
          const tim=Array.from(document.querySelectorAll('tbody button')).find(el=>el.innerText.includes('Tim St'))
          tim.click()
          await pause()
          const editButton=()=>Array.from(document.querySelectorAll('dialog button')).find(b=>b.innerText==='Edit player')
          check('editor button',!!editButton())
          editButton().click()
          await pause()
          const button=label=>Array.from(document.querySelectorAll('dialog button')).find(b=>b.innerText.startsWith(label))
          for(let i=0;i<10&&!button('Attributes');i++)await pause()
          check('attributes',!!button('Attributes'))
          button('Attributes').click()
          await pause()
          const speed=Array.from(document.querySelectorAll('.editgrid label')).find(l=>l.innerText.startsWith('Speed')).querySelector('input')
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(speed,'94')
          speed.dispatchEvent(new Event('input',{bubbles:true}))
          await pause()
          button('Review changes').click()
          for(let i=0;i<20&&!button('Overwrite');i++)await pause()
          check('verified preview',!!button('Overwrite')&&has('1 growth values'))
          check('save choices',Array.from(document.querySelectorAll('.saveActions button')).map(b=>b.innerText).join(',')==='Overwrite,Export,Cancel')
          button('Cancel').click()
          await pause()
          check('cancel returns to edits',!button('Overwrite')&&speed.value==='94')
          check('dirty state',document.querySelector('.editbox')?.dataset.dirty==='true')
          button('Reset all').click()
          await pause()
          check('reset state',document.querySelector('.editbox')?.dataset.dirty==='false')
          check('details',has('Playmaker')&&has('Deking')&&has('Germany')&&has('Elite potential'))
          document.querySelector('dialog button').click()
          await pause()
          const assignment=()=>document.querySelector('select[aria-label^="Assignment for Tim St"]')
          if(assignment()?.value===''){
            await change(assignment(),'AHL')
            check('assignment',document.querySelectorAll('main tbody tr').length===22)
            await tab('Salary cap')
            await change(document.querySelector('[aria-label="Cap scenario"]'),'Local plan')
            check('planned hit',!document.querySelector('.summary').innerText.includes('$97,770,000'))
            await tab('Roster')
            Array.from(document.querySelectorAll('main button')).find(b=>b.innerText.startsWith('AHL ')).click()
            await pause()
            await change(assignment(),'')
          }
          await tab('Salary cap')
          check('salary',has('$97,770,000')&&has('$104,000,000')&&has('2026/27'))
          await tab('Statistics')
          check('skaters',has('621 team stat lines'))
          await change(document.querySelector('[aria-label="Player group"]'),'Goalies')
          check('goalies',has('Linus Ullmark')&&has('0.927'))
          await change(document.querySelector('[aria-label="Player group"]'),'Teams')
          const statsRows='main > section.sheet > table > tbody'
          check('team results',document.querySelectorAll(statsRows+' tr').length===32)
          const ott=Array.from(document.querySelectorAll(statsRows+' button')).find(b=>b.innerText==='Ottawa Senators')
          check('team rates',ott.closest('tr').innerText.includes('2.70'))
          ott.click()
          await pause()
          check('Ottawa scoring',document.querySelector(statsRows+' tr').innerText.includes('Tim St'))
          Array.from(document.querySelectorAll('header button')).find(b=>b.innerText==='League').click()
          await new Promise(r=>setTimeout(r,300))
          const input=document.querySelector('main input')
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Granlund')
          input.dispatchEvent(new Event('input',{bubbles:true}))
          await new Promise(r=>setTimeout(r,300))
          return document.body.innerText.includes('Granlund') && document.body.innerText.includes('ANNUAL SALARY')
        }
      }
      return false
    })()`);
      console.log("Viewer smoke:", ok);
      child.stdin.end();
      child.once("exit", () => app.exit(ok ? 0 : 1));
    }
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
