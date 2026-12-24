// Runs inside the window under --smoke. Expects the October 22 Ottawa save (BeAGM8).
// Pass --trial-slot=blueline-<id>/BeAGM8 to use a disposable copy.
const smoke = async () => {
  const pause = (ms = 250) => new Promise((r) => setTimeout(r, ms));
  const all = (selector) => [...document.querySelectorAll(selector)];
  const has = (...texts) => texts.every((t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()));
  const failed = [];
  const until = async (name, test, seconds = 10) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await pause(100)) if (test()) return true;
    failed.push(name);
    return false;
  };
  const click = async (label, scope = "button") => {
    const found = () => all(scope).find((b) => b.textContent.trim() === label || b.title === label);
    if (await until("button " + label, found)) found().click();
    await pause();
  };
  const type = async (el, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    await pause();
  };

  if (!location.search.includes("home=yes")) await click("Continue franchise");
  if (!(await until("overview", () => document.querySelector(".dashboard"), 60))) return failed;
  await until("overview content", () => has("Senators", "6–3–1", "October 22"));

  await click("Settings");
  await click("Enter edit mode");
  await click("Confirm edit mode");

  await click("Roster");
  await until("roster", () => has("Senators roster", "Left wing"));
  await click("Full list");
  await until("roster list", () => all(".roster-page tbody tr").length > 5 && document.querySelector(".spotlight"));
  const names = () => all(".roster-page tbody td:first-child").map((c) => c.textContent).join();
  const before = names();
  await click("Player", "th button");
  await until("headings sort", () => names() !== before && document.querySelector("th[aria-sort=ascending]"));

  await click("Contracts");
  await until("contracts", () => has("$97,770,000", "$104,000,000", "2026/27"));

  await click("Front office");
  for (const [view, content, writes] of [
    ["Trades", ".trade-center", true],
    ["Extensions", ".talks", true],
    ["Lines", ".saved-lines", true],
    ["Trading block", ".block-page", false],
    ["Draft picks", ".picks-page", false],
  ]) {
    await click(view, ".office-title button");
    await until(view, () => document.querySelector(content));
    await until(view + " save label", () => !!document.querySelector(".office-title .scope") === writes);
  }

  // Review a saved line swap, but never export it.
  await click("Lines", ".office-title button");
  for (const row of [0, 2]) {
    await until("line row " + row, () => all(".line-row")[row]?.querySelector("button"));
    all(".line-row")[row]?.querySelector("button")?.click();
    await pause();
  }
  await click("Review lineup changes");
  await until("line review", () => document.querySelector(".transaction li") && !document.querySelector(".transaction [role=alert]"), 30);

  await click("Statistics");
  await until("statistics", () => all(".statistics-page tbody tr").length > 5 && all(".leader-rail button").length === 6);
  await click("Results");
  await until("results", () => has("10 games") && document.querySelector(".game-spotlight .line-score"));
  await click("Full box score");
  await until("box score", () => has("Box score", "Team numbers", "Winning goal") || has("Box score", "Team numbers", "Shootout winner"));
  await click("Studio");
  await until("studio", () => has("Roster studio", "Change Log"));

  await click("League");
  await until("league search", () => document.querySelector("main input"));
  if (document.querySelector("main input")) await type(document.querySelector("main input"), "Granlund");
  await until("league result", () => has("Mikael Granlund", "Potential"));
  await click("Full profile");
  await until("profile", () => document.querySelector(".profile-page") && has("Mikael Granlund", "Rights holder"));
  return failed;
};
module.exports = `(${smoke})()`;
