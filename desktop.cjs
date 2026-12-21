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
    require("./media.cjs").install(require("electron"), () => ({
      snapshot,
      folder,
    }));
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
        partition: process.argv.includes("--smoke") ? "smoke" : undefined,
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
          const name=first.querySelector('strong').lastChild.textContent
          first.click()
          await new Promise(r=>setTimeout(r,300))
          const pause=()=>new Promise(r=>setTimeout(r,300))
          const tab=async name=>{Array.from(document.querySelectorAll('header button')).find(b=>b.innerText===name).click();await pause()}
          const check=(name,ok)=>{if(!ok)throw Error('Failed '+name+' '+document.querySelectorAll('main tbody tr').length+' '+document.body.innerText.slice(0,650))}
          const has=text=>document.body.innerText.includes(text)
          const change=async(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));await pause()}
          check('profile',document.querySelector('dialog h1')?.innerText===name)
          document.querySelector('dialog button').click()
          await pause()
          await tab('Photos')
          check('photos',has('Link photo folder')&&document.querySelectorAll('.preview .avatar').length===23)
          await tab('Results')
          check('completed games',has('Save matches this snapshot')&&document.querySelectorAll('main tbody tr').length===14)
          await tab('Roster')
          check('NHL',document.querySelectorAll('main tbody tr').length===23)
          const tim=Array.from(document.querySelectorAll('tbody button')).find(el=>el.innerText.includes('Tim St'))
          tim.click()
          await pause()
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
          check('team results',document.querySelectorAll('main tbody tr').length===32)
          const ott=Array.from(document.querySelectorAll('main tbody button')).find(b=>b.innerText==='Ottawa Senators')
          check('team rates',ott.closest('tr').innerText.includes('2.70'))
          ott.click()
          await pause()
          check('Ottawa scoring',document.querySelector('main tbody tr').innerText.includes('Tim St'))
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
