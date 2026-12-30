const test = require("node:test");
const assert = require("node:assert/strict");
const { backgroundSeason } = require("../../src/renderer/sim/franchise/backgroundRounds.mts");
const career = { config: { seed: 77 }, season: 2026, date: "2027-03-28", rng: 42 };
function field(n, depth = 18) {
  return {
    id: "test",
    clubs: Array.from({ length: n }, (_, i) => ({
      id: "club" + i,
      name: "Club " + i,
      players: Array.from({ length: depth + 2 }, (_, j) => ({
        id: i + "-" + j,
        position: j >= depth ? "G" : "C",
      })),
    })),
  };
}
const sum = (list, key) => list.reduce((s, r) => s + (r[key] ?? 0), 0);

test("double round robin balances odd and even fields and conserves goals and decisions", () => {
  for (const n of [0, 1, 2, 8, 17, 23]) {
    const league = field(n, 24);
    const { games, table, stats } = backgroundSeason(career, league);
    assert.equal(games, Math.max(0, 2 * (n - 1)));
    assert.equal(table.length, n);
    assert.equal(sum(table, "gf"), sum(table, "ga"));
    assert.equal(sum(table, "w"), (games * n) / 2);
    for (const r of table) {
      assert.equal(r.gp, games);
      assert.equal(r.w + r.l + r.otl, r.gp);
      assert.equal(r.pts, r.w * 2 + r.otl);
      const players = league.clubs.find((c) => c.id === r.team).players;
      const lines = players.map((p) => stats.get(p.id));
      assert.ok(
        lines.every(
          (s) =>
            s.team === r.team && s.season === career.season && s.gp <= games && s.g + s.a <= r.gf,
        ),
      );
      const skaters = lines.slice(0, -2),
        goalies = lines.slice(-2);
      assert.equal(sum(skaters, "gp"), 18 * games);
      assert.equal(sum(skaters, "g"), r.gf);
      assert.ok(sum(skaters, "a") <= 2 * r.gf);
      assert.equal(sum(goalies, "gp"), games);
      assert.equal(sum(goalies, "ga"), r.ga);
      assert.equal(sum(goalies, "w"), r.w);
      assert.ok(goalies.every((s) => (s.sa ?? 0) >= (s.ga ?? 0) && !s.g && !s.a));
    }
  }
});

test("repeatable by fixture without mutation or dependence on input order", () => {
  const league = field(17);
  const before = structuredClone([career, league]);
  const full = backgroundSeason(career, league);
  assert.deepEqual([career, league], before);
  league.clubs.reverse().forEach((c) => c.players.reverse());
  assert.deepEqual(backgroundSeason(career, league), full);
  assert.notDeepEqual(backgroundSeason(career, { ...league, id: "other" }).table, full.table);
  const at = (date) => backgroundSeason({ ...career, date }, league);
  assert.equal(sum(at("2026-10-06").table, "gp"), 0);
  assert.equal(sum(at("2026-10-07").table, "gp"), 16);
  const half = at("2026-12-31");
  assert.ok(half.table.every((r) => r.gp === 16));
  for (const [id, s] of half.stats) {
    for (const k of ["gp", "g", "a", "w", "sa", "ga"])
      assert.ok((s[k] ?? 0) <= (full.stats.get(id)[k] ?? 0));
  }
  assert.deepEqual(at("2027-06-30"), full);
});

test("shallow and duplicate listings never create fake or double credits", () => {
  const league = field(6, 1);
  const one = league.clubs[0].players[0];
  league.clubs[0].players = [one, one];
  league.clubs[1].players = [one];
  const { table, stats, games } = backgroundSeason(career, league);
  assert.equal(stats.size, 13);
  assert.equal(stats.get(one.id).gp, games);
  assert.equal(stats.get(one.id).team, "club0");
  assert.ok(sum([...stats.values()], "g") < sum(table, "gf"));
});
