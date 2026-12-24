const { app } = require("electron"),
  fs = require("node:fs"),
  path = require("node:path");
const profile = fs.mkdtempSync(
  path.join(require("node:os").tmpdir(), "blue-lines-"),
);
app.setPath("userData", profile);
if (
  !process.argv.some((arg) =>
    /^--trial-slot=blueline-[a-f0-9]{32}\/BeAGM[0-9]+$/.test(arg),
  )
)
  throw Error("Pass a disposable trial slot");
app.on("browser-window-created", (_, win) =>
  win.webContents.once("did-finish-load", async () => {
    const js = (fn, param) =>
      win.webContents.executeJavaScript(
        "(" + fn.toString() + ")(" + JSON.stringify(param) + ")",
      );
    const dest = path.join(profile, "line-plan.json");
    const downloaded = new Promise((resolve, reject) => {
      win.webContents.session.once("will-download", (_, item) => {
        item.setSavePath(dest);
        item.once("done", (_, state) =>
          state === "completed" ? resolve() : reject(Error(state)),
        );
      });
    });
    try {
      await js(async () => {
        const tick = () => new Promise((r) => setTimeout(r, 250));
        const button = (t) =>
          [...document.querySelectorAll("button")].find(
            (b) => b.textContent.trim() === t,
          );
        for (let i = 0; i < 600 && !button("Roster"); i++) await tick();
        button("Roster").click();
        await tick();
        const expand = (t) =>
          [...document.querySelectorAll("summary")]
            .find((el) => el.textContent.includes(t))
            .click();
        expand("Line boards");
        await tick();
        for (const team of ["NHL", "AHL"]) {
          button(team).click();
          await tick();
          button("Best lines · Fill gaps").click();
          await tick();
        }
        expand("Named drafts and JSON");
        await tick();
        for (const key of ["careers", "drafts"]) {
          const el = document.querySelector('input[list="' + key + '"]');
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          ).set.call(el, "QA " + key);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          await tick();
        }
        button("Export current JSON").click();
      });
      await Promise.race([
        downloaded,
        new Promise((_, reject) =>
          setTimeout(() => reject(Error("Download timed out")), 15000),
        ),
      ]);
      const raw = fs.readFileSync(dest, "utf8"),
        draft = JSON.parse(raw);
      for (const board of Object.values(draft.boards))
        if (!Object.keys(board).length) throw Error("Empty exported board");
      console.log(
        await js(async (raw) => {
          const tick = () => new Promise((r) => setTimeout(r, 250));
          const button = (t) =>
            [...document.querySelectorAll("button")].find(
              (b) => b.textContent.trim() === t,
            );
          button("Studio").click();
          await tick();
          button("Lineup check").click();
          await tick();
          const control = document.querySelector(
            'input[aria-label="Check a line plan"]',
          );
          const load = async (text) => {
            const files = new DataTransfer();
            files.items.add(
              new File([text], "line-plan.json", { type: "application/json" }),
            );
            control.files = files.files;
            control.dispatchEvent(new Event("change", { bubbles: true }));
            await tick();
            for (let i = 0; i < 120 && control.disabled; i++) await tick();
          };
          await load(raw);
          const rows = [...document.querySelectorAll("main tbody tr")].map(
            (r) => r.innerText,
          );
          if (
            rows.length !== 2 ||
            !document.body.innerText.includes("QA drafts")
          )
            throw Error(document.body.innerText.slice(-400));
          await load(JSON.stringify({ ...JSON.parse(raw), revision: "stale" }));
          if (
            !document.querySelector("main [role=alert]") ||
            document.querySelector("main tbody")
          )
            throw Error("Stale draft retained");
          return rows;
        }, raw),
      );
      app.quit();
    } catch (e) {
      console.error(e.message);
      app.exit(1);
    }
  }),
);
require("../src/main/desktop.cjs");
