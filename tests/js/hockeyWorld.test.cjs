// The adapter behind Hockey World. It reads the career and the local folder, and adds nothing to them.
const test = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const at = (f) => require("../../src/renderer/sim/franchise/" + f + ".mts");
const w = at("hockeyWorld");
const { createLeague, defaultConfig } = at("create");
const { backgroundSeason } = at("backgroundRounds");
const { unofficialIndex } = at("unofficial");
const career = () =>
  createLeague({ ...defaultConfig(), seed: 7, clubs: 8, playoffClubs: 4, games: 28 });
const tables = {
  teams:
    "team_id,name,league,city\n1,Northern Lights,International,Kiruna\n2,Harbour Lynx,International,TXT_X\n3,Stone Oaks,International,\n4,Fake,USHL,",
  players:
    "game_id,team,league,first_name,last_name,birth_date,position\n1,Northern Lights,International,Nils,Marin,2004-01-02,C\n2,Harbour Lynx,International,Arlo,Hill,2003-01-02,G",
};
const club = (id, name) => ({ id, name, players: [] });
const sports = {
  edition: "e1",
  // The same club ids in two competitions, as the provider has them.
  fields: [
    {
      id: "s/1",
      name: "First Test Division",
      clubs: [1, 2, 3, 4].map((n) => club("c" + n, "A" + n)),
    },
    {
      id: "s/2",
      name: "Second Test Division",
      clubs: [1, 2, 3, 4].map((n) => club("c" + n, "B" + n)),
    },
  ],
  games: {},
  images: {},
};
const real = (l, edition) =>
  Object.assign(l, { realCompetitions: true, unofficialLeagues: true, sportsEdition: edition });

test("a generated career lists its own leagues, and every id is used once", () => {
  const list = w.catalogue(career());
  assert.equal(new Set(list.map((e) => e.id)).size, list.length);
  for (const id of ["main", "affiliate", "njl", "uca", "cup"])
    assert.ok(w.findLeague(list, id), id);
  assert.ok(list.every((e) => w.groups.includes(e.group)));
});
test("the optional directory is added once, and only for the edition the career began with", () => {
  const base = unofficialIndex(tables).leagues.length;
  const count = (edition, data) =>
    w.catalogue(real(career(), edition), data).filter((e) => e.kind === "local").length;
  assert.equal(count("e1", { tables, sports }), base + 2);
  assert.equal(count("e1", { tables, sports }), base + 2);
  assert.equal(count("e2", { tables, sports }), base);
  assert.equal(count(undefined, { tables, sports }), base);
  assert.equal(count("e1", { tables }), base, "a missing pack leaves the base leagues");
});
test("a club id that recurs opens the club of the league that is open", () => {
  const list = w.catalogue(real(career(), "e1"), { tables, sports });
  assert.equal(w.findTeam(list, "c1", "s/1").team.name, "A1");
  assert.equal(w.findTeam(list, "c1", "s/2").team.name, "B1");
  assert.equal(w.findTeam(list, "nobody", "s/1"), undefined);
});
test("games behind a table add up to it, for odd, even and shortened schedules", () => {
  const l = { season: 2026, date: "2027-01-15", config: { seed: 42 } };
  const odd = { id: "odd", name: "Odd", clubs: [1, 2, 3, 4, 5].map((n) => club("o" + n, "O" + n)) };
  const fields = [odd, sports.fields[0]];
  for (const name of ["NCAA", "USHL", "Mestis"])
    fields.push(unofficialIndex(tables).leagues.find((x) => x.name === name));
  for (const date of ["2026-09-30", "2026-10-07", "2027-01-15", "2027-06-30"])
    for (const field of fields) {
      const now = { ...l, date };
      const list = w.backgroundFixtures(now, field);
      const { table, games } = backgroundSeason(now, field);
      assert.ok(list, field.name);
      assert.equal(list.length, (games * field.clubs.length) / 2, field.name);
      const sum = new Map(table.map((r) => [r.team, { gp: 0, w: 0, l: 0, otl: 0, gf: 0, ga: 0 }]));
      for (const g of list) {
        assert.equal(!!g.score, g.date <= date);
        if (!g.score) continue;
        for (const [id, f, a] of [
          [g.home, ...g.score],
          [g.away, g.score[1], g.score[0]],
        ]) {
          const r = sum.get(id);
          r.gp++;
          r.gf += f;
          r.ga += a;
          r[f > a ? "w" : g.finish === "OT" ? "otl" : "l"]++;
        }
      }
      for (const { team, pts, ...r } of table)
        assert.deepEqual(sum.get(team), r, field.name + " " + date);
    }
});
test("an earlier season has its table and no players, because its rosters are unknown", () => {
  const l = real(career(), undefined);
  l.season++;
  l.date = l.season + "-11-20";
  const e = w.catalogue(l, { tables }).find((x) => x.name === "International");
  assert.deepEqual(w.seasonsOf(l, e), [l.season, l.season - 1]);
  const now = w.seasonView(l, e),
    before = w.seasonView(l, e, l.season - 1);
  assert.equal(now.people.length, 2);
  assert.equal(before.people, null);
  assert.equal(before.played, before.total);
  assert.equal(e.teams.find((t) => t.name === "Northern Lights").city, "Kiruna");
  assert.ok(e.teams.every((t) => !t.city?.startsWith("TXT_")));
});
test("looking at the world changes nothing in the career", () => {
  const l = real(career(), "e1"),
    was = JSON.stringify(l);
  for (const e of w.catalogue(l, { tables, sports })) {
    w.leaderOf(l, e);
    assert.ok(Array.isArray(w.seasonView(l, e).fixtures));
  }
  assert.equal(JSON.stringify(l), was);
});
test("drafted players keep their rights apart from their team, and real careers claim no team", () => {
  const l = career();
  const p = Object.values(l.players).find((x) => x.status === "pool");
  Object.assign(p, { status: "rights", clubId: l.user });
  const team = w.currentTeam(l, p);
  assert.ok(team.league.clubs.includes(team.team));
  l.realCompetitions = true;
  assert.equal(w.currentTeam(l, p), null);
});
test("the openers, Back and Forward move through league, team and player", async () => {
  global.window = { scrollY: 0, scrollTo() {} };
  global.requestAnimationFrame = (f) => f();
  const saved = {};
  global.localStorage = { getItem: (k) => saved[k] ?? null, setItem: (k, v) => (saved[k] = v) };
  const server = await require("vite").createServer({
    root: path.join(__dirname, "../.."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const s = await server.ssrLoadModule("/src/renderer/sim/ui/store.ts");
    const here = () => {
      const { tab } = s.useFranchise.getState();
      return [tab[s.worldKey], tab[s.teamKey], tab[s.personKey]].map((x) => x || "");
    };
    s.openDirectory();
    s.openWorld("SHL");
    s.openTeam("t1", "SHL");
    s.openListing("SHL", "t1", "p1");
    assert.deepEqual(here(), ["SHL", "t1", "p1"]);
    s.back();
    assert.deepEqual(here(), ["SHL", "t1", ""]);
    s.back();
    assert.deepEqual(here(), ["SHL", "", ""]);
    s.forward();
    s.forward();
    assert.deepEqual(here(), ["SHL", "t1", "p1"]);
    s.back();
    s.openWorld("DEL");
    assert.equal(s.useFranchise.getState().ahead.length, 0, "a new step ends the way forward");
    for (const id of ["a", "b", "a"]) s.rememberLeague(id);
    assert.deepEqual(s.useFranchise.getState().recentLeagues.slice(0, 2), ["a", "b"]);
  } finally {
    await server.close();
  }
});
