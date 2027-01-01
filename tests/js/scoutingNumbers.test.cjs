// Leagues and points in Scouting: the same numbers as on the League page, and no true ratings.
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
    "core",
    "create",
    "scouting",
    "scoutViews",
    "season",
    "world",
    "prospectNumbers",
    "records",
  ];
  const pages = ["World", "Scouting", "ProspectCompare", "PlayerPage"];
  x = Object.assign(
    {},
    ...(await Promise.all([
      ...rules.map((n) => at(`franchise/${n}.mts`)),
      ...pages.map((n) => at(`pages/${n}.tsx`)),
    ])),
  );
  const { createElement } = await import("react"),
    { renderToStaticMarkup } = await import("react-dom/server");
  const { useFranchise } = await at("ui/store.ts");
  useFranchise.getInitialState().tab.Draft = "Prospects";
  x.draw = (Page, props) =>
    renderToStaticMarkup(createElement(Page, props)).replaceAll("&#x27;", "'");
});
test.after(() => server?.close());

/** A career in March, with only the prospect leagues played */
function march() {
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 9 });
  l.date = `${l.season + 1}-03-01`;
  x.playWorld(l);
  return l;
}
/** The rows of the first table with this name, as text per heading */
function table(html, label) {
  const part = html.slice(html.indexOf(`aria-label="${label}"`));
  const [, head, body] = part.match(/<thead>(.*?)<\/thead><tbody>(.*?)<\/tbody>/);
  const text = (cells) => cells.map((c) => c.replace(/<svg.*?<\/svg>|<[^>]+>/g, "").trim());
  const names = text(head.match(/<th[ >].*?<\/th>/g)).map((n) =>
    n.replace(/[^\w%/ #]/g, "").trim(),
  );
  return body.match(/<tr.*?<\/tr>/g).map((r) => {
    const cells = text(r.match(/<td.*?<\/td>/g));
    return Object.fromEntries(names.map((n, i) => [n || "button" + i, cells[i]]));
  });
}
const rowsOf = (l, players) =>
  players.map((p, i) => ({
    p,
    r: x.report(l, p),
    n: x.numbersOf(l, p),
    rank: i + 1,
    mine: null,
  }));

test("Scouting shows the games and points of the League page", () => {
  const l = march();
  const league = table(x.draw(x.World, { l }), "Prospect statistics"),
    list = table(x.draw(x.Scouting, { l }), "Prospects");
  const byName = new Map(list.map((r) => [r.Player, r]));
  let same = 0;
  for (const r of league) {
    const mine = byName.get(r.Player);
    if (!mine || x.prospects(l).filter((p) => p.name === r.Player).length > 1) continue;
    assert.deepEqual([mine.GP, mine.PTS, mine["PTS/G"]], [r.GP, r.PTS, r["PTS/G"]], r.Player);
    same++;
  }
  assert.ok(same >= 5, `only ${same} prospects are on both pages`);
  // The rest are not on the first page of either table, so they are checked against the season line.
  for (const p of x.prospects(l)) {
    const { now, league: name, team } = x.numbersOf(l, p);
    assert.equal(now, l.world.stats[p.id]?.gp ? l.world.stats[p.id] : null);
    if (now) assert.equal(now.team, team);
    assert.equal(name, x.leagueOfTeam(team).name);
  }
});

test("a row in Scouting holds the scouts' ranges and results, and nothing else", () => {
  const l = march();
  for (const p of x.prospects(l)) {
    x.watch(l, p, "scout", 65, 100);
    l.scouting.knowledge[p.id] = 100;
  }
  const rows = table(x.draw(x.Scouting, { l }), "Prospects");
  assert.equal(rows.length, 50);
  for (const row of rows) {
    const p = x
      .prospects(l)
      .find((q) => q.name === row.Player && x.span(x.report(l, q).now) === row.Now);
    const { now, short } = x.numbersOf(l, p),
      goalie = p.position === "G";
    const { Scouts, Mine, button16, button17, ...shown } = row;
    assert.deepEqual(shown, {
      Player: p.name,
      Pos: p.position,
      Age: String(x.ageOf(l, p)),
      Nation: p.nation,
      Now: x.span(x.report(l, p).now),
      Potential: x.span(x.report(l, p).ceiling),
      Learns: x.report(l, p).learns,
      Scouted: "100%",
      Confidence: x.report(l, p).confidence,
      League: short,
      GP: now ? String(now.gp) : "—",
      PTS: now && !goalie ? String(now.g + now.a) : "—",
      "PTS/G": now && !goalie ? ((now.g + now.a) / now.gp).toFixed(2) : "—",
      "SV%": now && goalie ? x.threes(1 - now.ga / now.sa) : "—",
    });
  }
});

test("the comparison shows league, points and save percentage, and leaves ratings out", () => {
  const l = march();
  const skater = x.prospects(l).find((p) => p.position === "C" && l.world.stats[p.id]?.gp),
    goalie = x.prospects(l).find((p) => p.position === "G" && l.world.stats[p.id]?.sa);
  const s = l.world.stats[skater.id],
    g = l.world.stats[goalie.id];
  goalie.world = [
    { season: l.season, team: "Canada juniors", gp: 2, g: 0, a: 0, sa: 50, ga: 5, w: 1 },
  ];
  skater.world = [{ ...s, season: l.season - 1, gp: 40, g: 10, a: 21 }];
  x.watch(l, skater, "scout", 65, 70);
  l.scouting.knowledge[skater.id] = 70;
  const html = x.draw(x.ProspectCompare, {
    l,
    rows: rowsOf(l, [skater, goalie]),
    actions: () => null,
  });
  const line = (label) =>
    html
      .match(new RegExp(`<tr><th scope="row">${label}</th>(.*?)</tr>`))?.[1]
      .match(/<td.*?<\/td>/g)
      .map((c) => c.replace(/<[^>]+>/g, ""));
  assert.deepEqual(line("Points"), [String(s.g + s.a), "—"]);
  assert.deepEqual(line("Goals"), [String(s.g), "—"]);
  assert.deepEqual(line("Save percentage"), ["—", x.threes(1 - g.ga / g.sa)]);
  assert.deepEqual(line("Club"), [s.team, g.team]);
  assert.deepEqual(line("Season before"), ["31 points in 40 games", "—"]);
  assert.deepEqual(line("World juniors"), ["—", ".900 in 2 games"]);
  assert.deepEqual(line("Confidence"), [x.report(l, skater).confidence, "Low"]);
  assert.deepEqual(line("Last watched"), [x.shortDate(l.date), "—"]);
  // A stored opinion survives a change in the real ratings.
  for (const k of Object.keys(skater.ratings)) skater.ratings[k] += 3;
  skater.potential = 99;
  const after = x.draw(x.ProspectCompare, {
    l,
    rows: rowsOf(l, [skater, goalie]),
    actions: () => null,
  });
  assert.equal(after, html);
});

test("the player's page shows the current prospect report and the saved report after the draft", () => {
  let l = march();
  const [p] = x.prospects(l);
  x.watch(l, p, "scout", 90, 85);
  l.scouting.knowledge[p.id] = 85;
  const view = x.report(l, p);
  const before = x.draw(x.PlayerPage, { l, p });
  assert.ok(before.includes(x.span(view.ceiling)));
  assert.match(before, new RegExp(`<dt>Confidence</dt><dd>${view.confidence}</dd>`));
  l.draft = {
    order: [l.user, ...l.clubs.map((c) => c.id).filter((id) => id !== l.user)],
    made: [],
  };
  l = x.draftPlayer(l, p.id);
  delete l.scouting.views;
  l.players[p.id].potential = 99;
  const after = x.draw(x.PlayerPage, { l, p: l.players[p.id] });
  assert.ok(
    after.includes(
      `On draft day our scouts saw a peak of ${x.span(view.ceiling)}, ${view.confidence.toLowerCase()} confidence.`,
    ),
  );
});

test("a career without prospect leagues yet shows dashes", () => {
  const l = march();
  delete l.world;
  const rows = table(x.draw(x.Scouting, { l }), "Prospects");
  assert.ok(rows.every((r) => r.GP === "—" && r.PTS === "—" && r.League));
});
test("Overview separates recorded tendencies, club skills and dated learning without leaking grades", () => {
  const l = march();
  const centers = Object.values(l.players).filter((p) => p.status === "club" && p.position === "C");
  const own = centers.find((p) => p.clubId === l.user),
    other = centers.find((p) => p.clubId !== l.user);
  const render = (p) => x.draw(x.PlayerPage, { l, p });
  const evidence = (p) => render(p).split('class="fx-evidence">')[1].split("</div>")[0];
  for (const p of centers)
    l.stats[p.id] = {
      ...x.blank(l.season, false, p.clubId),
      gp: 20,
      toi: 18000,
      attempts: 40,
      passes: 560,
    };
  own.ratings.shooting = 85;
  own.ratings.passing = 77;
  assert.match(evidence(own), /Skill emphasis/);
  l.stats[other.id].attempts = 150;
  const view = evidence(other);
  assert.match(view, /Shoot-first/);
  assert.doesNotMatch(view, /Skill emphasis/);
  other.ratings.shooting = 30;
  other.ratings.passing = 98;
  other.potential = 97;
  assert.equal(evidence(other), view);
  const goalie = Object.values(l.players).find((p) => p.status === "club" && p.position === "G");
  assert.match(evidence(goalie), /Goalie style unavailable/);
  const prospect = Object.values(l.players).find((p) => p.status === "pool");
  prospect.estimatedBirth = true;
  assert.match(render(prospect), /Born<\/dt><dd>Unknown/);
  assert.match(evidence(prospect), /Intangibles.*Learning pace.*Unknown/);
  l.scouting.knowledge[prospect.id] = 91;
  x.watch(l, prospect, "regional", 82, 91);
  assert.match(evidence(prospect), /scout report/);
});
test("progress alone cannot move a prospect's profile ring or reorder scouted neighbours", () => {
  const l = march();
  const [target, first, second, hidden] = x.prospects(l).slice(0, 4);
  for (const p of [target, first, second]) {
    l.scouting.knowledge[p.id] = 90;
    x.watch(l, p, "scout", 71, 90);
  }
  l.scouting.knowledge[hidden.id] = 95;
  const draw = (p) => x.draw(x.PlayerPage, { p, l });
  const baseline = draw(target),
    unknown = draw(hidden);
  assert.ok(baseline.includes(first.name));
  assert.ok(!baseline.includes(hidden.name));
  assert.ok(unknown.includes("No comparison available"));
  for (const key of Object.keys(hidden.ratings)) hidden.ratings[key] = 99;
  hidden.potential = 99;
  assert.equal(draw(hidden) === unknown, true, "unobserved player's own profile changed");
  assert.equal(draw(target) === baseline, true, "unobserved rival moved ranked peers");
});
