const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "market", "pickProjection", "conditions", "draftInventory", "records"].map(
        (name) => import(f + name + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({ ...x.defaultConfig(), seed: 198 });
  const first = (id, d = 0) =>
    l.picks.find((k) => k.original === id && k.year === l.season + 1 + d && k.round === 1);
  return { l, x, first, ids: l.clubs.map((c) => c.id) };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} vs ${b}`);

test("#198 two draws conserve slot probabilities, cap movement and respect eligibility", async () => {
  const { lotteryOdds } = await import(f + "pickProjection.mts");
  const odds = lotteryOdds(16, true);
  near(odds[0][0], 0.255);
  near(odds[4][0], 0.085);
  near(odds[11][0], 0);
  near(lotteryOdds(16, true, [4])[4][0], 0);
  for (const matrix of [odds, lotteryOdds(4, false), lotteryOdds(4, true, [0, 1, 2, 3])]) {
    matrix.forEach((row, i) => {
      near(
        row.reduce((a, b) => a + b),
        1,
      );
      near(
        matrix.reduce((sum, r) => sum + r[i], 0),
        1,
      );
    });
  }
});

test("#198 storage order, ownership and future RNG cannot change a projection", async () => {
  const { l, x, first, ids } = await setup();
  const price = () => ids.map((id) => first(id)).map((k) => x.pickValue(l, k, null));
  const rng = l.rng;
  const opening = price();
  assert.equal(l.rng, rng);
  assert.ok(Math.max(...opening) - Math.min(...opening) > 1, "lineups matter before games");
  l.clubs.reverse();
  l.rng++;
  first(ids[0]).owner = ids[1];
  assert.deepEqual(price(), opening);
});

test("#198 end-of-season risk, future discount and protected fallback", async () => {
  const { l, x, first } = await setup();
  l.phase = "Regular season";
  for (const g of l.schedule) g.result = { score: [3, 1], finish: "REG" };
  const order = x
    .standings(l)
    .reverse()
    .map((r) => r.clubId);
  const bottom = first(order[0]),
    late = first(order.at(-1)),
    later = first(order[0], 1);
  const price = x.pickPrices(l);
  assert.ok(price(bottom, null) > 3 * price(late, null));
  assert.ok(price(bottom, null) > price(later, null));
  assert.ok(price(later, null) > price(first(order[0], 2), null));
  near(price(bottom, null, 10), price(later, null));
  near(price(late, null, 10), price(late, null));
  const terms = { kind: "lottery", subject: bottom.original, target: 10 };
  const deal = {
    clubs: [bottom.owner, late.owner],
    players: [[], []],
    picks: [[bottom.id], [late.id]],
    terms: { [bottom.id]: terms },
  };
  const verdict = x.judge(l, deal);
  assert.deepEqual(verdict.problems, []);
  near(verdict.get, price(later, late.owner));
  x.addCondition(l, bottom, terms, bottom.owner, late.owner);
  assert.ok(x.lockedPicks(l).has(later.id));
  assert.ok(x.judge(l, deal).problems.length);
});

test("#198 known first overall beats third in human and CPU negotiations", async () => {
  const { l, x, first, ids } = await setup();
  const [third, second, , , winner] = ids;
  const future = first(winner, 1);
  const before = x.pickValue(l, future, null);
  l.phase = "Draft";
  l.date = "2027-06-25";
  l.draft = {
    order: [winner, second, third, ...ids.filter((id) => ![winner, second, third].includes(id))],
    made: [],
  };
  near(x.pickValue(l, future, null), before);
  near(x.pickValue(l, first(winner), null), 45);
  for (const user of [third, ids.at(-1)]) {
    l.user = user;
    const verdict = x.judge(l, {
      clubs: [third, winner],
      players: [[], []],
      picks: [[first(third).id], [first(winner).id]],
    });
    assert.deepEqual(verdict.problems, []);
    assert.equal(verdict.ok, false);
  }
});
