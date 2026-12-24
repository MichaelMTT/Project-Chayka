const { app } = require("electron");
const path = require("path"),
  fs = require("fs");
const root = fs.mkdtempSync(
  path.join(require("os").tmpdir(), "blue-development-"),
);
app.setPath("userData", root);
const id = "blueline-" + require("crypto").randomBytes(16).toString("hex");
const [before, after] = process.argv.slice(-2);
if (
  !before ||
  !after ||
  [before, after].some((p) => path.basename(p) !== "BeAGM0")
)
  throw Error(
    "Pass the original BeAGM0 and the two-Speed-edit export from the ratings smoke test.",
  );
const trial = path.join(
  __dirname,
  "..",
  "trials",
  id,
  "_SaveData",
  "PPSA34063",
  "BeAGM0",
);
fs.mkdirSync(trial, { recursive: true });
function copy(folder) {
  for (const file of ["DATA", "INDEX"])
    fs.copyFileSync(
      path.join(folder, file),
      path.join(trial, file),
      fs.constants.COPYFILE_FICLONE,
    );
}
copy(before);
process.argv.push("--trial-slot=" + id + "/BeAGM0");
app.on("browser-window-created", (_, win) =>
  win.webContents.once("did-finish-load", async () => {
    const run = (fn) =>
      win.webContents.executeJavaScript(
        "(" + fn.toString() + ")(" + process.argv.includes("--contracts") + ")",
      );
    try {
      await run(async () => {
        for (let i = 0; i < 900 && !document.querySelector(".dashboard"); i++)
          await new Promise((r) => setTimeout(r, 100));
        const click = (t) =>
          [...document.querySelectorAll("button")]
            .find((b) => b.innerText.trim() === t || b.title === t)
            .click();
        click("Results");
      });
      copy(after);
      console.log(
        await run(async (contracts) => {
          const wait = () => new Promise((r) => setTimeout(r, 200));
          const button = (t) =>
            [...document.querySelectorAll("button")].find(
              (b) => b.innerText.trim() === t || b.title === t,
            );
          await wait();
          button("Reload results").click();
          for (let i = 0; i < 700; i++) {
            await wait();
            if (
              button("Reload results") &&
              !button("Reload results").disabled &&
              document.body.innerText.includes("Save matches this snapshot")
            )
              break;
          }
          button("Studio").click();
          await wait();
          button(contracts ? "Change log" : "Development").click();
          await wait();
          const rows = [...document.querySelectorAll("tbody tr")].map(
            (r) => r.innerText,
          );
          if (
            rows.length !== 2 ||
            !(contracts
              ? rows.some(
                  (r) => r.includes("Giroux") && r.includes("$2,005,000"),
                ) &&
                rows.some(
                  (r) => r.includes("Cousins") && r.includes("$1,605,000"),
                )
              : rows.every((r) => r.includes("Speed") && r.includes("+1")))
          )
            throw Error(
              "Unexpected results " + document.body.innerText.slice(-350),
            );
          return rows;
        }),
      );
      app.quit();
    } catch (e) {
      console.error(e.message);
      app.exit(1);
    }
  }),
);
require("../src/main/desktop.cjs");
