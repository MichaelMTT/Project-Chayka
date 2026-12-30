const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const reload = (value) => JSON.parse(JSON.stringify(value));
async function fixture() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "employment",
        "clubHistory",
        "create",
        "managers",
        "careerIdentity",
        "look",
        "office",
        "core",
        "market",
        "storage",
      ].map((file) => import(f + file + ".mts")),
    )),
  );
  const l = x.newCareer(
    x.managedBy(
      x.createLeague({ ...x.defaultConfig(), seed: 12, clubs: 8, playoffClubs: 4, games: 28 }),
      {
        id: crypto.randomUUID(),
        name: "Test GM",
        age: 41,
        look: x.presets[0].look,
      },
    ),
  );
  const a = l.user,
    [b, c] = l.clubs.filter((team) => team.id !== a).map((team) => team.id);
  l.office = x.officeOf(l);
  l.office.trust = 1;
  const jobs = {
    version: 1,
    careerId: l.id,
    gmId: l.gm.id,
    appointments: [{ id: "original", date: l.date, clubId: a }],
  };
  const scope = x.jobScope(l, jobs);
  const offer = {
    kind: "offer",
    id: "job-b",
    scope,
    issued: l.date,
    expires: x.addDays(l.date, 2),
    clubId: b,
  };
  return { l, x, a, b, c, jobs, scope, offer };
}
test("A to B to A requires fresh authority after reload and preserves history and owner decisions", async () => {
  const { l, x, a, b, c, jobs, scope, offer } = await fixture();
  const clubs = [a, c];
  x.swap(l, {
    id: "fixture",
    date: l.date,
    clubs,
    players: clubs.map((id) => [x.roster(l, id).find((p) => p.position !== "G").id]),
    picks: [[], []],
  });
  l.pastTrades[0].note = "A private evaluation";
  const original = structuredClone({ l, jobs, offer });
  const history = x.careerTradeHistory(l);
  assert.ok(!JSON.stringify(history).includes("private evaluation"));
  const files = x.privateTradeReports(l, jobs, scope);
  assert.equal(files[0].note, "A private evaluation");
  files[0].note = "changed copy";
  const next = x.planEmployment(l, jobs, offer, offer.id);
  assert.deepEqual({ l, jobs, offer }, original);
  assert.equal(
    x.jobScope(l, next),
    null,
    "a plan cannot take effect while the league still points at A",
  );
  // Test doubles only. No production transition, office transfer or save.
  const away = x.checkLeague(reload({ ...l, user: b }));
  const j2 = reload(next),
    bScope = x.jobScope(away, j2);
  assert.ok(x.holdsPost(away, j2, bScope, b));
  assert.ok(!x.holdsPost(away, j2, bScope, a));
  assert.ok(!x.holdsPost(away, j2, scope, b));
  assert.deepEqual(x.privateTradeReports(away, j2, scope), []);
  assert.deepEqual(x.privateTradeReports(away, j2, bScope), []);
  assert.deepEqual(x.careerTradeHistory(away), history);
  const back = { ...offer, id: "return", clubId: a, scope: bScope };
  const j3 = reload(x.planEmployment(away, j2, back, back.id));
  const returned = x.checkLeague(reload({ ...away, user: a }));
  const fresh = x.jobScope(returned, j3);
  assert.ok(x.holdsPost(returned, j3, fresh, a));
  assert.ok(!x.holdsPost(returned, j3, scope, a));
  assert.deepEqual(x.privateTradeReports(returned, j3, scope), []);
  assert.equal(x.privateTradeReports(returned, j3, fresh)[0].note, "A private evaluation");
  assert.equal(x.planEmployment(returned, j3, offer, offer.id), null);
  assert.equal(x.planEmployment(returned, j3, { ...offer, id: "other" }, "other"), null);
  assert.deepEqual(x.careerTradeHistory(returned), history);
  assert.deepEqual({ l, jobs, offer }, original);
});
test("only the current owner decision dismisses, unemployment cannot issue commands or reuse a stale offer", async () => {
  const { l, x, a, b, jobs, scope, offer } = await fixture();
  const notice = { kind: "dismissal", id: "dismiss", scope, issued: l.date, clubId: a };
  assert.equal(x.planEmployment(l, jobs, null), null);
  assert.equal(x.planEmployment(l, jobs, { ...notice, clubId: b }), null);
  assert.equal(x.planEmployment(l, jobs, notice, notice.id), null);
  const vacant = reload(x.planEmployment(l, jobs, notice));
  const unassigned = x.jobScope(l, vacant);
  assert.equal(unassigned.clubId, null);
  for (const s of [scope, unassigned])
    for (const target of [a, b, null]) assert.equal(x.holdsPost(l, vacant, s, target), false);
  assert.equal(x.planEmployment(l, vacant, notice), null);
  assert.equal(x.planEmployment(l, vacant, offer, offer.id), null);
  const hire = { ...offer, scope: unassigned, id: "fresh" };
  const hired = x.planEmployment(l, vacant, hire, hire.id);
  assert.equal(hired.appointments.at(-1).clubId, b);
  assert.equal(l.user, a);
});
test("no implicit acceptance, stale decisions, mismatched career or unsupported legacy authority", async () => {
  const { l, x, a, jobs, scope, offer } = await fixture();
  assert.equal(x.planEmployment(l, jobs, offer), null);
  assert.equal(x.planEmployment(l, jobs, offer, "different"), null);
  for (const change of [
    { clubId: a },
    { clubId: "missing" },
    { issued: x.addDays(l.date, 1) },
    { expires: "2027-02-30" },
    { kind: "release" },
    { id: "original" },
  ]) {
    const decision = { ...offer, ...change };
    assert.equal(x.planEmployment(l, jobs, decision, decision.id), null);
  }
  assert.ok(x.planEmployment({ ...l, date: offer.expires }, jobs, offer, offer.id));
  assert.equal(
    x.planEmployment({ ...l, date: x.addDays(offer.expires, 1) }, jobs, offer, offer.id),
    null,
  );
  for (const other of [
    x.newCareer(l),
    { ...l, gm: undefined },
    { ...l, gm: { ...l.gm, id: crypto.randomUUID() } },
    { ...l, level: "AHL" },
    { ...l, coach: {} },
    { ...l, id: x.simulationId(l) },
  ]) {
    assert.equal(x.jobScope(other, jobs), null);
    assert.equal(x.holdsPost(other, jobs, scope, a), false);
  }
  const legacy = x.simulationId(l);
  assert.equal(x.jobScope({ ...l, id: legacy }, { ...jobs, careerId: legacy }), null);
  const [first] = jobs.appointments;
  for (const appointments of [
    [],
    [null],
    [{ ...first, clubId: null }],
    [first, first],
    [{ ...first, date: "bad" }],
    [{ ...first, date: x.addDays(l.date, 1) }],
  ]) {
    assert.equal(x.jobScope(l, { ...jobs, appointments }), null);
  }
  assert.equal(x.jobScope(l, { ...jobs, version: 2 }), null);
});
