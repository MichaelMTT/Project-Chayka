// Electron integration check. Pass a disposable --trial-slot as in lineup-smoke.cjs.
const { app } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const slots = process.argv.filter((s) => s.startsWith("--trial-slot="));
if (
  slots.length !== 1 ||
  !/^--trial-slot=blueline-[a-f0-9]{32}\/BeAGM[0-9]+$/.test(slots[0])
)
  throw Error("One disposable trial slot is required.");
const profile = fs.mkdtempSync(
  path.join(require("node:os").tmpdir(), "board-review-"),
);
app.setPath("userData", profile);
app.on("browser-window-created", (_, win) =>
  win.webContents.once("did-finish-load", async () => {
    try {
      const result = await win.webContents.executeJavaScript(
        "(" + exercise.toString() + ")()",
      );
      console.log("Board preflight passed", result);
      app.quit();
    } catch (e) {
      console.error(e.message);
      app.exit(1);
    }
  }),
);
async function exercise() {
  const pause = () => new Promise((resolve) => setTimeout(resolve, 150));
  const wait = async (f, description) => {
    for (let i = 0; i < 600; i++) {
      if (f()) return;
      await pause();
    }
    throw Error(description);
  };
  const button = (name) =>
    Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent.trim() === name,
    );
  const click = async (name) => {
    const b = button(name);
    if (!b || b.disabled) throw Error("Unavailable " + name);
    b.click();
    await pause();
  };
  const expand = async (name) => {
    const s = Array.from(document.querySelectorAll("summary")).find((n) =>
      n.textContent.startsWith(name),
    );
    if (!s) throw Error("Missing " + name);
    s.click();
    await pause();
  };
  await wait(() => document.querySelector(".dashboard"), "No trial dashboard");
  await click("Roster");
  await expand("Line boards");
  for (const club of ["NHL", "AHL"]) {
    await click(club);
    if (!button("Best lines · Fill gaps").disabled)
      await click("Best lines · Fill gaps");
  }
  const region = "section[aria-label='Check current boards against save']";
  await click("Check current boards against save");
  await wait(
    () =>
      document.querySelector(
        region + " [role=status]," + region + " [role=alert]",
      ),
    "No review response",
  );
  const report = document.querySelector(region);
  if (
    report.querySelector("[role=alert]") ||
    report.querySelectorAll("summary").length !== 2
  )
    throw Error(report.innerText);
  const expected = Array.from(
    report.querySelectorAll("li"),
    (n) => n.textContent,
  ).sort();
  await expand("Named drafts and JSON");
  for (const name of ["careers", "drafts"]) {
    const input = document.querySelector("input[list=" + name + "]");
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(input, "Smoke " + name);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await pause();
  }
  await click("Save new draft");
  await click("Review saved");
  await click("Check original draft against save");
  const original = "section[aria-label='Check original draft against save']";
  await wait(
    () =>
      document.querySelector(
        original + " [role=status]," + original + " [role=alert]",
      ),
    "No draft response",
  );
  const panel = document.querySelector(original);
  if (
    panel.querySelector("[role=alert]") ||
    JSON.stringify(
      Array.from(panel.querySelectorAll("li"), (n) => n.textContent).sort(),
    ) !== JSON.stringify(expected)
  )
    throw Error("Draft and active boards disagree");
  await click("Cancel review");
  const clear = document.querySelector(
    "button[aria-label^='Clear ']:not(:disabled)",
  );
  if (!clear) throw Error("Trial requires at least one assignable player.");
  clear.click();
  await pause();
  if (document.querySelector(region + " [role=status]"))
    throw Error("Stale result after edit");
  await click("Undo");
  if (document.querySelector(region + " [role=status]"))
    throw Error("Stale result after undo");
  return { issues: expected.length };
}
require("../src/main/desktop.cjs");
