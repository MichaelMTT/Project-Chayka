// M21: two careers with the same real players are not the same.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["art", "core", "create", "growth", "storage", "variation"].map(
        (n) => import(`../../src/renderer/sim/franchise/${n}.mts`),
      ),
    )),
  );
/** Clubs with made-up players that stand for real ones */
function known(x) {
  const config = { ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 9 };
  const from = x.createLeague(config);
  return from.clubs.map((c, i) => ({
    look: x.originalLooks(8)[i],
    players: Object.values(from.players)
      .filter((p) => p.clubId === c.id && p.status === "club")
      .map(({ name, birth, number, position, nation, shoots, ratings }) => ({
        ...{ name, birth, number, position, nation, shoots, ratings },
      })),
  }));
}
const key = (p) => p.name + p.birth;
test("real players differ a little or a lot by career, and Real changes nothing", async () => {
  const x = await load();
  const teams = known(x),
    names = new Set(teams.flatMap((t) => t.players.map(key)));
  const go = (seed, variation) =>
    x.createLeague(
      {
        ...{ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed },
        ...(variation && { variation }),
      },
      undefined,
      teams,
    );
  const list = (l) =>
    new Map(
      Object.values(l.players)
        .filter((p) => names.has(key(p)))
        .map((p) => [key(p), p]),
    );
  const plain = go(4);
  assert.deepEqual(go(4, "Real").players, plain.players);
  for (const [variation, skill, ceiling] of [
    ["Slight", 1, 4],
    ["Large", 3, 8],
  ]) {
    const one = list(go(4, variation)),
      two = list(go(5, variation));
    const raised = [];
    let moved = 0;
    for (const [k, p] of list(plain)) {
      const q = one.get(k);
      for (const r of Object.keys(p.ratings))
        assert.ok(Math.abs(q.ratings[r] - p.ratings[r]) <= skill, `${variation} ${r}`);
      // Compared directly, because the random part of a ceiling is drawn in another order here.
      const c = { ...plain.config, variation };
      const gap = x.variedCeiling(c, p, plain.date);
      assert.ok(Math.abs(gap) <= ceiling && (!gap || x.ageOf(plain, p) < 27), String(gap));
      raised.push(gap);
      assert.ok(q.potential >= x.overall(q));
      moved += Number(JSON.stringify(q.ratings) !== JSON.stringify(two.get(k).ratings));
    }
    assert.ok(Math.max(...raised) > 1 && Math.min(...raised) < -1, raised.join(" "));
    assert.ok(moved > names.size * 0.9, `${variation}: ${moved} of ${names.size}`);
    assert.deepEqual(go(4, variation).players, go(4, variation).players);
  }
  assert.ok(x.checkConfig({ ...x.defaultConfig(), variation: "Wild" }).length);
});
