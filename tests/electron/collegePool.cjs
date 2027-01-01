// electron tests/electron/collegePool.cjs ASSETS RELEASE_HTML [CANDIDATE_HTML [--fresh]]
const { app, BrowserWindow, ipcMain } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const art = require("../../src/main/chayka-art.cjs");

const [folder, release, candidate] = process.argv.slice(2, 5).map((value) => path.resolve(value));
const fresh = process.argv[5] === "--fresh";
if (!folder || !release) throw Error("Pass the supplied artwork folder and v1.0.4 HTML.");
const profile = fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-college-pool-"));
app.disableHardwareAcceleration();
app.setPath("userData", profile);
fs.writeFileSync(path.join(profile, "art.json"), JSON.stringify({ folder }));

const navigate = `
  window.until = async (read, label) => {
    for (let i = 0; i < 500; i++) {
      const value = read();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 40));
    }
    throw Error("Timed out waiting for " + label + " / " + document.querySelector("main")?.innerText.slice(0, 350));
  };
  window.press = async (label, within = document) => {
    const button = await until(() => [...within.querySelectorAll("button")].find(
      b => b.offsetParent && !b.disabled && b.textContent.trim() === label), label);
    button.click();
  };
  window.fill = (input, name) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, name);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  window.worldPlayers = async (league) => {
    const directory = document.querySelector('nav [aria-label="Hockey World"]');
    if (directory) directory.click();
    else {
      await press("League");
      (await until(() => [...document.querySelectorAll('.fx-top [role="tab"]')].find(
        button => button.textContent === "Hockey World"), "Hockey World")).click();
    }
    (await until(() => [...document.querySelectorAll(".fx-leagues tr[data-league] button")].find(
      button => button.textContent.trim().endsWith(league)), league)).click();
    await press("Players");
  };
  window.collegePlayer = async (name) => {
    await worldPlayers("NCAA");
    const input = await until(() => document.querySelector('[aria-label="Find college players"]'), "college search");
    fill(input, name);
    const row = await until(() => [...document.querySelectorAll("main button")].find(
      b => b.offsetParent && b.textContent.trim().startsWith(name + " ")), name + " listing");
    row.click();
    return until(() => {
      const detail = document.querySelector("[data-college]");
      return detail?.querySelector("h3")?.textContent === name && detail;
    }, name + " details");
  };
  window.savedCareer = () => new Promise((resolve, reject) => {
    const open = indexedDB.open("project-chayka");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const read = db.transaction("careers", "readonly").objectStore("careers").getAll();
      read.onsuccess = () => { db.close(); resolve(read.result[0]); };
      read.onerror = () => { db.close(); reject(read.error); };
    };
  });
`;

const prospects = [
  ["Landon DuPont", "Michigan"],
  ["Sammy Nelson", "Notre Dame"],
];

async function main() {
  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    useContentSize: true,
    show: false,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      preload: path.resolve(__dirname, "../../src/main/chayka-preload.cjs"),
    },
  });
  win.webContents.on("render-process-gone", (_event, details) => {
    console.error("Renderer exited unexpectedly", details);
    app.exit(1);
  });
  art.start(win);
  ipcMain.handle("beta:action", () => null);
  const run = (code) => win.webContents.executeJavaScript("(async()=>{" + code + "})()");
  const load = async (entry) => {
    await win.loadFile(entry);
    await run(navigate);
  };
  const start = async (entry) => {
    await load(entry);
    await run(`
      await press("New career");
      await until(() => document.querySelector(".fx-pickclub"), "club picker");
      await press("Next");
      await press("Start career");
      await until(() => document.querySelector(".quick"), "career dashboard");
    `);
  };
  const inspect = async (expectedProfile) => {
    const identities = {};
    for (const [name, school] of prospects) {
      const details = await run(`
        const detail = await collegePlayer(${JSON.stringify(name)});
        return {
          projection: detail.innerText.includes("Projected NHL OVR"),
          open: [...detail.querySelectorAll("button")].some(b => b.textContent === "Open career profile"),
          text: detail.innerText,
        };
      `);
      assert.ok(details.text.includes(school), name + " school");
      assert.equal(details.open, expectedProfile, name + " career profile");
      assert.equal(details.projection, false, name + " has no unearned NHL projection");
      if (expectedProfile) {
        const stored = await run(`
          const name = ${JSON.stringify(name)};
          const ids = (career) => Object.values(career?.players ?? {}).filter(p => p.name === name);
          const detail = document.querySelector("[data-college]");
          await press("Open career profile", detail);
          const profile = await until(() => document.querySelector(".fx-playerpage"), name + " career profile");
          if (!profile.innerText.includes(name)) throw Error("Wrong career profile for " + name);
          await press("Add to shortlist", profile);
          let shortlisted;
          await until(() => profile.innerText.includes("Remove from shortlist"), name + " shortlist action");
          for (let i = 0; i < 40 && !shortlisted; i++) {
            const state = await savedCareer();
            shortlisted = ids(state).find(p => state.scouting.list.includes(p.id));
            if (!shortlisted) await new Promise(resolve => setTimeout(resolve, 75));
          }
          await press("Scouting & Draft");
          await until(() => !document.querySelector(".fx-playerpage"), "leave the player profile");
          const search = document.querySelector('.quick [aria-label="Find a player or team"]');
          fill(search, name);
          const hit = await until(() => [...document.querySelectorAll(".quick section button")].find(
            b => b.querySelector("strong")?.textContent === name && b.innerText.includes("2027 draft")),
            name + " global draft prospect");
          hit.click();
          const opened = await until(() => document.querySelector(".fx-playerpage"), name + " global profile");
          if (!opened.innerText.includes(name) || !opened.innerText.includes("Remove from shortlist")) {
            throw Error("Global search did not reopen the same shortlisted prospect: " + name);
          }
          await press("Remove from shortlist", opened);
          return {
            matches: ids(await savedCareer()).map(p => p.id),
            id: shortlisted?.id,
            status: shortlisted?.status,
          };
        `);
        assert.equal(stored.status, "pool", name + " saved draft status");
        assert.deepEqual(stored.matches, [stored.id], name + " canonical career ID");
        identities[name] = stored.id;
      }
      console.log(
        name,
        expectedProfile ? "linked to one career and global draft profile" : "directory only",
      );
    }
    if (expectedProfile)
      await run(`
      for(const [name,year] of [["Maddox Schultz",2028],["Madden Daneault",2029]]){
        const input=document.querySelector('.quick [aria-label="Find a player or team"]');
        fill(input,name);
        const hit=await until(()=>[...document.querySelectorAll(".quick section button")].find(b=>b.querySelector("strong")?.textContent===name),name+" global search");
        if(!hit.innerText.includes(year+" draft"))throw Error("Wrong class: "+hit.innerText);
        hit.click();
        await until(()=>document.querySelector(".fx-playerpage")?.innerText.includes(name) && document.querySelector(".fx-playerpage").innerText.includes(year+" draft prospect"),name+" profile year");
        await press("Scouting & Draft");
        await until(()=>!document.querySelector(".fx-playerpage"),"leave future profile");
      }
    `);
    return identities;
  };
  if (fresh) {
    assert.ok(candidate, "--fresh requires a candidate build");
    await start(candidate);
    await inspect(true);
    return;
  }
  await start(release);
  await inspect(false);
  if (!candidate) return;
  const oldId = await run("return (await savedCareer())?.id");
  assert.ok(oldId, "released build saved the career");
  await load(candidate);
  await run(
    'await press("Continue");await until(() => document.querySelector(".quick"), "upgraded career")',
  );
  assert.equal(await run("return (await savedCareer())?.id"), oldId, "resume same career");
  const identities = await inspect(true);
  await run(`
    const detail = await collegePlayer("Landon DuPont");
    await press("Assign scout", detail);
    await until(() => detail.innerText.includes("Cancel review"), "pending scout review");
    if (detail.innerText.includes("Projected NHL OVR")) throw Error("Assignment disclosed an unearned NHL OVR");
  `);
  console.log("Pending scout review leaves NHL projection undisclosed");
  await run(`
    const detail = await collegePlayer("Caleb Malhotra");
    if (!detail.innerText.includes("Vancouver")) throw Error("Caleb’s Vancouver rights are missing");
    const career = await savedCareer();
    const matching = Object.values(career?.players ?? {}).filter(p => p.name === "Caleb Malhotra");
    if (!matching.length || matching.some(p => p.status === "pool"))
      throw Error("Caleb missing from career rights or present in future draft pool");
  `);
  await run(`
    await press("Scouting & Draft");
    await press("Prospects");
    const search = await until(() => document.querySelector('[aria-label="Find a prospect"]'), "draft search");
    const identities = ${JSON.stringify(identities)};
    for (const name of [...Object.keys(identities), "Dima Zhilkin"]) {
      fill(search, name);
      const row = await until(() => [...document.querySelectorAll('[role="region"][aria-label="Prospects"] tbody [data-row]')]
        .find(r => r.querySelector("button.fx-name")?.textContent.trim() === name),
      name + " on the actual draft board");
      if (identities[name] && row.dataset.row !== identities[name])
        throw Error("Draft board has a different career identity for " + name);
    }
    fill(search, "Caleb Malhotra");
    await until(() => document.querySelector('main').innerText.includes("0 prospects")
      || !document.querySelector('[role="region"][aria-label="Prospects"] tbody button.fx-name'),
    "Caleb excluded from current draft board");
  `);
  await run(`
    await worldPlayers("OHL");
    const input = await until(() => document.querySelector('main [aria-label="Find a player or team"]'), "OHL search");
    fill(input, "Dima Zhilkin");
    const row = await until(() => [...document.querySelectorAll("main [data-row]")].find(
      r => r.innerText.includes("Dima Zhilkin")), "Dima Zhilkin OHL listing");
    if (!row.innerText.includes("Saginaw")) throw Error("Dima’s club is missing");
    row.querySelector("button.fx-name").click();
    const profile = await until(() => document.querySelector(".fx-playerpage"), "Dima career profile");
    if (!profile.innerText.includes("Dima Zhilkin") || !profile.innerText.includes("2027 draft prospect"))
      throw Error("OHL links the wrong career profile");
  `);
  console.log(
    "Existing career: draft board and OHL cross-link passed; scout pending, Malhotra outside pool",
  );
  await load(candidate);
  await run(`
    await press("Continue");
    const detail = await collegePlayer("Landon DuPont");
    await until(() => detail.innerText.includes("Cancel review"), "pending scout review after reload");
  `);
  assert.equal(await run("return (await savedCareer())?.id"), oldId);
  console.log("Same saved career and pending scout review after candidate reload");
}

app
  .whenReady()
  .then(main)
  .then(
    () => app.exit(0),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
