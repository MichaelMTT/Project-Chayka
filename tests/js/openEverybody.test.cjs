// J11: every person and every junior or college club can be opened, and Back returns to where one was.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const sim = "/src/renderer/sim/";
let server, x;
test.before(async () => {
  global.window = { scrollY: 0, scrollTo: (_, y) => (window.scrollY = y) };
  global.requestAnimationFrame = (f) => f();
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
  x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "franchise/core.mts",
        "franchise/create.mts",
        "franchise/world.mts",
        "franchise/worldClubs.mts",
        "ui/store.ts",
        "ui/find.ts",
        "ui/coaches.mts",
        "pages/World.tsx",
        "pages/WorldClub.tsx",
        "pages/GamePage.tsx",
        "pages/Inbox.tsx",
        "pages/Preview.tsx",
        "pages/PlayerPage.tsx",
        "pages/League.tsx",
      ].map(at),
    )),
  );
  const { createElement } = await import("react"),
    { renderToStaticMarkup } = await import("react-dom/server");
  x.draw = (Page, props) =>
    renderToStaticMarkup(createElement(Page, props)).replaceAll("&#x27;", "'");
});
test.after(() => server?.close());
const league = () =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 9 });
const buttons = (html) =>
  [...html.matchAll(/<button class="fx-name"[^>]*>(.*?)<\/button>/g)].map((m) =>
    m[1].replace(/<[^>]+>/g, ""),
  );
const now = () => {
  const { page, player, tab, trail } = x.useFranchise.getState();
  return [page, player, tab.League, tab[x.teamKey] ?? "", tab[x.worldKey] ?? "", trail.length];
};

test("every junior and college club has a page that opens everyone known there", () => {
  const l = league();
  l.date = `${l.season + 1}-01-10`;
  x.playWorld(l);
  const everyone = Object.values(l.players).filter((p) => x.inWorld(l, p));
  let seen = 0;
  for (const w of x.worldLeagues)
    for (const team of w.clubs) {
      const html = x.draw(x.WorldClub, { l, team }),
        names = buttons(html);
      const own = everyone.filter((p) => x.teamOf(p) === team);
      for (const p of own) assert.ok(names.includes(p.name), `${p.name} at ${team}`);
      assert.ok(names.includes(w.name), "leads back to the league");
      assert.doesNotMatch(html, /OVR|Overall|Potential/);
      seen += own.length;
    }
  assert.equal(seen, everyone.length);
  assert.ok(seen > 50);
});
test("a club page works before the first game and after someone has moved on", () => {
  const l = league(),
    p = Object.values(l.players).find((q) => q.status === "pool");
  const team = x.teamOf(p);
  delete l.world;
  assert.match(x.draw(x.WorldClub, { l, team }), /No games yet this season/);
  p.world = [{ season: l.season - 1, team, gp: 40, g: 10, a: 10 }];
  Object.assign(p, { status: "club", clubId: l.user });
  const html = x.draw(x.WorldClub, { l, team });
  assert.ok(html.indexOf(p.name) > html.indexOf("Played here before"), "no longer in the lineup");
});
test("the lists of the leagues open their clubs", () => {
  const l = league();
  l.date = `${l.season}-12-01`;
  x.playWorld(l);
  const names = new Set(buttons(x.draw(x.World, { l })));
  for (const w of x.worldLeagues) for (const team of w.clubs) assert.ok(names.has(team), team);
});
test("Back undoes each step, also between two clubs on the same page", () => {
  const [a, b] = x.worldLeagues[0].clubs;
  x.go("League", "Other leagues");
  x.keep(x.worldKey, x.worldLeagues[0].name);
  const list = now();
  window.scrollY = 300;
  x.openTeam(a);
  const first = now();
  assert.deepEqual(first.slice(2, 4), ["Other leagues", a]);
  x.openTeam(b);
  x.openPlayer("p1");
  x.openWorld(x.worldLeagues[1].name);
  assert.deepEqual(now(), ["League", null, "Other leagues", "", x.worldLeagues[1].name, 4]);
  x.back();
  assert.deepEqual(now().slice(0, 4), ["League", "p1", "Other leagues", b]);
  x.back();
  assert.deepEqual(now().slice(1, 4), [null, "Other leagues", b]);
  x.back();
  assert.deepEqual(now(), first);
  x.back();
  assert.deepEqual(now(), list);
  assert.equal(window.scrollY, 300);
});
test("a club opened from the standings gives the standings back", () => {
  x.go("League", "Standings");
  x.openClub("c3");
  const { tab } = x.useFranchise.getState();
  assert.deepEqual([tab.League, tab[x.clubKey]], ["Clubs", "c3"]);
  x.back();
  assert.equal(x.useFranchise.getState().tab.League, "Standings");
  x.openTeam(x.worldLeagues[0].clubs[0]);
  x.go("League");
  assert.equal(now()[3], "", "the navigation does not stay on a junior club");
});
test("the search finds draft prospects, after the others and without a hint of their rating", () => {
  const l = league();
  const pool = Object.values(l.players).filter((p) => p.status === "pool"),
    [low, high] = [...pool]
      .sort((a, b) => a.potential - b.potential)
      .filter((_, i, all) => !i || i === all.length - 1);
  low.name = "Aab Zzyx";
  high.name = "Bab Zzyx";
  const signed = Object.values(l.players).find((p) => p.status === "club");
  signed.name = "Cab Zzyx";
  assert.deepEqual(
    x.findPlayers(l, "zzyx").map((p) => p.name),
    ["Cab Zzyx", "Aab Zzyx", "Bab Zzyx"],
  );
});
test("a game report opens scorers, helpers and the three stars", () => {
  const l = league();
  const [a, b, c, d] = x.roster(l, l.clubs[1].id).filter((p) => p.position !== "G");
  const game = {
    ...l.schedule.find((g) => ![g.home, g.away].includes(l.user)),
    result: {
      score: [1, 0],
      finish: "REG",
      shots: [20, 20],
      engine: "test",
      preview: false,
      goals: [{ player: a.id, clubId: l.clubs[1].id, period: 1, clock: 60, assists: [b.id, c.id] }],
      stars: [d.id, "gone"],
      byPeriod: [[1], [0]],
    },
  };
  const html = x.draw(x.GamePage, { l, game });
  const names = buttons(html);
  for (const p of [a, b, c]) assert.ok(names.includes(p.name), p.name);
  // A star is a small card, with the position and club after the name.
  assert.ok(html.includes(`<strong>${d.name}</strong>`), d.name);
  assert.match(html, /Retired player/);
});
test("a message shows the card of its player, and opens everyone it names", () => {
  const l = league();
  const [a, b] = x.roster(l, l.clubs[1].id);
  l.news = [
    {
      id: 1,
      date: l.date,
      kind: "Trade",
      title: `${a.name} traded`,
      body: `${x.clubName(l.clubs[2])} send ${a.name} and ${b.name} to ${x.clubName(l.clubs[1])}.`,
      playerId: a.id,
    },
  ];
  const html = x.draw(x.Inbox, { l });
  assert.ok(html.includes(`aria-label="Card of ${a.name}"`));
  assert.ok(html.includes("Full profile"));
  for (const name of [a.name, b.name, x.clubName(l.clubs[1]), x.clubName(l.clubs[2])])
    assert.ok(buttons(html).includes(name), name);
});
test("a card never shows the true ratings of a prospect", () => {
  const l = league();
  const p = Object.values(l.players).find((q) => q.status === "pool");
  l.news = [
    { id: 1, date: l.date, kind: "Scouting", title: p.name, body: "Seen.", playerId: p.id },
  ];
  for (const html of [x.draw(x.Inbox, { l }), x.draw(x.PlayerPage, { l, p })]) {
    assert.ok(!html.includes("fx-skills"));
    assert.ok(!html.includes("fx-radar"));
  }
});
test("a game to come has a preview with both clubs", () => {
  const l = league();
  const game = l.schedule.find((g) => !g.result);
  const html = x.draw(x.PreviewPage, { l, game });
  for (const id of [game.home, game.away])
    assert.ok(buttons(html).includes(l.clubs.find((c) => c.id === id).nickname));
  assert.match(html, /Best goalie/);
});
test("a coach's photo goes to the head coach of that name only", () => {
  const faces = x.coachFaces(
    [
      "coach_id,first_name,last_name,team,portrait_id,portrait_file",
      "1,Test,Coach,A,1,portraits/coaches/1.png",
      "2,Same,Name,B,2,portraits/coaches/2.png",
      "3,Same,Name,C,3,portraits/coaches/3.png",
      "4,Out,Side,D,4,portraits/../../4.png",
      "5,No,Photo,E,5,",
    ].join("\n"),
  );
  assert.deepEqual([...faces.values()], ["portraits/coaches/1.png"]);
  assert.equal(
    x.coachFace(faces, { name: "Test Coach", role: "Head coach" }),
    "portraits/coaches/1.png",
  );
  assert.equal(x.coachFace(faces, { name: "Test Coach", role: "Scout" }), undefined);
  assert.equal(x.coachFaces(undefined).size, 0);
});
