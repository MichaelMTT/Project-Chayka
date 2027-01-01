// The Rankings tab: three views of each draft class, drawn from the read-only feed alone.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const sim = "/src/renderer/sim/";
let server, x;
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
  const at = (file) => server.ssrLoadModule(sim + file);
  const rules = [
    "create",
    "core",
    "scouting",
    "scoutViews",
    "storage",
    "cohorts",
    "draftEligibility",
    "prospectBoard",
    "prospectRanks",
    "world",
  ];
  x = Object.assign({}, ...(await Promise.all(rules.map((n) => at(`franchise/${n}.mts`)))));
  const { createElement } = await import("react"),
    { renderToStaticMarkup } = await import("react-dom/server");
  const { Scouting } = await at("pages/Scouting.tsx"),
    { useFranchise } = await at("ui/store.ts");
  const state = useFranchise.getInitialState();
  // Pages drawn without a browser read the state the store began with.
  x.see = (l, view, year, filter) => {
    state.tab = {
      Draft: "Rankings",
      ...(view && { "Rankings view": view }),
      ...(year && { "Rankings class": String(year) }),
      ...(filter && { "Filter:Rankings": JSON.stringify(filter) }),
    };
    return renderToStaticMarkup(createElement(Scouting, { l })).replaceAll("&#x27;", "'");
  };
  x.tab = (l, name) => {
    state.tab = { Draft: name };
    return renderToStaticMarkup(createElement(Scouting, { l })).replaceAll("&#x27;", "'");
  };
});
test.after(() => server?.close());

/** A career in March with rolling classes and played prospect leagues. Scouts saw `seen` players. */
function career(seen = 6) {
  const l = x.openCohorts(
    x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 9 }),
  );
  l.date = `${l.season + 1}-03-01`;
  x.playWorld(l);
  for (const p of x.prospects(l).slice(0, seen)) {
    x.watch(l, p, "scout", 65, 60);
    l.scouting.knowledge[p.id] = 60;
  }
  return l;
}
/** Row ids and the text of their cells by column, in the order shown */
function rows(html) {
  const at = html.indexOf('aria-label="Prospect rankings"');
  if (at < 0) return [];
  const body = html.slice(at).match(/<tbody>(.*?)<\/tbody>/)[1];
  return [...body.matchAll(/<tr[^>]*data-row="([^"]+)"[^>]*>(.*?)<\/tr>/g)].map(
    ([, id, cells]) => ({
      id,
      ...Object.fromEntries(
        [...cells.matchAll(/<td data-col="(\w+)"[^>]*>(.*?)<\/td>/g)].map(([, key, v]) => [
          key,
          v.replace(/<svg.*?<\/svg>|<[^>]+>/g, "").trim(),
        ]),
      ),
    }),
  );
}
const pressed = (html) =>
  [...html.matchAll(/class="fx-quick" aria-pressed="true"[^>]*>([^<]+)</g)].map((m) => m[1]);

test("the tab opens on the own scouts' ranking of the next draft, best first", () => {
  const l = career();
  const html = x.see(l);
  assert.deepEqual(pressed(html), ["Own Scouts Top 100"]);
  const shown = rows(html);
  const wanted = x
    .selectProspectRanks(x.prospectBoard(l), x.draftYear(l), "org-top-100")
    .map((r) => r.id);
  assert.equal(shown.length, 6);
  assert.deepEqual(
    shown.map((r) => r.id),
    wanted,
  );
  assert.deepEqual(
    shown.map((r) => r.org),
    ["1", "2", "3", "4", "5", "6"],
  );
  assert.ok(shown.every((r) => r.year === String(l.season + 1) && r.confidence !== "No report"));
});

test("the public view has its own order and never more than 100", () => {
  const l = career();
  const shown = rows(x.see(l, "public-top-100"));
  const wanted = x.selectProspectRanks(x.prospectBoard(l), x.draftYear(l), "public-top-100");
  assert.ok(wanted.length > 10 && wanted.length <= 100);
  assert.deepEqual(
    shown.map((r) => r.id),
    wanted.slice(0, 50).map((r) => r.id),
  );
  assert.deepEqual(
    shown.map((r) => r.public),
    shown.map((_, i) => String(i + 1)),
  );
});

test("All Eligible has everyone, and says who is unranked", () => {
  const l = career();
  const all = x.selectProspectRanks(x.prospectBoard(l), x.draftYear(l));
  const html = x.see(l, "all-eligible");
  assert.match(html, new RegExp(`${all.length} rows`));
  const shown = rows(html);
  assert.equal(shown.length, 50);
  assert.ok(shown.slice(0, 6).every((r, i) => r.org === String(i + 1)));
  for (const r of shown.slice(6)) {
    assert.equal(r.org, "Unranked");
    assert.equal(r.confidence, "No report");
    assert.equal(r.seen, "—");
  }
});

test("hidden ratings change nothing on the page, and no card estimates an unseen player", () => {
  const l = career();
  const views = ["org-top-100", "public-top-100", "all-eligible"];
  // The sentence about the class in the heading is older and has its own rules.
  const list = (v) => x.see(l, v).split('class="fx-fill"')[1];
  const before = views.map(list);
  for (const html of before) {
    assert.doesNotMatch(html, /fx-spot/);
    assert.doesNotMatch(html, /Overall|Potential/);
  }
  for (const p of Object.values(l.players))
    if (p.status === "pool") {
      p.potential = 40 + (p.id.length % 60);
      for (const k of Object.keys(p.ratings)) p.ratings[k] = 99;
    }
  assert.deepEqual(views.map(list), before);
});

test("each future class can be opened, without ranks that nobody made", () => {
  const l = career();
  for (const year of [l.season + 2, l.season + 3]) {
    const wanted = x.selectProspectRanks(x.prospectBoard(l, year), year);
    assert.ok(wanted.length, String(year));
    const shown = rows(x.see(l, "all-eligible", year));
    assert.deepEqual(
      shown.map((r) => r.id),
      wanted.slice(0, 50).map((r) => r.id),
    );
    assert.ok(shown.every((r) => r.org === "Unranked" && r.year === String(year)));
    assert.match(
      x.see(l, "org-top-100", year),
      new RegExp(`no dated reports on the ${year} class`),
    );
    // Results of this season already rank some of them. Without any, the page says so.
    assert.deepEqual(
      rows(x.see(l, "public-top-100", year)).map((r) => r.id),
      x
        .selectProspectRanks(x.prospectBoard(l, year), year, "public-top-100")
        .slice(0, 50)
        .map((r) => r.id),
    );
    assert.match(
      x.see({ ...l, world: undefined }, "public-top-100", year),
      new RegExp(`No public ranking of the ${year}`),
    );
  }
  // A class that has passed is not kept after the draft moved on.
  assert.match(x.see(l, "", l.season), new RegExp(`value="${l.season + 1}" selected=""`));
});

test("position, league and the watchlist narrow a class without changing its ranks", () => {
  const l = career(30);
  const full = rows(x.see(l));
  const league = full[3].league;
  const some = rows(x.see(l, "", 0, { league }));
  assert.ok(some.length && some.length < full.length);
  assert.deepEqual(
    some,
    full.filter((r) => r.league === league),
  );
  const goalies = rows(x.see(l, "all-eligible", 0, { position: "G" }));
  assert.ok(goalies.length && goalies.every((r) => r.pos === "G"));
});

test("a watched future player keeps one identity, is found from the watchlist and survives a reload", () => {
  let l = career();
  const year = l.season + 2;
  const [first] = x.selectProspectRanks(x.prospectBoard(l, year), year);
  l = x.shortlist(l, first.id);
  l = x.checkLeague(JSON.parse(JSON.stringify(l)));
  const shown = rows(x.see(l, "all-eligible", year, { mine: "yes" }));
  assert.deepEqual(
    shown.map((r) => [r.id, r.list]),
    [[first.id, "Watching"]],
  );
  assert.match(x.tab(l, "Shortlist"), new RegExp(`${year} draft \\(1\\)`));
  // Also beside a list for the next draft
  l = x.shortlist(l, x.prospects(l)[0].id);
  assert.match(x.tab(l, "Shortlist"), new RegExp(`${year} draft \\(1\\)`));
});

test("Prospect Watch is named only in its own class, as results and not as a promise", () => {
  const l = career();
  const [best] = x.selectProspectRanks(x.prospectBoard(l), x.draftYear(l), "public-top-100");
  const sample = {
    season: l.season,
    league: "cju",
    games: 40,
    points: 90,
    percentile: 99,
    peers: 20,
  };
  l.prospectSpotlight = {
    playerId: best.id,
    draftYear: x.draftYear(l),
    asOf: l.date,
    through: l.date,
    publicRank: 1,
    evidence: [sample, sample],
  };
  const html = x.see(l, "public-top-100");
  assert.match(html, /90 points in 40 games\. Results only, not a scouting report or a promise/);
  assert.equal(html.split('aria-label="Prospect Watch"').length, 2);
  assert.doesNotMatch(x.see(l, "all-eligible", l.season + 2), /data-prospect-watch/);
  l.prospectSpotlight = { ...l.prospectSpotlight, asOf: x.addDays(l.date, 1) };
  assert.doesNotMatch(x.see(l, "public-top-100"), /data-prospect-watch/);
});

test("between the draft and camp the later classes stay open", () => {
  const l = career();
  l.phase = "Free agency";
  l.date = `${l.season + 1}-07-10`;
  const html = x.see(l, "all-eligible");
  assert.match(html, new RegExp(`value="${l.season + 2}" selected=""`));
  assert.ok(rows(html).length);
});
