// M18: who starts in goal, and what many starts cost.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "goalies", "lines"].map(
        (f) => import(`../../src/renderer/sim/franchise/${f}.mts`),
      ),
    )),
  );
/** A league where the user's games are filled in by the rule itself */
const start = async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  const club = x.clubOf(l, l.user),
    games = l.schedule.filter((g) => [g.home, g.away].includes(l.user));
  const [first, second] = club.lines.goalies;
  const play = (g, id) => {
    g.result = { score: [2, 1], finish: "REG", goalies: g.home === l.user ? [id, "x"] : ["x", id] };
  };
  const season = () => {
    for (const g of games) delete g.result;
    return games.map((g) => {
      const s = x.startFor(l, club, g, club.lines.goalies);
      play(g, s.id);
      return s.id;
    });
  };
  return { x, l, club, games, first, second, play, season };
};
test("each workload gives about that many starts, and the backup never starts twice in a row", async () => {
  const { club, games, first, second, season, x } = await start();
  for (const load of [45, 55, 62]) {
    club.workload = load;
    const ids = season(),
      n = ids.filter((id) => id === first).length;
    assert.ok(Math.abs(n - load) <= 3, `${load} asked, ${n} started`);
    ids.forEach((id, i) => {
      if (!i) return;
      assert.ok(id !== second || ids[i - 1] !== second);
      if (games[i].date === x.addDays(games[i - 1].date, 1)) assert.notEqual(id, ids[i - 1]);
    });
  }
});
test("own lines, a choice for one game and the playoffs come before the plan", async () => {
  const { x, l, club, games, first, second, season, play } = await start();
  club.workload = "own";
  assert.ok(season().every((id) => id === first));
  delete club.workload;
  for (const g of games) delete g.result;
  play(games[0], first);
  club.start = { game: games[1].id, id: second };
  assert.equal(x.startFor(l, club, games[1], club.lines.goalies).id, second);
  delete club.start;
  play(games[1], second);
  assert.equal(x.startFor(l, club, games[2], club.lines.goalies).id, first);
  const playoff = { ...games[2], series: "a" };
  assert.equal(x.startFor(l, club, playoff, club.lines.goalies).id, first);
});
test("a hurt starter is replaced by the backup, and not by the goalie who is called up", async () => {
  const { x, l, club, first, second } = await start();
  const third = Object.values(l.players).find(
    (p) => p.clubId === l.user && p.position === "G" && p.status === "minors",
  );
  third.status = "club";
  third.ratings.goaltending = 99;
  l.players[first].injury = { description: "Knee", until: x.addDays(l.date, 30) };
  const { lines } = x.repairLines(l, club);
  assert.deepEqual(lines.goalies, [second, third.id]);
  l.players[first].injury = null;
  assert.deepEqual(x.repairLines(l, club).lines.goalies, [first, second]);
});
test("more than five starts in two weeks tire a goalie, and a rest brings it back", async () => {
  const { x, l, club, games, first, second, play } = await start();
  const many = games.findIndex(
    (g, i) =>
      i >= 6 && games.slice(0, i).filter((o) => o.date >= x.addDays(g.date, -14)).length > 5,
  );
  assert.ok(many > 0);
  for (const g of games.slice(0, many)) play(g, first);
  const { date } = games[many];
  assert.ok(x.strain(l, club.id, first, date) > 0);
  assert.equal(x.strain(l, club.id, second, date), 0);
  assert.equal(x.strain(l, club.id, first, x.addDays(date, 20)), 0);
  const sheet = x.sheetFor(l, club, date);
  const fresh = (id) => sheet.players.find((p) => p.id === id).freshness;
  assert.ok(fresh(first) < fresh(second));
});
