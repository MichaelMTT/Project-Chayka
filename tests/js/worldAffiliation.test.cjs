const test = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/franchise/";
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "backgroundIndex", "world", "storage", "market", "growth", "worldProgress"].map(
        (n) => import(root + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 161,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
  });
  const pool = Object.values(l.players).filter((p) => p.status === "pool");
  const a = pool.find((p) => p.position === "LD"),
    b = pool.find((p) => p.position === "G");
  a.name = "Fictional Skater";
  b.name = "Example Keeper";
  const row = (p, id, w, t) =>
    [id, ...p.name.split(" "), p.birth, p.position, w, t, l.id, p.id, l.season].join(",");
  const source = {
    teams: "team_id,name,league\n1,A,OHL\n2,B,OHL\n3,C,SHL\n4,D,SHL",
    players:
      "game_id,first_name,last_name,birth_date,position,league,team,career_id,career_player_id,career_season\n" +
      row(a, 1, "OHL", "A") +
      "\n" +
      row(b, 2, "SHL", "C") +
      "\n3,Third,Example,2008-06-04,LW,OHL,B,,,\n4,Fourth,Example,2007-02-02,C,SHL,D,,,",
  };
  return { x, l, a, b, source };
}
test("local links require an unambiguous confirmed player, matching career, role and season", async () => {
  const { x, l, a, source } = await setup();
  const see = () => x.affiliation(l, a, source);
  assert.deepEqual(see(), { club: "A", league: "OHL" });
  assert.equal(x.affiliation(l, a), undefined);
  for (const change of [
    { status: "free" },
    { estimatedBirth: true },
    { position: "G" },
    { birth: "2003-03-03" },
    { name: "Someone Else" },
  ]) {
    const copy = { ...a };
    Object.assign(a, change);
    assert.equal(see(), undefined);
    Object.assign(a, copy);
    delete a.estimatedBirth;
  }
  l.players.other = { ...a, id: "other" };
  assert.equal(see(), undefined);
  delete l.players.other;
  l.season++;
  assert.equal(see(), undefined);
  l.season--;
  l.id += "other";
  assert.equal(see(), undefined);
});
test("unsigned skater and goalie retain career production after signing, assignment and reload", async () => {
  const { x, l, a, b, source } = await setup();
  for (const p of [a, b])
    Object.assign(p, {
      status: "rights",
      clubId: l.user,
      drafted: { year: l.season, clubId: l.user, round: 1, overall: p === a ? 1 : 2 },
    });
  for (const w of x.registry(source).leagues) assert.equal(x.eligibleBackground(l, w).excluded, 1);
  l.date = l.season + "-10-01";
  x.playWorld(l);
  for (const p of [a, b]) assert.ok(x.worldProgress(l, p).reason);
  l.date = l.season + 1 + "-01-15";
  x.playWorld(l);
  assert.ok(l.world.stats[a.id].gp > 0);
  assert.ok(l.world.stats[b.id].sa > 0);
  const line = structuredClone(x.worldLines(l, a));
  const saved = JSON.stringify(l);
  assert.equal(x.affiliation(l, a, source).league, "OHL");
  assert.equal(x.affiliation(l, b, source).league, "SHL");
  assert.equal(JSON.stringify(l), saved);
  x.sign(l, a, l.user, { salary: l.config.minimum, years: 3 });
  assert.equal(a.status, "minors");
  const n = x.checkLeague(JSON.parse(JSON.stringify(l)));
  n.date = l.season + 1 + "-03-28";
  x.playWorld(n);
  assert.equal(x.affiliation(n, n.players[a.id], source), undefined);
  assert.equal(x.affiliation(n, n.players[b.id], source).league, "SHL");
  assert.deepEqual(x.worldLines(n, n.players[a.id]), line);
  assert.ok(n.world.stats[b.id].gp > l.world.stats[b.id].gp);
  n.season++;
  n.date = n.season + "-11-15";
  x.playWorld(n);
  assert.deepEqual(x.worldLines(n, n.players[a.id]), line);
  assert.equal(n.world.stats[a.id], undefined);
  assert.equal(x.affiliation(n, n.players[b.id], source), undefined);
});
test("world exposure alone cannot grant growth or change the career random stream", async () => {
  const { x, l } = await setup();
  l.date = l.season + 1 + "-02-01";
  x.playWorld(l);
  const n = structuredClone(l);
  delete n.world;
  x.develop(l);
  x.develop(n);
  assert.equal(l.rng, n.rng);
  assert.deepEqual(l.players, n.players);
});
test("spotlight credits the current rights owner only, with the playing club separate", async () => {
  const { l, a: p } = await setup();
  const { createServer } = await import("vite");
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const server = await createServer({
    root: require("node:path").join(__dirname, "../.."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const { Spotlight } = await server.ssrLoadModule("/src/renderer/sim/ui/PlayerCard.tsx");
    const { clubName } = await server.ssrLoadModule("/src/renderer/sim/franchise/core.mts");
    const draw = () => renderToStaticMarkup(createElement(Spotlight, { l, p }));
    assert.doesNotMatch(draw(), /Rights belong to/);
    const owner = l.clubs.find((c) => c.id !== l.user);
    Object.assign(p, {
      clubId: owner.id,
      status: "rights",
      drafted: { year: l.season, round: 1, overall: 4, clubId: l.user },
    });
    const card = draw();
    assert.match(card, /Plays for/);
    assert.ok(card.split("Rights belong to")[1]?.includes(clubName(owner)));
    p.status = "free";
    p.clubId = null;
    assert.doesNotMatch(draw(), /Rights belong to/);
  } finally {
    await server.close();
  }
});
