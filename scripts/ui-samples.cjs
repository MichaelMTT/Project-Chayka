const { app } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

if (!process.argv.some((arg) => /^--trial-slot=blueline-[a-f0-9]{32}\/BeAGM\d+$/.test(arg)))
  throw Error("A disposable trial slot is required.");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "blue-ui-"));
if (process.env.BLUE_SAMPLE_MEDIA)
  fs.cpSync(process.env.BLUE_SAMPLE_MEDIA, path.join(profile, "media"), { recursive: true });
app.setPath("userData", profile);
const output = path.resolve(__dirname, "../..", "Blue-Line-UI-Samples");
fs.mkdirSync(output, { recursive: true });

app.on("browser-window-created", (_, window) => {
  window.webContents.setBackgroundThrottling(false);
  window.webContents.once("did-finish-load", async () => {
    const contents = window.webContents;
    try {
      await contents.executeJavaScript(`(async () => {
        for (let i = 0; i < 300; i++) {
          if (document.querySelector(".dashboard")) return;
          await new Promise(resolve => setTimeout(resolve, 200));
        }
        throw Error("Trial dashboard did not load.");
      })()`);
      contents.debugger.attach("1.3");
      async function waitForArt(selectors, attempts = 400) {
        await contents.executeJavaScript(`(async () => {
          const selectors = ${JSON.stringify(selectors)};
          for (let i = 0; i < ${attempts}; i++) {
            if (selectors.every(selector => [...document.querySelectorAll(selector)].some(img => img.complete && img.naturalWidth > 0))) return;
            await new Promise(resolve => setTimeout(resolve, 250));
          }
          throw Error("Media did not load for " + selectors.join(", "));
        })()`);
      }
      const capture = async (name, width, height) => {
        await contents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", {
          width, height, deviceScaleFactor: 1, mobile: false,
        });
        await contents.executeJavaScript("document.fonts.ready.then(() => new Promise(r => setTimeout(r, 350)))");
        if (name.startsWith("roster")) {
          const bounds = await contents.executeJavaScript(`({
            roster: document.querySelector(".roster-pages").getBoundingClientRect().bottom,
            cards: document.querySelector(".scouting-preview").getBoundingClientRect().bottom,
            viewport: innerHeight
          })`);
          if (Math.max(bounds.roster, bounds.cards) > bounds.viewport)
            throw Error("Roster workspace exceeds viewport at " + width + "×" + height + " " + JSON.stringify(bounds));
        }
        if (/^(overview|ahl-overview|statistics|contracts|league|results|studio|settings|online)/.test(name)) {
          const fits = await contents.executeJavaScript(`(() => {
            const end = document.querySelector(".overview-dashboard-grid, .affiliate-overview, .viewport-workspace .roster-pages, .studio-destinations, .settings-layout, .online-layout");
            const card = document.querySelector(".viewport-workspace .league-workspace-grid > :is(.league-player-card,.data-preview)");
            return end && Math.max(end.getBoundingClientRect().bottom, card?.getBoundingClientRect().bottom ?? 0) <= innerHeight;
          })()`);
          if (!fits) throw Error(name + " exceeds the viewport");
        }
        if (/^(statistics|contracts|league|results|studio)-/.test(name)) {
          const layout = await contents.executeJavaScript(`(() => {
            const main = document.querySelector(".viewport-workspace");
            const box = element => element.getBoundingClientRect();
            const pair = main.querySelector(".league-workspace-grid");
            const table = pair?.querySelector(".league-table");
            const preview = pair?.querySelector(":scope > :is(.league-player-card,.data-preview)");
            const tiles = [...main.querySelectorAll(".studio-destinations button")];
            const header = main.querySelector("thead tr");
            const row = main.querySelector("tbody tr");
            return {
              noPageOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
              fullWidth: box(main).width >= innerWidth - 5,
              previewAligned: !table || !preview || (Math.abs(box(table).top - box(preview).top) < 2 && box(table).right <= box(preview).left),
              columnsAligned: !header || !row || [...header.cells].every((cell, i) => row.cells[i] && Math.abs(box(cell).left - box(row.cells[i]).left) < 2),
              studioAligned: !tiles.length || tiles.every(tile => Math.abs(box(tile).top - box(tiles[0]).top) < 2 && Math.abs(box(tile).height - box(tiles[0]).height) < 2),
            };
          })()`);
          if (Object.values(layout).some(ok => !ok)) throw Error(name + " layout " + JSON.stringify(layout));
        }
        if (name.startsWith("overview-")) {
          const layout = await contents.executeJavaScript(`(() => {
            const box = (selector) => document.querySelector(selector).getBoundingClientRect();
            const mid = (r) => (r.left + r.right) / 2;
            const centered = (selector, parent) => Math.abs(mid(box(selector)) - mid(box(parent))) < 2;
            const first = box(".overview-side-column");
            const hero = box(".overview-main-column");
            const leaders = box(".overview-leaders-column");
            return {
              tickerAbove: box(".overview-scoreboard").bottom <= hero.top,
              columnsAligned: Math.abs(first.top - hero.top) < 2 && Math.abs(leaders.top - hero.top) < 2,
              centerAligned: centered(".overview-main-column", ".overview-three-column"),
              dateCentered: centered(".matchup-date time", ".matchup-date") && centered(".matchup-date", ".matchup-clubs"),
              labelsCentered: [...document.querySelectorAll(".matchup-clubs strong")].every(label =>
                Math.abs(mid(label.getBoundingClientRect()) - mid(label.parentElement.getBoundingClientRect())) < 2),
              noPageOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
            };
          })()`);
          if (Object.values(layout).some(ok => !ok)) throw Error(name + " spacing " + JSON.stringify(layout));
        }
        const { data } = await contents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(output, name + ".png"), Buffer.from(data, "base64"));
      };
      await waitForArt([".club-switch img"]);
      await capture("overview-16x9", 1920, 1080);
      await capture("overview-ultrawide", 3440, 1440);
      await contents.executeJavaScript('document.querySelectorAll(".club-switch button")[1].click()');
      await contents.executeJavaScript(`new Promise((resolve, reject) => setTimeout(() => {
        if (!document.querySelector(".affiliate-overview .contract-preview-row")) reject(Error(document.querySelector(".dashboard")?.innerText ?? "AHL Overview failed to render"));
        else resolve();
      }, 800))`);
      await capture("ahl-overview-16x9", 1920, 1080);
      await capture("ahl-overview-ultrawide", 3440, 1440);
      await contents.executeJavaScript('document.querySelectorAll(".club-switch button")[0].click()');
      await contents.executeJavaScript(`document.querySelector(".management nav button[title='Roster']")?.click()
        || [...document.querySelectorAll(".management nav button")].find(button => button.textContent.trim() === "Roster")?.click()`);
      await contents.executeJavaScript(`new Promise((resolve, reject) => setTimeout(() =>
        document.querySelector(".roster-layout") ? resolve() : reject(Error("Roster did not open")), 500))`);
      await contents.executeJavaScript(`(async () => {
        const buttons = [...document.querySelectorAll(".club-switch button")];
        buttons[1].click();
        await new Promise(resolve => setTimeout(resolve, 200));
        if (!document.querySelector('[aria-label="AHL lineup"]'))
          throw Error("Toolbar did not switch the lineup to AHL");
        buttons[0].click();
        await new Promise(resolve => setTimeout(resolve, 200));
        if (!document.querySelector('[aria-label="NHL lineup"]'))
          throw Error("Toolbar did not switch the lineup back to NHL");
        const panel = document.querySelector(".lineup-preview .rotating-panel");
        panel.querySelector(".rotation-controls button").click();
        await new Promise(resolve => setTimeout(resolve, 200));
        const before = document.querySelector(".lineup-preview-actions").getBoundingClientRect().top;
        panel.querySelectorAll(".rotation-controls button")[2].click();
        await new Promise(resolve => setTimeout(resolve, 200));
        if (Math.abs(document.querySelector(".lineup-preview-actions").getBoundingClientRect().top - before) > 1)
          throw Error("Lineup layout shifted between forwards and goalies");
        for (const panel of document.querySelectorAll(".rotating-panel"))
          panel.querySelector(".rotation-controls button").click();
        await new Promise(resolve => setTimeout(resolve, 200));
        const tiles = [...document.querySelectorAll(".line-preview-player[draggable=true]")];
        if (tiles.length < 2) throw Error("Need assigned players to test dragging");
        const original = tiles[0].querySelector("strong").textContent;
        const targetSlot = tiles[1].querySelector("small").textContent;
        const transfer = new DataTransfer();
        tiles[0].dispatchEvent(new DragEvent("dragstart", { dataTransfer: transfer, bubbles: true }));
        tiles[1].dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true, cancelable: true }));
        await new Promise(resolve => setTimeout(resolve, 200));
        const target = [...document.querySelectorAll(".line-preview-player")].find(tile => tile.querySelector("small").textContent === targetSlot);
        if (target?.querySelector("strong").textContent !== original)
          throw Error("Dragging did not swap lineup players");
        document.querySelector(".lineup-preview-actions button").click();
        if (!document.querySelector("#workspace-page .lineup-board")) {
          await new Promise(resolve => setTimeout(resolve, 200));
          if (!document.querySelector("#workspace-page .lineup-board")) throw Error("Lineup page did not open");
        }
        document.querySelector("#workspace-page .expanded-heading button").click();
      })()`);
      await waitForArt([".roster-main .avatar img", ".line-preview-player .avatar img", ".contract-preview-row .avatar img"], 24)
        .catch((error) => console.warn(error.message));
      await capture("roster-16x9", 1920, 1080);
      await capture("roster-ultrawide", 3440, 1440);
      for (const [label, name] of [["Statistics", "statistics"], ["Contracts", "contracts"]]) {
        await contents.executeJavaScript(`[...document.querySelectorAll(".management nav button")].find(button => button.title === ${JSON.stringify(label)})?.click()`);
        await contents.executeJavaScript("new Promise(resolve => setTimeout(resolve, 400))");
        await waitForArt([".viewport-workspace .avatar img"]);
        await capture(name + "-16x9", 1920, 1080);
        await capture(name + "-ultrawide", 3440, 1440);
      }
      for (const [label, name, media] of [
        ["League", "league", [".league-player-art .avatar img", ".league-player-identity .crest"]],
        ["Results", "results", [".results-workspace .scores .crest"]],
        ["Studio", "studio", [".studio-banner .crest"]],
      ]) {
        await contents.executeJavaScript(`[...document.querySelectorAll(".management nav button")].find(button => button.title === ${JSON.stringify(label)})?.click()`);
        if (name === "league") {
          await contents.executeJavaScript(`new Promise(resolve => setTimeout(resolve, 250))`);
          await contents.executeJavaScript(`(() => {
            const select = document.querySelector('.league-workspace select[aria-label="Team"]');
            const club = document.querySelector(".management nav .club strong").textContent.trim();
            const option = [...select.options].find(option => option.textContent.trim() === club);
            if (option) {
              select.value = option.value;
              select.dispatchEvent(new Event("change", { bubbles: true }));
            }
          })()`);
          await waitForArt([".league-table .avatar img"]);
          await contents.executeJavaScript('document.querySelector(".league-table .avatar img").closest("button").click()');
        }
        await waitForArt(media);
        await capture(name + "-16x9", 1920, 1080);
        await capture(name + "-ultrawide", 3440, 1440);
        if (name === "league") {
          await contents.executeJavaScript(`[...document.querySelectorAll(".league-player-card button")].find(button => button.textContent.trim() === "Team hub").click()`);
          await waitForArt([".team-hub .avatar img"]);
          await capture("team-hub-16x9", 1920, 1080);
          await capture("team-hub-ultrawide", 3440, 1440);
          await contents.executeJavaScript(`(async () => {
            const press = (value) => [...document.querySelectorAll(".team-hub button")].find(button => button.textContent.trim() === value).click();
            const pause = () => new Promise(resolve => setTimeout(resolve, 250));
            const year = document.querySelector(".team-hub select");
            year.value = "2";
            year.dispatchEvent(new Event("change", { bubbles: true }));
            await pause();
            if (!document.querySelector(".team-hub").innerText.includes("remaining terms")) throw Error("Depth horizon did not change");
            press("Schedule"); await pause();
            if (!document.querySelector(".team-hub").innerText.includes("Next five games")) throw Error("Schedule did not open");
            press("Team history"); await pause();
            if (!document.querySelector(".team-hub").innerText.includes("Recent completed games")) throw Error("History did not open");
          })()`);
        }
        if (name === "results") {
          await contents.executeJavaScript(`[...document.querySelectorAll("button")].find(button => button.getAttribute("aria-label")?.startsWith("Box score")).click()`);
          await waitForArt([".game-scoreboard .crest"]);
          await capture("game-summary-16x9", 1920, 1080);
          await capture("game-summary-ultrawide", 3440, 1440);
        }
      }
      for (const [label, name, ready] of [
        ["Settings", "settings", ".settings-layout"],
        ["Online", "online", ".online-layout"],
      ]) {
        await contents.executeJavaScript(`[...document.querySelectorAll(".management nav button")].find(button => button.title === ${JSON.stringify(label)})?.click()`);
        if (name === "photos") await waitForArt([ready]);
        else await contents.executeJavaScript(`new Promise(resolve => setTimeout(resolve, 500))`);
        await capture(name + "-16x9", 1920, 1080);
        await capture(name + "-ultrawide", 3440, 1440);
      }
      await contents.executeJavaScript(`(async () => {
        const pause = () => new Promise(resolve => setTimeout(resolve, 220));
        const click = (label) => {
          const button = [...document.querySelectorAll("button")].find(node =>
            node.title === label || node.getAttribute("aria-label") === label || node.textContent.trim() === label || node.firstChild?.textContent === label);
          if (!button) throw Error("Missing " + label);
          button.click();
        };
        click("Settings"); await pause();
        click("Enter edit mode"); await pause(); click("Confirm edit mode"); await pause();
        click("Studio"); await pause(); click("Players"); await pause(); click("Attributes"); await pause();
        const inputs = [...document.querySelectorAll(".quick-ratings tbody tr:first-child input")].slice(0, 2);
        if (inputs.length !== 2) throw Error("Missing inline ratings cells");
        for (const input of inputs) {
          const value = Number(input.value);
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, String(value < 99 ? value + 1 : value - 1));
          input.dispatchEvent(new Event("input", { bubbles: true }));
          await pause();
        }
        click("Review 1 skaters");
        for (let i = 0; i < 200; i++) {
          if (document.querySelector(".quick-ratings h3")?.textContent === "Review changes") return;
          await pause();
        }
        throw Error("Quick ratings preview did not complete: " + document.querySelector(".quick-ratings [role=status]")?.textContent);
      })()`);
      await capture("quick-ratings-16x9", 1920, 1080);
      await capture("quick-ratings-ultrawide", 3440, 1440);
      app.quit();
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});
require("../desktop.cjs");
