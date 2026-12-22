const { app, shell } = require("electron"),
  fs = require("fs"),
  path = require("path");
if (
  !process.argv.some((arg) =>
    /^--trial-slot=blueline-[a-f0-9]{32}\/BeAGM[0-9]+$/.test(arg),
  )
)
  throw Error("Pass a disposable --trial-slot");
const profile = fs.mkdtempSync(path.join(require("os").tmpdir(), "blue-qa-"));
app.setPath("userData", profile);
shell.showItemInFolder = () => {};
app.on("browser-window-created", (_, w) => {
  w.webContents.once("did-finish-load", async () => {
    try {
      console.log(
        await w.webContents.executeJavaScript("(" + run.toString() + ")()"),
      );
    } catch (e) {
      console.error(
        e.message,
        await w.webContents.executeJavaScript(
          "document.body.innerText.slice(0,360)",
        ),
      );
      app.exit(1);
    } finally {
      app.quit();
    }
  });
});
async function run() {
  const tick = () => new Promise((r) => setTimeout(r, 150)),
    all = (q) => [...document.querySelectorAll(q)],
    btn = (t) =>
      all("button").find((b) => b.innerText.trim() === t || b.title === t);
  async function until(fn, msg) {
    for (let i = 0; i < 900; i++) {
      if (fn()) return;
      await tick();
    }
    throw Error(msg);
  }
  await until(() => btn("Studio"), "Studio");
  btn("Studio").click();
  await tick();
  const boxes = all("tbody input[type=checkbox]");
  for (const b of boxes.slice(0, 2)) {
    b.click();
    await tick();
  }
  const mode = document.querySelector('[aria-label="Change type"]');
  mode.value = "Spreadsheet";
  mode.dispatchEvent(new Event("change", { bubbles: true }));
  await tick();
  btn("Generate CSV").click();
  await tick();
  const area = document.querySelector("textarea"),
    [h, a, b] = area.value.split("\n");
  async function set(text) {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    ).set.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
  }
  await set([h, b, b].join("\n"));
  if (!area.closest("fieldset").querySelector("[role=alert]"))
    throw Error("duplicate");
  await set(
    [h, b, a].map((s) => s.replace(/\d+$/, (n) => String(+n + 1))).join("\n"),
  );
  for (const action of ["Cancel", "Export"]) {
    btn("Review 2 changes").click();
    await until(() => btn("Cancel") && !btn("Cancel").disabled, "review");
    btn(action).click();
    await tick();
  }
  await until(
    () =>
      document.body.innerText.includes("Verified copy saved") ||
      document.body.innerText.includes("Error:"),
    "export",
  );
  if (!document.body.innerText.includes("Verified copy saved"))
    throw Error("Export failed");
  return (
    document.querySelector("[role=status]").innerText +
    " " +
    document.body.innerText.match(/(Verified copy saved|Error:).{0,150}/)?.[0]
  );
}
require("../desktop.cjs");
