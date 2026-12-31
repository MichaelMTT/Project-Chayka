const test = require("node:test"),
  assert = require("node:assert/strict");
const reload = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "create",
        "season",
        "storage",
        "market",
        "office",
        "core",
        "affiliate",
        "preseason",
        "openingRefresh2026",
        "scouting",
      ].map((n) => import("../../src/renderer/sim/franchise/" + n + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
  const l = x.startPreseason(
    x.createLeague({ ...x.defaultConfig(), clubs: 8, games: 28, playoffClubs: 4, seed: 47 }),
  );
  const p = Object.values(l.players).find((p) => x.ahlQuote(l, p) && p.position !== "G");
  assert(p);
  return { x, l, p, n: reload(x, x.signAffiliate(l, p.id)) };
}
test("AHL SPC hires count only against affiliate depth and cash, survive reload and cannot be recalled", async () => {
  const { x, l, p, n } = await setup();
  const q = n.players[p.id],
    b = x.affiliatePayroll(l);
  assert.equal(p.status, "free");
  assert.equal(q.status, "affiliate");
  assert.equal(q.clubId, null);
  assert.equal(q.contract, null);
  assert.equal(x.affiliateView(n).players[p.id].clubId, l.user);
  assert.equal(
    x.roster(x.affiliateView(n), n.user).some((r) => r.id === p.id),
    true,
  );
  assert.deepEqual(x.payroll(n, n.user), x.payroll(l, l.user));
  assert.equal(x.forecast(n).out.players - x.forecast(l).out.players, q.ahlDeal.salary);
  assert.deepEqual(x.affiliatePayroll(n), {
    ...b,
    contracts: 1,
    open: b.open - 1,
    pay: q.ahlDeal.salary,
  });
  assert.throws(() => x.callUp(n, p.id), /NHL contract/);
  assert.throws(() => x.sign(n, q, n.user, { salary: 1000000, years: 1 }), /Negotiate/);
  assert.throws(() => x.signAffiliate(n, p.id), /unavailable/);
  const filled = structuredClone(n);
  for (let i = 0; i < b.open - 1; i++) filled.players["farm" + i] = { ...q, id: "farm" + i };
  assert.equal(x.affiliatePayroll(filled).open, 0);
  const candidate = Object.values(filled.players).find((r) => x.ahlQuote(filled, r));
  assert.throws(() => x.signAffiliate(filled, candidate.id), /depth target/);
  assert.deepEqual(x.payroll(filled, n.user), x.payroll(n, n.user));
  assert.equal(x.ahlQuote(l, { ...p, real: true }), null);
  assert.equal(x.ahlQuote(l, { ...p, status: "rights", clubId: l.user }), null);
  assert.equal(x.ahlQuote(l, { ...p, status: "minors", contract: { salary: 950000 } }), null);
  const old = reload(x, { ...l, schema: 17 });
  assert.equal(old.date, l.date);
  assert.equal(old.schema, 18);
  assert.deepEqual(old.preseason, l.preseason);
  for (const bad of [
    { clubId: n.user },
    { status: "free" },
    { contract: { salary: 880000, years: 1 } },
    { ahlDeal: { ...q.ahlDeal, salary: -1 } },
    { ahlDeal: { clubId: "missing", salary: 123000 } },
  ]) {
    assert.throws(() => reload(x, { ...n, players: { ...n.players, [p.id]: { ...q, ...bad } } }));
  }
});
test("NHL negotiation requires roster space, waiver eligibility, contract slots and cap before replacing an AHL deal", async () => {
  const { x, p, n } = await setup();
  const offer = { salary: 1700000, years: 2, twoWay: true, minorSalary: 150000, assign: false };
  const q = n.players[p.id],
    cap = x.payroll(n, n.user);
  n.config.roster = cap.count;
  assert.throws(() => x.offerContract(n, p.id, offer), /full/);
  q.firstDeal = { age: 25, season: n.season - 2 };
  assert.throws(() => x.offerContract(n, p.id, { ...offer, assign: true }), /waivers/);
  delete q.firstDeal;
  const full = structuredClone(n);
  for (let i = 0; i < 50; i++)
    full.players["extra" + i] = {
      ...p,
      id: "extra" + i,
      status: "minors",
      clubId: n.user,
      contract: { salary: n.config.minimum, years: 1 },
    };
  assert.throws(() => x.offerContract(full, p.id, { ...offer, assign: true }), /50 contracts/);
  const tight = structuredClone(n);
  tight.config.cap = cap.used;
  tight.config.roster++;
  assert.throws(() => x.offerContract(tight, p.id, offer), /cap space/);
  assert.ok(q.ahlDeal);
  const accepted = x.offerContract(n, p.id, { ...offer, assign: true });
  assert.equal(accepted.reply.answer, "accept");
  const m = reload(x, accepted.league);
  assert.equal(m.players[p.id].ahlDeal, undefined);
  assert.equal(m.players[p.id].status, "minors");
  assert.equal(m.players[p.id].contract.minorSalary, 150000);
  assert.equal(x.payroll(m, m.user).contracts, cap.contracts + 1);
  assert.throws(() => x.callUp(m, p.id), /full/);
  m.config.roster++;
  const promoted = x.callUp(m, p.id);
  assert.equal(promoted.players[p.id].status, "club");
  assert.equal(x.payroll(promoted, m.user).used - cap.used, offer.salary);
  assert.equal(x.sendDown(promoted, p.id).players[p.id].status, "minors");
});
test("Verified AHL identities keep undisclosed terms distinct from aliases and moves", async () => {
  const { x, n, p } = await setup();
  for (const [club, key, expected] of [
    ["BOS", "31117-1998-10-22", true],
    ["BOS", "27743-1998-10-22", false],
    ["DAL", "13611-1998-10-16", false],
    ["NYI", "11571-1996-02-27", true],
    ["WSH", "26689-1998-06-15", false],
  ])
    assert.equal(x.verifiedAhl(key, club), expected);
  const q = n.players[p.id];
  q.real = true;
  q.ahlDeal = { clubId: n.user };
  assert.match(x.dealText(n, q), /Pay undisclosed/);
  assert.match(x.affiliateSigningBlock(n, q, 1000000, 120000), /history/);
  assert.equal(x.affiliatePayroll(reload(x, n)).undisclosed, 1);
  n.config.roster++;
  q.injury = { until: "2026-10-03", description: "Test injury" };
  const offer = { salary: 1700000, years: 2 };
  assert.throws(() => x.offerContract(n, p.id, offer), /available/);
  delete q.injury;
  q.birth = "1997-01-01";
  const signed = x.offerContract(n, p.id, offer).league;
  assert.equal(signed.players[p.id].status, "club");
  assert.equal(signed.players[p.id].firstDeal, undefined);
  const waived = x.sendDown(signed, p.id);
  assert.ok(x.onWaivers(waived, waived.players[p.id]));
});

test("AHL-only players compete in the affiliate and their terms run to the simulated market", async () => {
  const { x, n, p } = await setup();
  const next = Object.values(n.players).find((q) => x.ahlQuote(n, q));
  let m = x.signAffiliate(n, next.id);
  m.players[next.id].ahlDeal.through = 2027;
  for (let i = 0; i < 14 && m.phase !== "Free agency"; i++) {
    if (m.draft && x.onClock(m)) m = x.runDraft(m, true);
    else if (x.blocker(m)) m = x.assistantRoster(m);
    const r = await x.advance(m, x.quickEngine, "phase");
    m = reload(x, r.league);
  }
  assert.equal(m.phase, "Free agency");
  assert.equal(m.players[p.id].ahlDeal, undefined);
  assert.ok(m.players[next.id].ahlDeal);
  assert.ok(m.affiliate.stats[p.id]?.gp > 0);
  assert.equal(m.stats[p.id], undefined);
});
