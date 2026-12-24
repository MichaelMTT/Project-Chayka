const { app, BrowserWindow } = require("electron"),
  path = require("path"),
  { once } = require("node:events");
require("fs").mkdirSync(path.resolve("refs/peer-test"), { recursive: true });
app.setPath("userData", path.resolve("refs/peer-test"));
app.once("browser-window-created", (_, h) =>
  h.webContents.once("did-finish-load", async () => {
    const g = new BrowserWindow({
      show: false,
      webPreferences: {
        preload: path.resolve("preload.cjs"),
        partition: "guest",
        backgroundThrottling: false,
      },
    });
    h.webContents.setBackgroundThrottling(false);
    const run = (w, s) =>
      w.webContents.executeJavaScript(s).catch(async (e) => {
        console.error(
          s.slice(0, 95),
          await w.webContents.executeJavaScript(
            "document.body.innerText.slice(0,520)",
          ),
        );
        throw e;
      });
    const pause = () => new Promise((r) => setTimeout(r, 250));
    async function until(w, expr) {
      for (let i = 0; i < 200; i++) {
        const v = await run(w, expr);
        if (v) return v;
        await pause();
      }
      throw Error(
        "timeout " +
          expr +
          " " +
          (await run(w, "document.body.innerText.slice(0,1100)")),
      );
    }
    async function click(w, t) {
      await run(
        w,
        "Array.from(document.querySelectorAll('button')).find(b=>b.innerText===" +
          JSON.stringify(t) +
          ").click()",
      );
      await pause();
    }
    async function set(w, sel, v) {
      await run(
        w,
        "{const el=document.querySelector(" +
          JSON.stringify(sel) +
          ");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el," +
          JSON.stringify(v) +
          ");el.dispatchEvent(new Event('input',{bubbles:true}))}",
      );
      await pause();
    }
    try {
      await g.loadFile(path.resolve("dist/index.html"));
      await pause();
      await click(g, "Join online league");
      await until(h, '!!document.querySelector(".dashboard")');
      await click(h, "Online");
      await click(h, "Create invitation");
      await set(
        g,
        "textarea",
        await until(h, "document.querySelector('textarea[readonly]')?.value"),
      );
      await click(g, "Join as GM");
      await set(
        h,
        "textarea[placeholder='Paste GM response']",
        await until(g, "document.querySelector('textarea[readonly]')?.value"),
      );
      await click(h, "Accept GM");
      await until(g, "!!document.querySelector('textarea[aria-label]')");
      await click(h, "Results");
      await until(h, "document.body.innerText.includes('Waiting for Ottawa')");
      await run(
        g,
        "document.querySelector('main details:nth-of-type(1)');Array.from(document.querySelectorAll('summary')).find(s=>s.innerText.includes('Depth chart')).click()",
      );
      await click(g, "Suggest lines by overall");
      await set(g, "textarea[aria-label]", "Test the second line");
      await click(g, "Send and mark ready");
      await until(h, "document.body.innerText.includes('Online GMs ready')");
      await click(h, "Online");
      await until(
        h,
        "document.body.innerText.includes('Test the second line')",
      );
      await until(h, "document.body.innerText.includes('20 of 20 positions')");
      console.log("PASS guest roster, depth chart, ready gate and plan");
    } catch (e) {
      console.error(e);
      process.exitCode = 1;
    } finally {
      g.close();
      h.close();
    }
  }),
);
require("../src/main/desktop.cjs");
