const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const path = require("node:path"),
  fs = require("node:fs/promises");
const { spawn } = require("node:child_process");
let child, snapshot, folder;
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => child?.stdin.end());
app
  .whenReady()
  .then(async () => {
    const token = require("node:crypto").randomBytes(32).toString("hex");
    child = spawn(
      path.join(__dirname, ".venv/Scripts/python.exe"),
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
    ipcMain.handle("open", async (_, refresh) => {
      const dir = refresh
        ? folder
        : process.argv.includes("--smoke")
          ? process.argv.at(-1)
          : (
              await dialog.showOpenDialog({
                defaultPath: path.join(
                  app.getPath("documents"),
                  "CrossCrease",
                  "Faceoff",
                  "_SaveData",
                  "PPSA34063",
                ),
                properties: ["openDirectory"],
              })
            ).filePaths[0];
      if (!dir) return;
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
      folder = dir;
      snapshot = data;
      return data;
    });
    ipcMain.handle("export", async () => {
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
        sandbox: true,
        preload: path.join(__dirname, "preload.cjs"),
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    if (process.argv.includes("--home")) {
      folder = path.join(
        app.getPath("documents"),
        "CrossCrease",
        "Faceoff",
        "_SaveData",
        "PPSA34063",
        process.argv.includes("--october") ? "BeAGM8" : "BeAGM0",
      );
    }
    await win.loadFile("dist/index.html", {
      query: { home: folder ? "yes" : "no" },
    });
    if (process.argv.includes("--smoke")) {
      const ok = await win.webContents.executeJavaScript(`(async()=>{
      if(!location.search.includes('home=yes')) document.querySelector('header button').click()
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
          const name=first.querySelector('strong').innerText
          first.click()
          await new Promise(r=>setTimeout(r,300))
          if(document.querySelector('section h2')?.innerText!==name)return false
          Array.from(document.querySelectorAll('header button')).find(b=>b.innerText==='League').click()
          await new Promise(r=>setTimeout(r,300))
          const input=document.querySelector('input')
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



