const assert = require("node:assert/strict");
const test = require("node:test");
const root = "../../src/renderer/sim/franchise/";
const core = require(root + "core.mts");
const { createLeague, defaultConfig } = require(root + "create.mts");
const { blank } = require(root + "records.mts");
const { judge, payroll, dressed } = require(root + "market.mts");
const { incomingOfferPriority: priority } = require(root + "incomingOfferPriority.mts");

function fixture() {
  const l = createLeague({
    ...defaultConfig(),
    seed: 289,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    cap: 150e6,
  });
  l.date = "2027-03-01";
  const [listed, unhappy, rental] = core
    .roster(l, l.user)
    .filter((p) => core.group(p.position) === "D");
  for (const p of [listed, unhappy, rental]) {
    p.birth = "1996-02-01";
    p.contract = { salary: 2e6, years: 1 };
    l.stats[p.id] = { ...blank(l.season, false, l.user), gp: 14, toi: 11500 };
  }
  const buyer = l.clubs.find((c) => c.id !== l.user);
  buyer.plan = "Contending";
  for (const p of core
    .roster(l, buyer.id)
    .filter((p) => core.group(p.position) === "D")
    .slice(dressed.D - 1))
    p.status = "minors";
  l.block = [listed.id];
  unhappy.request = { date: l.date, reason: "Wants a bigger role" };
  return { l, listed, unhappy, rental, buyer };
}

test("a listed player, request or observed depth need makes a deterministic shortlist without hidden ratings", () => {
  const { l, listed, unhappy, rental, buyer } = fixture();
  const before = JSON.stringify(l);
  const candidates = priority(l);
  assert.equal(JSON.stringify(l), before);
  assert.ok(candidates.length > 0 && candidates.length <= 12);
  assert.ok(candidates.some((c) => c.targetId === listed.id && c.reason === "Listed"));
  assert.ok(candidates.some((c) => c.targetId === unhappy.id && c.reason === "Trade request"));
  assert.ok(
    candidates.some(
      (c) => c.targetId === rental.id && c.buyerId === buyer.id && c.reason === "Deadline rental",
    ),
  );
  const key = (c) => c.buyerId + "/" + c.targetId;
  assert.equal(new Set(candidates.map(key)).size, candidates.length);
  for (const group of Object.values(Object.groupBy(candidates, (c) => c.targetId)))
    assert.ok(group.length <= 3);

  const saved = JSON.parse(before);
  for (const p of Object.values(saved.players)) {
    for (const field of ["ratings", "potential", "ceiling"])
      Object.defineProperty(p, field, {
        get() {
          throw new Error("Read hidden " + field);
        },
      });
  }
  assert.deepEqual(priority(saved), candidates);
  assert.deepEqual(priority({ ...l, date: "2027-03-07" }), []);
  const earlier = priority({ ...l, date: "2027-02-20" });
  assert.ok(
    earlier.some(
      (c) => c.targetId === rental.id && c.buyerId === buyer.id && c.reason === "Depth need",
    ),
  );
  assert.ok(!earlier.some((c) => c.reason === "Deadline rental"));
  delete l.stats[rental.id];
  assert.ok(!priority(l).some((c) => c.targetId === rental.id));
});

test("same-buyer active offers suppress variant packages; expired offers and lawful counterparts are visible", () => {
  const { l, listed } = fixture();
  const candidate = priority(l).find((c) => c.targetId === listed.id);
  const deal = {
    id: "fixture",
    date: l.date,
    clubs: [candidate.buyerId, l.user],
    players: [[candidate.counterpartIds[0]], [listed.id]],
    picks: [[], []],
  };
  assert.equal(judge(l, deal).problems.length, 0);
  l.offers = [deal];
  assert.ok(!priority(l).some((c) => c.targetId === listed.id && c.buyerId === candidate.buyerId));
  l.offers[0].date = core.addDays(l.date, -7);
  const returned = priority(l).find(
    (c) => c.targetId === listed.id && c.buyerId === candidate.buyerId,
  );
  assert.ok(returned);
  const buyerCash = payroll(l, candidate.buyerId).space;
  const userCash = payroll(l, l.user).space;
  for (const id of returned.counterpartIds) {
    const p = l.players[id];
    assert.ok(core.hit(p) - core.hit(listed) <= userCash);
    assert.ok(core.hit(listed) - core.hit(p) <= buyerCash);
  }
});

test("waivers, recent trades, contested contracts and clauses remain barriers even after a request", () => {
  const { l, listed, unhappy, rental } = fixture();
  const first = priority(l).find((c) => c.targetId === unhappy.id);
  unhappy.contract.clause = { kind: "NMC" };
  assert.ok(!priority(l).some((c) => c.targetId === unhappy.id));
  l.waives.push({
    playerId: unhappy.id,
    to: first.buyerId,
    yes: true,
    date: l.date,
    until: l.date,
  });
  assert.ok(priority(l).some((c) => c.targetId === unhappy.id && c.buyerId === first.buyerId));
  assert.ok(!priority(l).some((c) => c.targetId === unhappy.id && c.buyerId !== first.buyerId));

  l.waivers.push({ playerId: listed.id, clubId: l.user, date: l.date, claims: [] });
  l.sheets.push({ playerId: rental.id });
  assert.ok(!priority(l).some((c) => c.targetId === listed.id || c.targetId === rental.id));
  l.waivers = [];
  l.clubs.find((c) => c.id !== l.user).trades = [{ date: l.date, sent: [listed.id], by: {} }];
  assert.ok(!priority(l).some((c) => c.targetId === listed.id));
});
