// A whole draft on the draft page. The real pages are drawn at every step, without a browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const sim = "/src/renderer/sim/";
let server;
test.before(async () => {
  const { createServer } = await import("vite");
  server = await createServer({
    root: path.join(__dirname, "../.."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
});
test.after(() => server?.close());

async function load() {
  const at = (file) => server.ssrLoadModule(sim + file);
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "season", "scouting", "scoutViews"].map((n) => at(`franchise/${n}.mts`)),
    )),
  );
  const { createElement } = await import("react"),
    { renderToStaticMarkup } = await import("react-dom/server");
  const [{ Draft }, { Scouting }, { useFranchise }] = await Promise.all([
    at("pages/Draft.tsx"),
    at("pages/Scouting.tsx"),
    at("ui/store.ts"),
  ]);
  const draw = (Page) => (l) =>
    renderToStaticMarkup(createElement(Page, { l })).replaceAll("&#x27;", "'");
  // Pages drawn without a browser read the state the store began with.
  const tab = (name) => void (useFranchise.getInitialState().tab.Draft = name);
  return { ...x, page: draw(Draft), scouting: draw(Scouting), tab };
}
const count = (html, text) => html.split(text).length - 1;
function league(x) {
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
  l.scouting.list = x
    .prospects(l)
    .slice(3, 5)
    .map((p) => p.id);
  return l;
}

test("a whole draft can be done on the draft page", async () => {
  const x = await load();
  let l = league(x);
  const mine = x.prospects(l).find((p) => p.id === l.scouting.list[0]);
  let html = x.page(l);
  assert.match(html, /Prospect Watchlist/);
  assert.ok(html.includes(mine.name), "the shortlist shows before the draft");
  assert.equal(count(html, 'aria-label="Draft '), 0);

  x.openDraft(l);
  const all = x.turns(l),
    own = all.filter((t) => t.clubId === l.user);
  let picks = 0;
  for (let i = 0; i < 100 && x.onClock(l); i++) {
    const clock = x.onClock(l);
    html = x.page(l);
    assert.ok(html.includes(`Round ${clock.round}, pick ${clock.overall}`));
    assert.match(html, /Draft board/);
    assert.equal(count(html, "On the clock<"), 1, "one pick of the board is on the clock");
    assert.equal(count(html, ">Next pick<"), clock.clubId === l.user ? 0 : 1);
    if (clock.clubId !== l.user) {
      assert.equal(count(html, 'aria-label="Draft '), 0, "nobody can be drafted out of turn");
      const left = own.some((t) => t.overall > clock.overall);
      assert.equal(html.includes("Go to my next pick"), left);
      l = x.runDraft(l);
      continue;
    }
    assert.match(html, /You are on the clock/);
    assert.equal(html.includes("Go to my next pick"), false);
    const names = [...html.matchAll(/aria-label="Draft ([^"]+)"/g)].map((m) => m[1]);
    assert.ok(names.length > 0);
    // The button at the top of the list belongs to the scouts' first choice.
    const first = x.prospects(l).sort((a, b) => x.report(l, b).rank - x.report(l, a).rank)[0];
    assert.equal(names[0], first.name);
    l = x.draftPlayer(l, first.id);
    picks++;
  }
  assert.equal(picks, own.length);
  assert.equal(l.draft.made.length, all.length);
  html = x.page(l);
  assert.match(html, /The draft is over/);
  assert.match(html, /Sign your picks/);
  // One page of the table holds a round.
  for (const m of l.draft.made.slice(0, 8)) assert.ok(html.includes(l.players[m.playerId].name));
});

test("Scouting works before, during and after the draft, and no longer drafts", async () => {
  const x = await load();
  let l = league(x);
  x.tab("Prospects");
  const see = () => {
    const html = x.scouting(l);
    assert.match(html, /aria-label="Prospects"/);
    assert.equal(count(html, ">Draft</button>"), 0);
    return html;
  };
  assert.match(see(), /Prospect Watchlist \(2\)/);
  x.openDraft(l);
  see();
  l = x.runDraft(l, true);
  see();
  assert.equal(x.blocker(l), null);
});

test("the saved Shortlist tab and scout route display as Prospect Watchlist", async () => {
  const x = await load(),
    l = league(x);
  x.tab("Shortlist");
  const watch = x.scouting(l);
  assert.match(watch, /Prospect Watchlist \(2\)/);
  assert.match(watch, /off your prospect watchlist/);
  assert.doesNotMatch(watch, />Shortlist|your shortlist/i);
  x.tab("Scouts");
  assert.match(x.scouting(l), /value="Shortlist"[^>]*>Prospect Watchlist<\/option>/);
  l.scouting.list = [];
  x.tab("Shortlist");
  assert.match(x.scouting(l), /Your prospect watchlist is empty/);
});

test("the draft page shows what the scouts report, never a prospect's true rating", async () => {
  const x = await load();
  const l = league(x);
  x.openDraft(l);
  for (const p of x.prospects(l)) {
    x.watch(l, p, "scout", 65, 100);
    l.scouting.knowledge[p.id] = 100;
  }
  x.tab("Prospects");
  const html = x.page(l);
  assert.match(html, />Confidence<\/button>/);
  const rows = html.match(/<tr[^>]*>.*?<\/tr>/g).filter((r) => r.includes("fx-name"));
  assert.ok(rows.length >= 20);
  for (const r of rows) assert.match(r, /\d+–\d+.*\d+–\d+/, "ranges, also when fully scouted");
});

test("a waiting draft sends the user to the draft page", async () => {
  const x = await load();
  const l = league(x);
  x.openDraft(l);
  assert.equal(x.blocker(l).page, "Draft");
});

test("Scouting does not grade remaining unsigned rights as a summer draft class", async () => {
  const x = await load();
  let l = league(x);
  l.phase = "Draft";
  l.date = x.seasonDates(l.season).draft;
  x.openDraft(l);
  assert.match(x.scouting(l), /2027 draft, Jun 26/);
  l = x.runDraft(l, true);
  const quiet = { info: { id: "none", name: "None" } };
  l = (await x.advance(l, quiet, "phase")).league;
  assert.equal(l.phase, "Free agency");
  assert.equal(x.prospects(l).length, 0);
  assert.ok(
    Object.values(l.players).some((p) => p.status === "rights" && p.drafted?.year === 2027),
  );
  const html = x.scouting(l);
  assert.match(html, /The next draft class arrives at training camp/);
  assert.doesNotMatch(html, /2027 draft, Jun 26/);
});
