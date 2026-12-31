const test = require("node:test"),
  assert = require("node:assert/strict");
async function setup(seed = 42) {
  const f = "../../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "scouting", "prospectDevelopment", "peaks", "market"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({ ...x.defaultConfig(), seed, clubs: 8, playoffClubs: 4, games: 28 });
  l.realCompetitions = true;
  delete l.world;
  const p = x.prospects(l)[0];
  return { x, l, p };
}
test("Reports preserve unsigned rights and draft uncertainty across three seeds", async () => {
  for (const seed of [3, 17, 131]) {
    const { x, l, p } = await setup(seed);
    const before = JSON.stringify(l);
    const first = x.prospectDevelopment(l, p);
    assert.equal(first.assignment, null);
    assert.equal(first.sinceCamp, null);
    assert.deepEqual(first.range, x.report(l, p).ceiling);
    assert.equal(JSON.stringify(l), before);
    Object.assign(p, {
      status: "rights",
      drafted: { year: l.season, clubId: l.user },
      clubId: l.user,
    });
    delete l.scouting.peaks;
    const legacy = x.prospectDevelopment(l, p);
    assert.equal(legacy.movement, null);
    assert.equal(legacy.holder, x.clubName(x.clubOf(l, l.user)));
    assert.equal(legacy.deadline, x.addDays(x.rightsUntil(l, p), -1));
    const snapshot = JSON.stringify(l);
    const start = performance.now();
    for (let i = 0; i < 100; i++) x.prospectDevelopment(l, p);
    console.log(seed, "ms per profile", (performance.now() - start) / 100);
    assert.equal(JSON.stringify(l), snapshot);
    p.clubId = l.clubs.find((c) => c.id !== l.user).id;
    const moved = x.prospectDevelopment(l, p);
    assert.equal(moved.deadline, null);
    assert.equal(moved.draft, undefined);
    assert.notEqual(moved.holder, legacy.holder);
    delete l.realCompetitions;
    assert.equal(x.prospectDevelopment(l, p), null);
  }
});
test("Separate leagues, usage, consecutive camp estimates and incomplete goalie evidence", async () => {
  const { x, l, p } = await setup();
  Object.assign(p, { status: "minors", clubId: l.user, contract: { years: 2 }, position: "C" });
  const y = l.season;
  const game = { season: y, gp: 20, g: 3, a: 7, toi: 12000, playoffs: false, clubId: l.user };
  l.affiliate.stats[p.id] = game;
  p.career = [{ ...game, season: y - 1, g: 20 }];
  p.minors = [{ ...game, season: y - 1, playoffs: true }];
  l.scouting.peaks = {
    [p.id]: [
      [y - 1, 70, 80, "Low", []],
      [y, 73, 83, "High", []],
    ],
  };
  const get = () => x.prospectDevelopment(l, p);
  assert.equal(get().movement, 3);
  assert.equal(get().change, null);
  assert.equal(get().rows[0].minutes, 10);
  assert.equal(get().rows.length, 2);
  p.minors.push({ ...game, season: y - 1, g: 1, a: 4, sa: 200, ga: 20 });
  assert.equal(get().change, 0.25);
  p.position = "G";
  game.sa = 200;
  assert.equal(get().rows[0].rate, null);
  assert.equal(get().rows[0].points, null);
  game.ga = 10;
  assert(Math.abs(get().change - 0.05) < 1e-6);
  game.sa = 120;
  assert.equal(get().change, null);
  l.scouting.peaks[p.id][0][0] = y - 2;
  assert.equal(get().movement, null);
});
test("A confirmed season link uses exactly the same simulated line as the local league", async () => {
  const { x, l, p } = await setup();
  Object.assign(p, {
    name: "Example Player",
    position: "C",
    clubId: l.user,
    status: "rights",
    drafted: { year: l.season, clubId: l.user },
  });
  l.unofficialLeagues = true;
  l.date = l.season + 1 + "-03-27";
  const source = {
    teams: "team_id,name,league\n1,Chicago Steel,USHL\n2,Fargo Force,USHL",
    players:
      "game_id,first_name,last_name,birth_date,position,league,team,career_id,career_player_id,career_season\n" +
      [1, "Example", "Player", p.birth, "C", "USHL", "Chicago Steel", l.id, p.id, l.season].join(
        ",",
      ) +
      "\n2,Other,Skater,2008-06-04,LW,USHL,Fargo Force,,,",
  };
  const data = JSON.stringify(l);
  const report = x.prospectDevelopment(l, p, source);
  assert.equal(report.assignment.club, "Chicago Steel");
  assert.equal(report.listing.league, "USHL");
  assert(report.listing.line.gp > 0);
  assert.equal(report.listing.line.gp, report.rows[0].gp);
  assert.equal(JSON.stringify(l), data);
  const f = "../../src/renderer/sim/franchise/";
  const { eligibleBackground } = await import(f + "backgroundIndex.mts"),
    { unofficialIndex } = await import(f + "unofficial.mts"),
    { backgroundSeason } = await import(f + "backgroundRounds.mts");
  const field = unofficialIndex(source).leagues.find((w) => w.name === "USHL");
  assert.deepEqual(
    backgroundSeason(l, eligibleBackground(l, field)).stats.get("person/1"),
    report.listing.line,
  );
  const stale = {
    ...source,
    players: source.players.replace("," + l.season + "\n", "," + (l.season - 1) + "\n"),
  };
  assert.equal(x.prospectDevelopment(l, p, stale).assignment, null);
  assert.equal(
    x.prospectDevelopment(l, p, {
      ...source,
      players: source.players.replace(p.birth, "2000-01-01"),
    }).assignment,
    null,
  );
});
