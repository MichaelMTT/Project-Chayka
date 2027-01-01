const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const load = async () => ({
  ...(await import(sim + "engine/preview.mts")),
  ...(await import(sim + "engine/registry.mts")),
  ...(await import(sim + "engine/contract.mts")),
  ...(await import(sim + "franchise/create.mts")),
  ...(await import(sim + "franchise/core.mts")),
  ...(await import(sim + "franchise/season.mts")),
  ...(await import(sim + "franchise/storage.mts")),
  ...(await import(sim + "franchise/replay.mts")),
  ...(await import(sim + "franchise/world.mts")),
  ...(await import(sim + "franchise/cup.mts")),
});
const career = (x, seed, clubs = 8) =>
  x.createLeague({ ...x.defaultConfig(), clubs, playoffClubs: 4, games: 28, seed });
/** Only the tournament and the prospect leagues */
async function tournament(x, l, engine, seen = () => {}) {
  const days = x.cupDays(l.season);
  l.date = days.group[0];
  x.openCup(l);
  for (; l.date <= days.finals; l.date = x.addDays(l.date, 1)) {
    x.playWorld(l);
    for (const g of x.cupGames(l)) {
      const setup = x.cupSetup(l, g),
        r = await engine.result(setup);
      seen(g, setup, r);
      x.fileCup(l, g, r);
    }
  }
  return l;
}

test("a tournament is played to the end, with legal teams and medals", async () => {
  const x = await load();
  for (const clubs of [8, 32]) {
    const days = [];
    const l = await tournament(x, career(x, 5, clubs), x.previewEngine, (g, setup) => {
      days.push(g.date + g.home, g.date + g.away);
      for (const t of setup.teams) {
        assert.deepEqual(x.checkLines(t.lines, new Map(t.players.map((p) => [p.id, p]))), []);
        assert.equal(t.players.length, 20);
      }
    });
    const { games, teams, stats } = l.cup;
    assert.equal(games.length, 19);
    assert.ok(games.every((g) => g.score && g.score[0] !== g.score[1]));
    assert.equal(new Set(days).size, days.length, "nobody plays twice in a day");
    assert.ok(x.cupTable(l).every((r) => r.gp === 5));
    const [c] = l.cups;
    assert.equal(new Set([c.gold, c.silver, c.bronze]).size, 3);
    for (const [nation, ids] of Object.entries(teams))
      for (const id of ids) {
        const p = l.players[id];
        assert.equal(p.nation, nation);
        assert.ok(x.ageOn(p.birth, l.season + "-12-31") < 20 && !p.contract);
      }
    for (const [id, s] of Object.entries(stats)) {
      assert.ok(l.players[id], "camp players leave nothing behind");
      assert.ok(s.gp <= 7);
      assert.deepEqual(l.players[id].world.at(-1), s);
    }
    x.checkLeague(JSON.parse(JSON.stringify(l)));
  }
});

test("players at the tournament miss their club's games", async () => {
  const x = await load(),
    l = career(x, 6, 32);
  const days = x.cupDays(l.season);
  l.date = x.addDays(days.group[0], -1);
  x.playWorld(l);
  x.openCup(l);
  const ids = Object.values(l.cup.teams).flat();
  const before = ids.map((id) => l.world.stats[id]?.gp ?? 0);
  l.date = days.finals;
  x.playWorld(l);
  assert.ok(ids.length > 60);
  assert.deepEqual(
    ids.map((id) => l.world.stats[id]?.gp ?? 0),
    before,
  );
  l.date = x.addDays(days.finals, 20);
  x.playWorld(l);
  assert.ok(ids.filter((id, i) => (l.world.stats[id]?.gp ?? 0) > before[i]).length > 50);
});

test("the calendar plays it, and its games can be watched again", async () => {
  const x = await load();
  let l = career(x, 7);
  const kept = [];
  for (let i = 0; i < 6 && !l.cups; i++)
    ({ league: l } = await x.advance(
      l,
      x.previewEngine,
      "month",
      undefined,
      undefined,
      (a, g, setup, r) => g.id.startsWith("cup-") && kept.push(x.archive(a, g, setup, [], r)),
    ));
  assert.equal(kept.length, 19);
  assert.equal(l.cups[0].season, l.season);
  assert.ok(l.news.some((n) => /win the world juniors/.test(n.title)));
  for (const a of kept.slice(-2)) await x.verify(a, x.engineFor);
  // The same on the match engine players get
  const live = career(x, 8);
  live.date = x.cupDays(live.season).group[0];
  x.openCup(live);
  const [g] = x.cupGames(live),
    setup = x.cupSetup(live, g),
    r = await x.engine().result(setup);
  await x.verify(x.archive(live, g, setup, [], r), x.engineFor);
});
test("A four-point World Juniors game makes one public story and leaves scouting and rights intact", async () => {
  const x = await load(),
    { openCohorts } = await import("../../src/renderer/sim/franchise/cohorts.mts");
  const l = openCohorts(career(x, 17));
  l.date = x.cupDays(l.season).group[0];
  x.openCup(l);
  const nation = Object.keys(l.cup.teams).find((n) =>
    l.cup.teams[n].some((id) => l.players[id].position !== "G" && l.players[id].status === "pool"),
  );
  const id = l.cup.teams[nation].find(
    (i) => l.players[i].position !== "G" && l.players[i].status === "pool",
  );
  const stable = (L) =>
    JSON.stringify([
      L.players[id].potential,
      L.players[id].clubId,
      L.players[id].drafted,
      L.players[id].status,
      L.rng,
      L.serial,
      L.scouting,
    ]);
  const before = stable(l),
    n = l.news.length;
  const games = l.cup.games.filter((g) => [g.home, g.away].includes(nation)).slice(0, 3);
  for (const [i, g] of games.entries()) {
    l.date = g.date;
    const r = {
      matchId: g.id,
      score: nation === g.home ? [4, 0] : [0, 4],
      finish: "REG",
      final: { players: { [id]: { toi: 979.25, g: [1, 0, 2][i], a: [0, 0, 2][i] } } },
    };
    x.fileCup(l, g, r);
    assert.equal(l.news.length, n + Number(i === 2));
    assert.throws(() => x.fileCup(l, g, r), /already/);
  }
  const restored = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.equal(stable(restored), before);
  const story = restored.news[0];
  assert.equal(story.playerId, id);
  assert.equal(story.date, games[2].date);
  assert.match(story.title, /World Juniors: .* puts up 4 points/);
  assert.match(story.body, /2 G, 2 A in 16:20.*5 points in 3 games/);
  assert.ok(
    story.body.includes(
      x.cupNations[games[2].home === nation ? games[2].away : games[2].home].name,
    ),
  );
  assert.throws(
    () =>
      x.fileCup(
        restored,
        restored.cup.games.find((g) => g.id === games[2].id),
        {},
      ),
    /already/,
  );
  assert.equal(restored.news.length, n + 1);
  const { feed } = await import(sim + "franchise/social.mts");
  const publicGame = (L) => feed(L).filter((post) => post.id === "wjc-" + games[2].id + "-" + id);
  const saved = publicGame(restored);
  assert.equal(saved.length, 1);
  restored.news[0].body = "Private evaluation";
  assert.deepEqual(publicGame(restored), saved);
  assert.match(saved[0].text, /2 G and 2 A/);
  assert.equal(saved[0].playerId, id);
  assert.deepEqual(saved[0].about, { kind: "player", id, label: l.players[id].name });
});
