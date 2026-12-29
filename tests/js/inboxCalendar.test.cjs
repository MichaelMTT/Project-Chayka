// Every message opens what it is about, Back returns to it, and the calendar knows the year.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sim = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["agenda", "core", "create", "lines", "scouting", "season", "subjects"].map(
        (n) => import(`${sim}franchise/${n}.mts`),
      ),
    )),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
const source = (file) => fs.readFileSync(path.join(__dirname, sim, file), "utf8");
/** The tabs a page really has, read from its file */
function tabsOf(page) {
  const file = { League: "League", Staff: "StaffPage", Settings: "SettingsPage" }[page] ?? page;
  const list = source(`pages/${file}.tsx`).match(/const (?:tabs|kinds) = \[([^\]]+)\]/);
  return list ? [...list[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]) : [];
}
const pages = [
  ...source("ui/store.ts")
    .match(/pages = \[([^\]]+)\]/)[1]
    .matchAll(/"([^"]+)"/g),
].map((m) => m[1]);
function exists(l, s, what) {
  if (s.kind === "player") return assert.ok(l.players[s.id], what);
  assert.ok(pages.includes(s.page), `${what}: ${s.page}`);
  if (s.tab) assert.ok(tabsOf(s.page).includes(s.tab), `${what}: ${s.page}, ${s.tab}`);
}
const message = (title, more) => ({ id: 1, date: "2026-10-07", title, body: "", ...more });

test("every message of a whole year opens a page or player that exists", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  let l = small(x);
  const year = l.season,
    seen = new Set();
  for (let i = 0; i < 200 && l.season <= year + 1; i++) {
    l = (await x.advance(l, quickEngine, "week")).league;
    if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
    else if (x.blocker(l)) l = x.assistantRoster(l);
    for (const n of l.news) {
      exists(l, x.subjectOf(l, n), n.title);
      if (!n.playerId) seen.add(n.title.replace(/^.* are champions$/, "champions"));
    }
    for (const e of x.agenda(l)) if (e.about) exists(l, e.about, e.text);
  }
  assert.equal(l.season, year + 2);
  for (const title of ["Draft day", "Training camp", "Free agency is open", "champions"])
    assert.ok(seen.has(title), title);
  assert.ok(seen.has(`The ${year + 2} draft class`));
});

test("messages without a player open their own place, not only a page for their kind", async () => {
  const x = await load(),
    l = small(x);
  const goes = (title, kind) => {
    const { page, tab } = x.subjectOf(l, message(title, { kind }));
    return tab ? `${page}/${tab}` : page;
  };
  for (const [title, kind, to] of [
    ["The owner's goals for the season", "Club", "Owner"],
    ["The owner looks back on the season", "Club", "Owner"],
    ["Owner agreement", "Club", "Owner"],
    ["Owner review · Midseason", "Club", "Owner"],
    ["Pat Doe's contract is over", "Club", "Staff"],
    ["Player development", "Club", "Roster/Development"],
    ["Trade completed", "Trade", "Transactions/Log"],
    ["Free agency is open", "Contract", "Transactions/Free agents"],
    ["New salary cap", "League", "Contracts/League caps"],
    ["Opening night", "League", "Calendar"],
    ["The playoffs are set", "League", "League/History"],
    ["Northport Aurora are champions", "League", "League/History"],
    ["Draft day", "Scouting", "Scouting/Unsigned picks"],
    ["Something new", "Scouting", "Scouting"],
    ["The world juniors begin", "Scouting", "League/World juniors"],
  ])
    assert.equal(goes(title, kind), to, title);
  l.series = [{}];
  l.draft = { order: [], made: [] };
  assert.equal(goes("The playoffs are set", "League"), "League/Playoffs");
  assert.equal(goes("Draft day", "Scouting"), "Draft");
});

test("a message opens the place to answer while there is an answer to give", async () => {
  const x = await load(),
    l = small(x);
  const p = x.roster(l, l.user)[0],
    foe = l.clubs.find((c) => c.id !== l.user).id;
  const to = (title) => {
    const s = x.subjectOf(l, message(title, { kind: "Trade", playerId: p.id }));
    return s.kind === "player" ? s.id : `${s.page}/${s.tab}`;
  };
  assert.equal(to("Harbor make an offer"), p.id, "the offer is gone, so the player opens");
  l.offers = [
    { id: "a", date: l.date, clubs: [foe, l.user], players: [[], [p.id]], picks: [[], []] },
  ];
  assert.equal(to("Harbor make an offer"), "Transactions/Offers");
  assert.equal(to(`${p.name} is hurt`), p.id);
  assert.equal(to("Canada win the world juniors"), "League/World juniors");
  l.hearings = [{ playerId: p.id, clubId: l.user, date: l.date, club: 1, player: 2 }];
  assert.equal(to(`${p.name} files for arbitration`), "Contracts/Restricted");
  assert.equal(to(`Award for ${p.name}: 3 years`), "Contracts/Restricted");
  l.hearings[0].clubId = foe;
  assert.equal(to(`${p.name} files for arbitration`), p.id);
  // A player who left the league has no page any more.
  delete l.players[p.id];
  assert.equal(to(`${p.name} retires`), "Transactions/undefined");
});

test("players named in a message are found, unless two share the name", async () => {
  const x = await load(),
    l = small(x);
  const [a, b, c] = x.roster(l, l.user);
  Object.assign(a, { name: "Ada Quill" });
  Object.assign(b, { name: "Bo Quarry" });
  Object.assign(c, { name: "Bo Quarry" });
  const n = message("Retirements", { kind: "League", body: "Bo Quarry (37), Ada Quill (39)." });
  assert.deepEqual(
    x.named(l, n).map((p) => p.id),
    [a.id],
  );
  assert.deepEqual(
    x.named(l, { ...n, playerId: b.id }).map((p) => p.id),
    [b.id, a.id],
    "the message says which of the two",
  );
});

test("the calendar holds the dates of the year and what waits for the user", async () => {
  const x = await load(),
    l = small(x),
    d = x.seasonDates(l.season);
  const on = (date) =>
    x
      .agenda(l)
      .filter((e) => e.date === date)
      .map((e) => e.short);
  assert.deepEqual(on(d.deadline), ["Deadline"]);
  assert.ok(on(d.draft).includes("Draft"));
  assert.ok(on(d.market).includes("Free agency"));
  assert.deepEqual(on(d.camp).sort(), ["Camp", "Development"]);
  assert.deepEqual(on(`${l.season}-12-26`), ["World juniors"]);
  l.config.tradeDeadline = false;
  assert.deepEqual(on(d.deadline), []);
  const p = x.roster(l, l.user)[0],
    q = x.roster(l, l.clubs.find((c) => c.id !== l.user).id)[0];
  p.injury = { description: "Knee", until: "2026-11-02" };
  q.injury = { description: "Knee", until: "2026-11-03" };
  const { medical } = await import("../../src/renderer/sim/franchise/medical.mts");
  // The day the trainer expects, not the true one
  assert.ok(on(x.addDays(l.date, medical(l, p).main.days)).includes("Back"));
  assert.deepEqual(on("2026-11-03"), [], "other clubs' players are not listed");
  l.offers = [
    {
      id: "a",
      date: "2026-11-10",
      clubs: [q.clubId, l.user],
      players: [[], [p.id]],
      picks: [[], []],
    },
  ];
  assert.deepEqual(on("2026-11-16"), ["Trade offer"]);
  const dates = x.agenda(l).map((e) => e.date);
  assert.deepEqual(dates, [...dates].sort());
});

test("last days on the calendar are the last days on which the user can still answer", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  const l = small(x);
  const [p, q] = x.roster(l, l.user),
    foe = l.clubs.find((c) => c.id !== l.user).id;
  l.phase = "Free agency";
  l.schedule = [];
  l.date = x.addDays(x.seasonDates(l.season).market, 5);
  l.sheets = [
    {
      id: "s",
      playerId: p.id,
      from: l.user,
      to: foe,
      salary: 5e6,
      years: 3,
      until: x.addDays(l.date, 3),
      picks: [],
    },
  ];
  l.hearings = [
    {
      playerId: q.id,
      clubId: l.user,
      date: x.addDays(l.date, -1),
      club: 1e6,
      player: 3e7,
      award: { salary: 3e7, years: 1 },
    },
  ];
  for (const r of [p, q]) {
    r.status = "rights";
    r.contract = null;
  }
  const last = (short) => x.agenda(l).find((e) => e.short === short).date;
  const sheet = last("Offer sheet");
  assert.equal(last("Award"), l.date);
  let now = l;
  while (now.date < sheet) now = (await x.advance(now, quickEngine, "day")).league;
  assert.equal(now.sheets.filter((s) => s.id === "s").length, 1, "still open on the last day");
  assert.equal(
    now.hearings.some((h) => h.playerId === q.id),
    false,
    "settled after its last day",
  );
  now = (await x.advance(now, quickEngine, "day")).league;
  assert.equal(now.sheets.filter((s) => s.id === "s").length, 0, "gone the day after");
});

test("Back returns to the inbox and its place from a page, and from a player opened there", async () => {
  // Node takes a .ts file for CommonJS. The pages build it as a module.
  require("node:module").registerHooks({
    load: (url, context, next) =>
      next(
        url,
        url.endsWith("/ui/store.ts") ? { ...context, format: "module-typescript" } : context,
      ),
  });
  global.window = { scrollY: 0, scrollTo: (_, y) => (window.scrollY = y) };
  global.requestAnimationFrame = (f) => f();
  const s = await import(`${sim}ui/store.ts`),
    now = () => {
      const { page, player, trail } = s.useFranchise.getState();
      return [page, player, trail.length];
    };
  s.go("Inbox", "Trade");
  s.keep("Inbox message", "7");
  window.scrollY = 420;
  s.openPage("Owner");
  assert.deepEqual(now(), ["Owner", null, 1]);
  assert.equal(window.scrollY, 0);
  let restored = false;
  window.document = {
    activeElement: {
      isConnected: true,
      focus: () => {
        restored = true;
      },
    },
  };
  s.openPlayer("p1");
  assert.deepEqual(now(), ["Owner", "p1", 2]);
  s.back();
  assert.ok(restored, "#177 Back restores keyboard focus to the player button");
  assert.deepEqual(now(), ["Owner", null, 1]);
  s.back();
  assert.deepEqual(now(), ["Inbox", null, 0]);
  assert.equal(window.scrollY, 420);
  const { tab } = s.useFranchise.getState();
  assert.deepEqual([tab.Inbox, tab["Inbox message"]], ["Trade", "7"]);
  s.openPage("Transactions", "Offers");
  assert.equal(s.useFranchise.getState().tab.Transactions, "Offers");
  s.go("Home");
  assert.deepEqual(now(), ["Home", null, 0], "the navigation starts afresh");
});
