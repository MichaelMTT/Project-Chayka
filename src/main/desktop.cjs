const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const path = require("node:path"),
  fs = require("node:fs/promises");
const { spawn } = require("node:child_process");
// The packaged app keeps the same folders as the repository.
const root = path.resolve(__dirname, "../..");
const runtime = path.join(root, "runtime");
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
  process.env.VIRTUAL_ENV = path.join(root, ".venv");
}
let child, snapshot, folder;
const franchisePage = path.join(root, "dist/franchise/franchise.html");
/** Blue Line's own franchise and matches. They need no save, game or Python service. */
async function openAlone(file, query) {
  const win = new BrowserWindow({
    width: 1440, height: 940, minWidth: 940, minHeight: 640,
    backgroundColor: "#090909", autoHideMenuBar: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  await win.loadFile(file, { query });
}
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => child?.stdin.end());
app
  .whenReady()
  .then(async () => {
    if (process.argv.includes("--franchise")) return openAlone(franchisePage);
    if (process.argv.includes("--standalone")) return openAlone(path.join(root, "dist/match.html"));
    const token = require("node:crypto").randomBytes(32).toString("hex");
    child = spawn(
      portable
        ? path.join(runtime, "python.exe")
        : path.join(root, ".venv/Scripts/python.exe"),
      ["service.py"],
      {
        cwd: path.join(root, "python"),
        windowsHide: true,
        stdio: ["pipe", "pipe", "inherit"],
        env: {
          ...process.env,
          ICE_TOKEN: token,
          ICE_DB: path.join(app.getPath("userData"), "history.db"),
        },
      },
    );
    const listening = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", () => reject(Error("Backend stopped")));
      require("node:readline")
        .createInterface({ input: child.stdout })
        .once("line", resolve);
    });
    // Folder discovery does not need the service, so both start together.
    const [port, locations] = await Promise.all([
      listening,
      require("./paths.cjs").setup(require("electron")),
    ]);
    if (!/^\d+$/.test(port)) throw Error("Invalid service port");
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
      if (action === "export") {
        writePhase = "Building and verifying the edited copy";
        try {
          return await edit(action, payload);
        } finally {
          writePhase = "";
        }
      }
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
        .relative(path.join(root, "trials"), dir)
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
      backgroundColor: "#000000",
      autoHideMenuBar: true,
      webPreferences: {
        partition: process.argv.includes("--smoke") ? "smoke" : undefined,
        sandbox: true,
        preload: path.join(__dirname, "preload.cjs"),
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    // The window moves between the save tools and Blue Line's own franchise.
    ipcMain.handle("page", (event, name) => {
      if (event.sender !== win.webContents || !["franchise", "saves"].includes(name))
        throw Error("Unknown page");
      return name === "franchise"
        ? win.loadFile(franchisePage)
        : win.loadFile(path.join(root, "dist/index.html"), { query: { home: "no" } });
    });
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
        root,
        "trials",
        trial,
        "_SaveData",
        "PPSA34063",
        slot,
      );
    }
    await win.loadFile(path.join(root, "dist/index.html"), {
      query: { home: folder ? "yes" : "no" },
    });
    if (process.argv.includes("--smoke")) {
      const failed = await win.webContents.executeJavaScript(require("./smoke.cjs"));
      const ok = failed.length === 0;
      console.log("Viewer smoke:", ok, failed.join(", "));
      child.stdin.end();
      child.once("exit", () => app.exit(ok ? 0 : 1));
    }
  })
  .catch((e) => {
    console.error(e);
    // Without the save service there is still a whole franchise to play.
    if (!process.argv.includes("--smoke") && !BrowserWindow.getAllWindows().length)
      return openAlone(franchisePage, { saves: "failed" }).catch(() => app.exit(1));
    app.exit(1);
  });
