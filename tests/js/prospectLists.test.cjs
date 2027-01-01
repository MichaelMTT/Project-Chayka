const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "scouting", "storage"].map((n) => import(f + n + ".mts")),
    )),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });
const withList = (x, l, n) =>
  x
    .prospects(l)
    .slice(0, n)
    .reduce((a, p) => x.shortlist(a, p.id), l);

test("legacy ranges still hold the true rating and never give it away", async () => {
  const x = await load(),
    l = small(x);
  const pool = x.prospects(l);
  for (const known of [0, 35, 70, 100])
    for (let v = 40; v <= 99; v++)
      for (const p of pool.slice(0, 40)) {
        l.scouting.knowledge[p.id] = known;
        const { ceiling: c } = x.report(l, { ...p, potential: v });
        assert.ok(c[0] <= v && v <= c[1], `${v} is outside ${c}`);
        assert.ok(c[1] > c[0], `${c} shows the potential itself`);
      }
});

test("the shortlist keeps the user's own order", async () => {
  const x = await load(),
    l = withList(x, small(x), 4);
  const [a, b, c, d] = x.listed(l);
  assert.deepEqual(x.listed(x.rankListed(l, c, 0)), [c, a, b, d]);
  assert.deepEqual(x.listed(x.rankListed(l, a, 1)), [b, a, c, d]);
  assert.deepEqual(x.listed(x.rankListed(l, a, 99)), [b, c, d, a]);
  assert.deepEqual(x.listed(x.rankListed(l, a, -5)), [a, b, c, d]);
  assert.deepEqual(x.listed(l), [a, b, c, d], "changes return a copy");
  assert.throws(() => x.rankListed(l, x.prospects(l)[10].id, 0), /not on your prospect watchlist/);
  const kept = x.checkLeague(JSON.parse(JSON.stringify(x.rankListed(l, c, 0))));
  assert.deepEqual(x.listed(kept), [c, a, b, d], "the order is saved");
});

test("a drafted prospect leaves the ranking and the others move up", async () => {
  const x = await load(),
    l = withList(x, small(x), 3);
  const [a, b, c] = x.listed(l);
  l.players[a].status = "rights";
  assert.deepEqual(x.listed(l), [b, c]);
  assert.deepEqual(x.listed(x.rankListed(l, c, 0)), [c, b]);
});

test("the scouts' order uses reports only", async () => {
  const x = await load(),
    l = withList(x, small(x), 12);
  const order = x.listed(x.sortListed(l));
  const ranks = order.map((id) => x.report(l, l.players[id]).rank);
  assert.deepEqual(
    ranks,
    [...ranks].sort((p, q) => q - p),
  );
  assert.deepEqual([...order].sort(), [...x.listed(l)].sort());
});

test("a prospect is clearly best only when no range overlaps", async () => {
  const x = await load();
  assert.equal(
    x.clearlyBest([
      [80, 85],
      [70, 79],
    ]),
    0,
  );
  assert.equal(
    x.clearlyBest([
      [70, 79],
      [80, 85],
      [60, 75],
    ]),
    1,
  );
  assert.equal(
    x.clearlyBest([
      [79, 85],
      [70, 79],
    ]),
    -1,
  );
  assert.equal(
    x.clearlyBest([
      [70, 90],
      [75, 80],
    ]),
    -1,
  );
});
