const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["clubs", "core", "market", "create", "contractAdvice"].map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });

test("renewal advice is read-only and priced from the disclosed ask, current pay and positional peers", async () => {
  const x = await load(),
    l = league(x),
    p = l.players.p24;
  p.contract.years = 1;
  const before = structuredClone(l);
  const ad = x.contractAdvice(l, p);
  assert.deepEqual(l, before);
  assert.deepEqual(x.contractAdvice(l, p), ad);
  assert.equal(ad.terms.twoWay, true);
  assert.equal(ad.terms.assign, false);
  assert.match(ad.evidence, /Current NHL pay.*Median/);
  assert.match(ad.impact, /Keep AHL assignment.*35\/50.*flat cap/);
  for (const salary of ad.range) x.validateOffer(l, p.id, { ...ad.terms, salary });
  const signed = x.offerContract(l, p.id, ad.terms);
  assert.equal(signed.reply.answer, "accept");
  const next = signed.league.players[p.id].contract.next;
  assert.equal(next.salary, ad.terms.salary);
  assert.equal(next.minorSalary, ad.terms.minorSalary);
  assert.equal(next.years, ad.terms.years);
  assert.equal(x.payroll(l, l.user).used, x.payroll(signed.league, l.user).used);
  assert.ok(ad.impact.includes(x.money(l.config.cap - x.committed(signed.league, l.user, 1))));
  assert.equal(x.contractAdvice(signed.league, signed.league.players[p.id]).terms, null);
});

test("coach quality changes advice, vacant jobs are explicit and a saved counter takes precedence", async () => {
  const x = await load(),
    l = league(x),
    p = l.players.p1;
  p.contract.years = 1;
  const coach = l.staff.find((s) => s.clubId === l.user && s.role === "Head coach");
  coach.rating = 91;
  const regular = x.contractAdvice(l, p);
  assert.equal(regular.terms.twoWay, false);
  assert.match(regular.coach, /Line 2/);
  coach.rating = 42;
  const tentative = x.contractAdvice(l, p);
  assert.match(tentative.coach, /Tentative/);
  assert.notDeepEqual(tentative.range, regular.range);
  l.staff = l.staff.filter((s) => s.clubId !== l.user);
  const missing = x.contractAdvice(l, p);
  assert.match(missing.coach, /No available coach/);
  assert.match(missing.scout, /No active scout/);
  const r = x.offerContract(l, p.id, { salary: l.config.minimum, years: 1 });
  assert.equal(r.reply.answer, "counter");
  const loaded = JSON.parse(JSON.stringify(r.league)),
    saved = structuredClone(loaded.talks);
  const ad = x.contractAdvice(loaded, loaded.players[p.id]);
  assert.equal(ad.terms, null);
  assert.match(ad.blocked, /counteroffer/);
  assert.deepEqual(saved, loaded.talks);
});

test("full roster uses legal direct assignment, leaving an AHL-only deal intact until explicit acceptance", async () => {
  const x = await load(),
    l = league(x),
    p = l.players.p281;
  p.status = "affiliate";
  p.ahlDeal = { clubId: l.user, salary: 90000 };
  const ad = x.contractAdvice(l, p);
  assert.match(ad.evidence, /AHL-only/);
  assert.equal(ad.terms.assign, true);
  assert.equal(ad.terms.twoWay, true);
  assert.equal(p.ahlDeal.salary, 90000);
  const result = x.offerContract(l, p.id, ad.terms);
  assert.equal(result.reply.answer, "accept");
  const q = result.league.players[p.id];
  assert.equal(q.ahlDeal, undefined);
  assert.equal(q.status, "minors");
  assert.equal(q.contract.minorSalary, ad.terms.minorSalary);
  const cap = x.payroll(result.league, l.user);
  assert.equal(cap.count, l.config.roster);
  assert.ok(ad.impact.includes(x.money(cap.space)));
  assert.ok(ad.impact.includes(cap.contracts + "/50"));
  p.real = true;
  delete p.firstDeal;
  assert.match(x.contractAdvice(l, p).blocked, /Waiver history/);
});

test("unscouted players stay unknown. Existing counter, cap and contract limits block a proposal", async () => {
  const x = await load(),
    l = league(x),
    p = l.players.p281;
  l.config.roster++;
  const ad = x.contractAdvice(l, p);
  assert.equal(ad.terms.twoWay, false);
  assert.match(ad.scout, /No reliable estimate/);
  assert.match(ad.coach, /Unconfirmed/);
  assert.equal(x.contractAdvice(l, p, ad.terms).terms, null);
  l.config.cap = x.payroll(l, l.user).used - 100000;
  const constrained = x.contractAdvice(l, p);
  assert.equal(constrained.terms, null);
  assert.match(constrained.blocked, /cap/);
  for (const q of Object.values(l.players)
    .filter((q) => q.clubId !== l.user && q.contract)
    .slice(0, 15))
    q.clubId = l.user;
  assert.match(x.contractAdvice(l, p).blocked, /50 contracts/);
});

test("unsigned college rights keep hidden grades private, obey the signing window and fixed ELC", async () => {
  const x = await load(),
    l = league(x),
    p = l.players.p281;
  Object.assign(p, {
    clubId: l.user,
    status: "rights",
    drafted: { year: 2026 },
    birth: "2007-02-16",
    career: [],
    worldOrigin: { league: "NCAA", date: l.date },
  });
  delete p.firstDeal;
  delete p.minors;
  const ad = x.contractAdvice(l, p);
  assert.match(ad.coach, /Unconfirmed/);
  assert.match(ad.scout, /No reliable estimate/);
  assert.equal(ad.terms.twoWay, true);
  assert.equal(ad.terms.years, 3);
  assert.ok(ad.terms.salary <= x.offerLimit(l, p));
  assert.equal(ad.terms.minorSalary, x.affiliateMaximum(p, ad.terms.salary, l));
  p.potential = 99;
  assert.equal(x.contractAdvice(l, p).scout, ad.scout);
  // Previously recorded observations remain available if a scout leaves.
  l.scouting.views ??= {};
  l.scouting.views[p.id] = { former: ["2026-10-05", l.date, 64, 81, 0, 5, 97, 100] };
  l.scouting.knowledge[p.id] = 100;
  const observed = x.contractAdvice(l, p).scout;
  assert.match(observed, /2026-10-05.*~64.*high confidence.*~81/);
  l.staff = l.staff.filter((s) => s.role !== "Scout" || s.clubId !== l.user);
  assert.equal(x.contractAdvice(l, p).scout, "No active scout. " + observed);
  l.date = "2027-03-02";
  assert.match(x.contractAdvice(l, p).blocked, /window/);
});

test("a free-agent counter stays visible in past offers after reopening, without changing patience", async () => {
  const x = await load(),
    l = league(x),
    p = l.players.p281;
  l.config.roster++;
  const { league: result, reply } = x.offerContract(l, p.id, {
    salary: l.config.minimum,
    years: 1,
  });
  assert.equal(reply.answer, "counter");
  const saved = JSON.parse(JSON.stringify(result)),
    before = structuredClone(saved);
  const ad = x.contractAdvice(saved, saved.players[p.id]);
  assert.match(ad.blocked, /Past offers/);
  assert.equal(ad.terms, null);
  assert.deepEqual(saved, before);
});

test("outside players use public observations, never rival reports or latent grades", async () => {
  const x = await load(),
    l = league(x),
    p = l.players.p281;
  l.stats[p.id] = { season: l.season, gp: 40, toi: 36000, g: 12, a: 11, sog: 70, blocks: 15 };
  const read = x.contractAdvice(l, p);
  assert.match(read.scout, /2026-10-07.*moderate confidence.*Ceiling unknown/);
  p.potential = 99;
  l.scouting.views ??= {};
  l.scouting.views[p.id] = {
    ["pro:" + l.clubs.find((c) => c.id !== l.user).id]: [l.date, l.date, 99, 99, 0, 3, 90, 80],
  };
  const changed = x.contractAdvice(l, p);
  assert.equal(changed.scout, read.scout);
  assert.equal(changed.coach, read.coach);
});

test("an affordable NHL opening survives when the upper end would exceed available space", async () => {
  const x = await load(),
    l = league(x),
    p = l.players.p281;
  l.config.roster++;
  const [low, high] = x.contractAdvice(l, p).range;
  assert.ok(low < high);
  l.config.cap = x.payroll(l, l.user).used + low;
  const advice = x.contractAdvice(l, p);
  assert.deepEqual(advice.range, [low, low]);
  assert.equal(advice.terms.twoWay, false);
  x.validateOffer(l, p.id, advice.terms);
  assert.match(advice.impact, /NHL on signing.*\$0 room/);
});
test("a renewal distinguishes committed overage from optional full-roster spending", async () => {
  const x = await load();
  for (const [open, room] of [
    [0, 500000],
    [3, 4000000],
    [3, 4400000],
  ]) {
    const l = x.createLeague({
      ...x.defaultConfig(),
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      seed: 4,
      minimum: 800000,
    });
    const p = l.players.p7;
    const team = Object.values(l.players).filter((q) => q.clubId === l.user && q.status === "club");
    for (const [i, q] of team.entries()) q.contract.years = q === p || i < open ? 1 : 2;
    l.dead.push({
      clubId: l.user,
      years: 2,
      amount: l.config.cap - x.committed(l, l.user, 1) - room,
    });
    const before = structuredClone(l);
    const ad = x.contractAdvice(l, p);
    assert.deepEqual(l, before);
    assert.equal(ad.blocked, null);
    assert.equal(ad.terms.salary, 2000000);
    assert.match(ad.impact, /flat cap assumption, signed deals only/);
    if (!open) {
      assert.match(ad.warning, /Projected \$1\.50M over.*signed deals/);
      assert.doesNotMatch(ad.warning, /roster scenario/);
    } else if (room === 4000000) {
      assert.match(ad.impact, /\$2\.00M room/);
      assert.match(ad.warning, /Full roster scenario.*3 spots.*\$800K.*\$400K short/);
    } else assert.equal(ad.warning, undefined);
    if (ad.warning) assert.doesNotMatch(ad.adviser, /Use the requested term/);
    const result = x.offerContract(l, p.id, ad.terms);
    assert.equal(result.reply.answer, "accept");
    assert.equal(x.committed(result.league, l.user, 1), l.config.cap - room + 2000000);
    // A published 3% forecast clears the shortage without changing today's cap.
    const forecast = {
      ...l,
      date: "2027-01-15",
      config: { ...l.config, capPath: "Steady", capGrowth: 3 },
    };
    const updated = x.contractAdvice(forecast, forecast.players.p7);
    assert.match(updated.impact, /forecast, signed deals only/);
    assert.equal(updated.warning, undefined);
    assert.deepEqual(x.payroll(result.league, l.user), x.payroll(before, l.user));
  }
});
