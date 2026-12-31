const test = require("node:test");
const assert = require("node:assert/strict");
async function setup() {
  return Object.assign(
    {},
    ...(await Promise.all(
      [
        "create",
        "core",
        "condition",
        "season",
        "preseason",
        "market",
        "storage",
        "records",
        "affiliate",
        "managedAdvance",
        "lines",
        "agenda",
        "careerIdentity",
      ].map((name) => import("../../src/renderer/sim/franchise/" + name + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
}
const league = (x, year = 2026) =>
  x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    startYear: year,
    seed: 47,
  });
const copy = (l) => JSON.parse(JSON.stringify(l));

test("A new career opens before four balanced exhibitions. Legacy seasons never move", async () => {
  const x = await setup();
  for (const year of [2026, 2031, 1974]) {
    const base = league(x, year);
    const saved = copy(base);
    saved.schema = 16;
    const legacy = x.checkLeague(saved);
    assert.equal(legacy.date, year + "-10-07");
    assert.equal(legacy.preseason, undefined);
    assert.deepEqual(legacy.schedule, base.schedule);
    assert.deepEqual(x.checkLeague(copy(legacy)), legacy);
    const n = x.newCareer(x.startPreseason(base));
    assert.equal(n.date, year === 2026 ? "2026-09-16" : year + "-09-20");
    assert.deepEqual(n.preseason, x.startPreseason(league(x, year)).preseason);
    assert.equal(n.phase, "Training camp");
    assert.ok(n.news.every((item) => item.date <= n.date));
    assert.equal(n.schedule[0].date, year === 2026 ? "2026-09-29" : year + "-10-07");
    assert.equal(n.schedule.at(-1).date, base.schedule.at(-1).date);
    assert.equal(n.schedule.length, 112);
    assert.equal(n.rng, base.rng);
    assert.deepEqual(x.payroll(n, n.user), x.payroll(base, base.user));
    assert.deepEqual(n.affiliate, base.affiliate);
    assert.equal(x.gamesOn(x.viewOf(n), n.preseason.games[0].date).length, 0);
    for (const c of n.clubs) {
      const mine = n.preseason.games.filter((g) => [g.home, g.away].includes(c.id));
      assert.equal(new Set(mine.map((g) => g.date)).size, 4);
      assert.equal(new Set(mine.map((g) => (g.home === c.id ? g.away : g.home))).size, 4);
      assert.equal(mine.filter((g) => g.home === c.id).length, 2);
    }
    const bad = copy(n);
    bad.preseason.games[0].date = n.date;
    assert.throws(() => x.checkLeague(bad), /preseason/);
    assert.equal(
      x.seasonEntries(n).find((e) => e.short === "Opening night").date,
      n.schedule[0].date,
    );
  }
});
test("Camp games use edited lines, separate fatigue, injuries and statistics from regular records", async () => {
  const x = await setup();
  let n = x.startPreseason(league(x));
  const advance = async (target) => {
    const { league: l } = await x.managedAdvance(n, x.quickEngine, target);
    n = x.checkLeague(copy(l));
  };
  await advance("game");
  assert.equal(n.date, "2026-09-19");
  const game = x.userGame(n);
  const club = x.clubOf(n, n.user);
  club.lines.forwards.reverse();
  const sheet = x.setupFor(n, game);
  const own = sheet.teams.find((t) => t.clubId === n.user);
  assert.deepEqual(own.lines.forwards, club.lines.forwards);
  const p = own.lines.forwards[0][0];
  const report = await x.quickEngine.result(sheet);
  report.injuries = [{ player: p, description: "Sore wrist", days: 3 }];
  n = x.recordWatched(n, game.id, report, sheet);
  assert.ok(n.players[p].injury);
  assert.throws(() => x.sendDown(n, p), /injured/);
  assert.throws(() => x.recordWatched(n, game.id, report, sheet), /already/);
  assert.equal(x.userGame(n), undefined);
  await advance("day");
  assert.equal(x.freshness(n, n.user, n.date), 94);
  assert.equal(n.preseason.games.filter((g) => g.result).length, 4);
  assert.ok(Object.keys(n.preseason.stats).length);
  await advance("phase");
  assert.equal(n.date, "2026-09-29");
  assert.equal(n.phase, "Regular season");
  assert.ok(n.preseason.games.every((g) => g.result));
  assert.deepEqual(n.stats, {});
  assert.deepEqual(n.playoffStats, {});
  assert.ok(n.schedule.every((g) => !g.result));
  assert.ok(x.standings(n).every((r) => r.gp === 0));
  assert.equal(n.office.home.length, 0);
  assert.equal(x.freshness(n, n.user, n.date), 100);
  const exhibition = copy(n.preseason);
  await advance("week");
  assert.deepEqual(n.preseason, exhibition);
  assert.ok(Object.keys(n.stats).length);
  assert.ok(x.standings(n).some((r) => r.gp > 0));
});
test("Camp assignments use the regular waiver and roster checks", async () => {
  const x = await setup(),
    n = x.startPreseason(league(x));
  const p = x.roster(n, n.user).find((p) => !p.contract.clause);
  const minor = x.roster(n, n.user, "minors")[0];
  assert.throws(() => x.callUp(n, minor.id), /full/);
  p.firstDeal = { age: 21, season: 2019 };
  const w = x.sendDown(n, p.id);
  assert.equal(w.waivers[0].playerId, p.id);
  p.firstDeal = { age: 21, season: 2026 };
  const cut = x.sendDown(n, p.id);
  assert.equal(cut.players[p.id].status, "minors");
  assert.equal(cut.waivers.length, 0);
  assert.equal(x.callUp(cut, p.id).players[p.id].status, "club");
});
