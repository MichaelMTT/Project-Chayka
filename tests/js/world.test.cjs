const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const load = async () => ({
  ...(await import(sim + "engine/preview.mts")),
  ...(await import(sim + "franchise/create.mts")),
  ...(await import(sim + "franchise/core.mts")),
  ...(await import(sim + "franchise/season.mts")),
  ...(await import(sim + "franchise/scouting.mts")),
  ...(await import(sim + "franchise/storage.mts")),
  ...(await import(sim + "franchise/world.mts")),
  ...(await import(sim + "franchise/worldClubs.mts")),
});
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 21 });
/** Only the prospect leagues, day by day or at once */
function until(x, l, date, step) {
  while (l.date < date) {
    l.date = x.addDays(l.date, step);
    if (l.date > date) l.date = date;
    x.playWorld(l);
  }
  return l;
}

test("the names are complete and nobody plays twice in a day", async () => {
  const x = await load(),
    l = small(x);
  const all = x.worldLeagues.flatMap((w) => w.clubs);
  assert.equal(new Set(all).size, all.length);
  for (const w of x.worldLeagues) {
    assert.equal(w.clubs.length % 2, 0);
    const games = x.worldGames(l, w);
    assert.equal(games.length, (w.clubs.length * w.games) / 2);
    const seen = games.flatMap((g) => [g.date + g.home, g.date + g.away]);
    assert.equal(new Set(seen).size, seen.length);
  }
});

test("a season adds up, and catching up gives the same as playing day by day", async () => {
  const x = await load(),
    l = small(x),
    end = `${l.season + 1}-05-01`;
  const daily = until(x, structuredClone(l), end, 1),
    late = until(x, structuredClone(l), end, 400);
  assert.deepEqual(late.world, daily.world);
  assert.equal(daily.rng, l.rng, "it draws nothing from the career");
  assert.equal(daily.serial, l.serial);
  for (const w of x.worldLeagues) {
    const t = x.worldTable(daily, w);
    const sum = (k) => t.reduce((n, r) => n + r[k], 0);
    assert.ok(t.every((r) => r.gp === w.games));
    assert.equal(sum("gf"), sum("ga"));
    assert.equal(sum("w"), sum("l") + sum("otl"));
    for (const r of t) {
      const own = Object.values(daily.world.stats).filter((s) => s.team === r.team);
      assert.ok(own.reduce((n, s) => n + s.g, 0) <= r.gf, "players score no more than their club");
      assert.ok(own.reduce((n, s) => n + s.a, 0) <= r.gf * 2);
      assert.ok(own.every((s) => s.gp <= w.games));
    }
  }
});

test("only unsigned young players are in it, and points follow quality loosely", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), seed: 4 });
  until(x, l, `${l.season + 1}-05-01`, 400);
  const rows = Object.entries(l.world.stats).map(([id, s]) => ({ p: l.players[id], s }));
  assert.ok(rows.length > 200);
  assert.ok(rows.every(({ p, s }) => !p.contract && x.leagueOf(p).clubs.includes(s.team)));
  const f = rows.filter(({ p }) => ["C", "LW", "RW"].includes(p.position));
  const a = f.map((r) => x.quality(r.p)),
    b = f.map((r) => (r.s.g + r.s.a) / r.s.gp);
  const mean = (v) => v.reduce((n, y) => n + y, 0) / v.length;
  const dev = (v) => Math.sqrt(mean(v.map((y) => (y - mean(v)) ** 2)));
  const r = mean(a.map((y, i) => (y - mean(a)) * (b[i] - mean(b)))) / dev(a) / dev(b);
  assert.ok(r > 0.45 && r < 0.88, "r " + r);
});

test("seasons stay with the player, a signed one stops, and a career without them catches up", async () => {
  const x = await load();
  let l = small(x);
  for (let i = 0; i < 12 && l.season === 2026; i++) {
    if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
    ({ league: l } = await x.advance(l, x.previewEngine, "phase"));
  }
  assert.equal(l.season, 2027);
  ({ league: l } = await x.advance(l, x.previewEngine, "phase"));
  ({ league: l } = await x.advance(l, x.previewEngine, "month"));
  assert.equal(l.world.season, 2027);
  const drafted = Object.values(l.players).filter((p) => p.drafted?.year === 2027 && p.world);
  assert.ok(drafted.length > 5);
  for (const p of drafted) assert.equal(p.world[0].season, 2026);
  assert.ok(
    Object.values(l.players)
      .filter((p) => p.contract)
      .every((p) => !l.world.stats[p.id] || !x.inWorld(l, p)),
  );
  const saved = JSON.parse(JSON.stringify(l));
  assert.deepEqual(x.checkLeague(saved).world, l.world);
  assert.throws(() => x.checkLeague({ ...saved, world: {} }), /prospect leagues/);
  const old = structuredClone(l);
  delete old.world;
  // Nobody has looked after the roster, and a club that is short cannot play on.
  const { league: now } = await x.advance(x.assistantRoster(old), x.previewEngine, "day");
  assert.equal(now.world.season, 2027);
  assert.ok(Object.keys(now.world.stats).length > 20);
});
