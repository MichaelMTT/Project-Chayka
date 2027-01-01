const test = require("node:test"),
  assert = require("node:assert/strict");
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "offers", "storage", "office", "importer", "season"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    seed: 26,
  });
  const p = Object.values(l.players).find((p) => p.status === "free" && x.twoWayEligible(l, p));
  const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
  return { l, x, p, reload };
}
test("two-way pay is negotiated separately from assignment, waivers and recall", async () => {
  const { l, x, p, reload } = await setup();
  const before = x.payroll(l, l.user);
  const offer = { salary: 1700000, minorSalary: 175000, twoWay: true, years: 2, assign: true };
  for (const minorSalary of [0, 59999, 1.5, 1700000, NaN])
    assert.throws(() => x.offerContract(l, p.id, { ...offer, minorSalary }), /AHL/);
  assert.throws(() => x.offerContract(l, p.id, { ...offer, twoWay: false }), /two-way/);
  const n = reload(x.offerContract(l, p.id, offer).league),
    q = n.players[p.id];
  assert.equal(q.contract.minorSalary, 175000);
  assert.equal(x.offersTo(n, p.id)[0].minorSalary, 175000);
  assert.match(x.dealText(n, q), /175,000 AHL/);
  assert.equal(x.onWaivers(n, q), x.needsWaivers(n, q));
  const one = structuredClone(q);
  delete one.contract.minorSalary;
  one.contract.oneWay = true;
  assert.equal(x.needsWaivers(n, q), x.needsWaivers(n, one));
  n.waivers = [];
  q.status = "minors";
  const wages = x.forecast(n).out.players;
  assert.equal(x.payroll(n, n.user).used, before.used);
  assert.equal(x.recallCost(n, q), offer.salary);
  n.config.roster = 30;
  const up = x.callUp(n, p.id);
  assert.equal(x.forecast(up).out.players - wages, 1525000);
  assert.equal(x.payroll(up, n.user).used - before.used, offer.salary);
  const down = x.sendDown(up, p.id);
  assert.equal(x.needsWaivers(down, down.players[p.id]), x.onWaivers(down, down.players[p.id]));
  const old = structuredClone(n);
  delete old.players[p.id].contract.minorSalary;
  assert.equal(x.forecast(reload(old)).out.players - wages, 1525000);
  old.players[p.id].contract.oneWay = true;
  assert.equal(
    x.payroll(old, n.user).used - before.used,
    offer.salary - (n.config.nhlRules ? n.config.minimum + 375000 : x.buried),
  );
  const other = n.clubs.find((c) => c.id !== n.user).id;
  const baseline = x.forecast({ ...n, user: other }).out.players;
  q.contract.retained = [{ amount: 850000, years: 2, clubId: other }];
  assert.equal(x.forecast(n).out.players, wages - 87500);
  assert.equal(x.forecast({ ...n, user: other }).out.players - baseline, 87500);
  assert.equal(x.payroll(n, other).retained, 850000);
});
test("two-way extension follows a trade and takes effect only in July", async () => {
  const { l, x, reload } = await setup();
  const p = x.roster(l, l.user, "minors").find((p) => x.canTalk(l, p, l.user) === null);
  assert.ok(p);
  const current = x.forecast(l).out.players;
  const n = reload(
    x.offerContract(l, p.id, {
      twoWay: true,
      minorSalary: 155000,
      years: x.talksWith(l, p).ask.years,
      salary: 3500000,
    }).league,
  );
  assert.equal(x.forecast(n).out.players, current);
  assert.equal(n.players[p.id].contract.next.minorSalary, 155000);
  const dest = n.clubs.find((c) => c.id !== n.user).id;
  x.swap(n, {
    id: "split",
    date: n.date,
    clubs: [n.user, dest],
    players: [[p.id], []],
    picks: [[], []],
  });
  assert.equal(reload(n).players[p.id].contract.next.minorSalary, 155000);
  const bad = structuredClone(n);
  bad.players[p.id].contract.next.minorSalary = -1;
  assert.throws(() => reload(bad));
  n.date = "2027-06-30";
  n.phase = "Draft";
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const july = reload((await x.advance(n, quickEngine, "day")).league);
  assert.equal(july.players[p.id].contract.minorSalary, 155000);
  assert.equal(july.players[p.id].clubId, dest);
});
test("drafted entry deal has two rates and a draft-class ceiling", async () => {
  const { x, l, reload } = await setup();
  l.phase = "Draft";
  l.date = "2027-06-26";
  const p = Object.values(l.players).find((p) => p.status === "pool");
  Object.assign(p, {
    clubId: l.user,
    status: "rights",
    birth: "2008-04-10",
    drafted: { year: 2027, round: 1, overall: 1, clubId: l.user },
  });
  const { salary, years } = x.asks(l, p, l.user);
  assert.throws(() => x.offerContract(l, p.id, { salary, years, twoWay: false }), /two-way/);
  assert.throws(
    () => x.offerContract(l, p.id, { salary, years, twoWay: true, minorSalary: 87501 }),
    /AHL/,
  );
  const n = reload(
    x.offerContract(l, p.id, { salary, years, twoWay: true, minorSalary: 85000 }).league,
  );
  assert.equal(n.players[p.id].contract.minorSalary, 85000);
  assert.equal(x.payroll(n, n.user).used, x.payroll(l, l.user).used);
});
test("roster file preserves distinct pay terms and leaves unknown pay absent", async () => {
  const { l, x } = await setup();
  const [p, q] = x.roster(l, l.user);
  p.contract.minorSalary = 175000;
  q.contract.oneWay = true;
  const file = x.rosterFileFrom(l),
    read = () => x.readRosterFile(JSON.stringify(file), "test.json");
  const saved = read();
  assert.deepEqual(saved.errors, []);
  const n = x.leagueFromFile(l.config, saved, saved.file.clubs[0].short);
  assert.equal(
    Object.values(n.players).filter((a) => a.contract?.minorSalary === 175000).length,
    1,
  );
  assert.equal(Object.values(n.players).filter((a) => a.contract?.oneWay).length, 1);
  file.players.find((p) => p.minorSalary).oneWay = true;
  assert.ok(read().errors.length);
});
test("counter keeps the proposed affiliate rate and an explicit one-way offer pays the NHL rate", async () => {
  const { x, l, p, reload } = await setup();
  l.config.roster = 30;
  const ask = x.talksWith(l, p).demand;
  const split = { ...ask, twoWay: true, minorSalary: 150000, assign: false };
  const reply = x.offerContract(l, p.id, split);
  assert.equal(reply.reply.answer, "counter");
  const counter = reply.reply.options[0];
  assert.equal(counter.minorSalary, 150000);
  const n = reload(x.offerContract(reply.league, p.id, counter).league);
  assert.equal(n.players[p.id].contract.minorSalary, 150000);
  assert.equal(n.players[p.id].status, "club");
  const straight = reload(x.offerContract(l, p.id, { ...ask, twoWay: false }).league);
  assert.equal(straight.players[p.id].contract.oneWay, true);
  assert.match(x.dealText(straight, straight.players[p.id]), /one-way/);
  const pay = x.forecast(straight).out.players;
  straight.players[p.id].status = "minors";
  assert.equal(x.forecast(straight).out.players, pay);
  const damaged = structuredClone(n);
  damaged.pastOffers[p.id][0].minorSalary = -1;
  assert.throws(() => reload(damaged));
});

// A completed loan, a waiver request and a claim are three distinct payroll states.
async function splitFixture() {
  const { x, l, reload } = await setup();
  l.config.roster = 24;
  const p = l.players.p282;
  p.firstDeal = { age: 22, season: l.season - 5 };
  const offer = { salary: 975000, minorSalary: 175000, twoWay: true, assign: false, years: 1 };
  const n = x.offerContract(l, p.id, offer);
  assert.equal(n.reply.answer, "accept");
  return { x, l, reload, id: p.id, offer, signed: reload(n.league) };
}
test("pending waivers keep NHL pay and cap until clearance, then recall restores both", async () => {
  const { x, l, reload, id, offer, signed } = await splitFixture();
  const base = x.payroll(l, l.user),
    annual = x.forecast(l).out.players;
  const { open, playoffs } = x.seasonDates(l.season),
    days = x.daysBetween(open, playoffs);
  function tick(n, day, amount) {
    const before = x.officeOf(n).book.out.players;
    n.date = x.addDays(open, day);
    x.payDay(n);
    const sum = annual + amount;
    assert.equal(
      n.office.book.out.players - before,
      Math.round((day * sum) / days) - Math.round(((day - 1) * sum) / days),
    );
    assert.equal(x.hit(n.players[id]), offer.salary);
    assert.equal(n.players[id].contract.minorSalary, offer.minorSalary);
  }
  tick(signed, 1, offer.salary);
  const wire = reload(x.sendDown(signed, id));
  assert.ok(x.onWaivers(wire, wire.players[id]));
  const pending = x.payroll(wire, l.user);
  assert.equal(pending.count, base.count);
  assert.equal(pending.active, base.active + offer.salary);
  assert.equal(pending.used, base.used + offer.salary);
  assert.equal(pending.minors, base.minors);
  x.settleWaivers(wire, []);
  assert.equal(wire.players[id].status, "club");
  tick(wire, 2, offer.salary);
  x.settleWaivers(wire, []);
  const down = reload(wire);
  assert.equal(down.players[id].status, "minors");
  assert.equal(x.payroll(down, l.user).used, base.used);
  tick(down, 3, offer.minorSalary);
  const up = reload(x.callUp(down, id));
  assert.equal(x.payroll(up, l.user).used, base.used + offer.salary);
  tick(up, 4, offer.salary);
});
test("pending waiver cannot fund another move and a successful claim transfers the NHL charge once", async () => {
  const { x, l, reload, id, offer, signed } = await splitFixture();
  const wire = reload(x.sendDown(signed, id));
  const owner = l.user,
    other = l.clubs.find((c) => c.id !== owner).id;
  const before = x.payroll(l, owner),
    destination = x.payroll(l, other);
  const tight = structuredClone(wire);
  tight.config.cap = before.used + offer.salary;
  const up = x.roster(tight, owner, "minors").find((q) => !q.injury);
  assert.throws(() => x.callUp(tight, up.id), /cap space/);
  const trial = structuredClone(l);
  trial.config.cap = before.used + offer.salary - 1;
  const prior = JSON.stringify(trial);
  assert.throws(() => x.offerContract(trial, id, { ...offer, assign: true }), /waivers/i);
  assert.equal(JSON.stringify(trial), prior);
  trial.players[id].firstDeal = { age: 20, season: l.season };
  const exempt = x.offerContract(trial, id, { ...offer, assign: true }).league;
  assert.equal(exempt.players[id].status, "minors");
  assert.equal(x.payroll(exempt, owner).used, before.used);
  wire.user = other;
  const claimed = x.claim(wire, id);
  claimed.date = x.addDays(wire.date, 1);
  x.settleWaivers(claimed, [other]);
  assert.equal(claimed.players[id].clubId, other);
  assert.equal(claimed.players[id].status, "club");
  assert.equal(x.payroll(claimed, owner).used, before.used);
  assert.equal(x.payroll(claimed, other).used, destination.used + offer.salary);
  assert.equal(x.payroll(claimed, other).count, destination.count + 1);
  assert.equal(claimed.waivers.length, 0);
});

test("only an exempt move can fund a trade now, and a one-way loan keeps its excess", async () => {
  const { x, l, id, signed } = await splitFixture();
  const p = signed.players[id],
    owner = l.user;
  const other = l.clubs.find((c) => c.id !== owner).id;
  p.contract = { entry: false, salary: 2000000, years: 1, oneWay: true };
  const total = x.payroll(signed, owner);
  const deal = {
    id: "pending",
    date: l.date,
    clubs: [owner, other],
    players: [[], []],
    picks: [[], []],
    moves: { [id]: "minors" },
  };
  assert.equal(x.assignmentSavings(signed, p), 0);
  const { after } = x.project(signed, deal);
  assert.equal(x.payroll(after, owner).used, total.used);
  assert.equal(signed.waivers.length, 0);
  const wire = x.sendDown(signed, id);
  wire.date = x.addDays(wire.date, 1);
  x.settleWaivers(wire, []);
  const deduction = l.config.minimum + 375000;
  assert.equal(x.payroll(wire, owner).used, total.used - deduction);
  p.firstDeal = { age: 20, season: l.season };
  assert.equal(x.assignmentSavings(signed, p), deduction);
  assert.equal(x.payroll(x.project(signed, deal).after, owner).used, total.used - deduction);
});
test("two claims cannot take the last roster spot twice without club identity", async () => {
  const { x, l, id, signed } = await splitFixture();
  signed.config.clubIdentity = false;
  const other = l.clubs.find((c) => c.id !== l.user).id;
  const second = x.roster(signed, l.user).find((p) => p.id !== id && !p.injury);
  second.contract = { entry: false, salary: 975000, years: 1, oneWay: true };
  second.firstDeal = { age: 22, season: l.season - 5 };
  const wire = x.sendDown(x.sendDown(signed, id), second.id);
  const before = x.payroll(wire, other);
  assert.equal(before.count, wire.config.roster - 1);
  assert.equal(wire.waivers.length, 2);
  wire.user = other;
  const claims = x.claim(x.claim(wire, id), second.id);
  claims.date = x.addDays(claims.date, 1);
  x.settleWaivers(claims, [other]);
  assert.equal(claims.players[id].clubId, other);
  assert.equal(claims.players[second.id].status, "minors");
  assert.equal(x.payroll(claims, other).count, wire.config.roster);
  assert.equal(x.payroll(claims, other).used, before.used + 975000);
});

test("an exempt free agent can join the AHL directly with a full NHL roster", async () => {
  const { x, l, reload } = await setup();
  const p = l.players.p282;
  p.firstDeal = { age: 20, season: l.season };
  const before = x.payroll(l, l.user);
  l.config.roster = before.count;
  l.config.cap = before.used;
  const offer = { salary: 975000, minorSalary: 175000, twoWay: true, assign: true, years: 1 };
  const result = x.offerContract(l, p.id, offer);
  assert.equal(result.reply.answer, "accept");
  assert.match(result.reply.text, /reports to the AHL/);
  const saved = reload(result.league);
  const signed = saved.players[p.id];
  assert.equal(signed.clubId, l.user);
  assert.equal(signed.status, "minors");
  assert.equal(signed.contract.minorSalary, offer.minorSalary);
  assert.equal(x.payroll(saved, l.user).count, before.count);
  assert.equal(x.payroll(saved, l.user).used, before.used);
  assert.equal(x.payroll(saved, l.user).contracts, before.contracts + 1);
  assert.equal(
    saved.waivers.some((w) => w.playerId === p.id),
    false,
  );
  assert.equal(
    saved.moves.filter((m) => m.kind === "Signing" && m.text.startsWith(p.name)).length,
    1,
  );
  assert.match(saved.moves[0].text, /reports to AHL/);
});
test("direct AHL placement blocks nonexempt players, a full contract book, and uncovered cap charges", async () => {
  const { x, l } = await setup();
  const p = l.players.p282;
  const offer = { salary: 975000, minorSalary: 175000, twoWay: true, assign: true, years: 1 };
  l.config.roster = x.payroll(l, l.user).count;
  p.firstDeal = { age: 22, season: l.season - 5 };
  const unchanged = JSON.stringify(l);
  assert.throws(() => x.offerContract(l, p.id, offer), /requires waivers/);
  assert.equal(JSON.stringify(l), unchanged);
  assert.equal(l.waivers.length, 0);

  p.firstDeal = { age: 20, season: l.season };
  l.config.cap = x.payroll(l, l.user).used;
  assert.throws(
    () => x.offerContract(l, p.id, { ...offer, salary: 1_600_000, minorSalary: 1_500_000 }),
    /AHL assignment charge/,
  );

  const slots = 50 - x.payroll(l, l.user).contracts;
  const source = x.roster(l, l.user, "minors")[0];
  for (let i = 0; i < slots; i++) {
    const id = "affiliate-" + i;
    l.players[id] = { ...structuredClone(source), id };
  }
  assert.throws(() => x.offerContract(l, p.id, offer), /limit is 50 contracts/);
  assert.equal(l.players[p.id].status, "free");
});

test("the 90-player reserve list includes unsigned rights but signing your own prospect adds no name", async () => {
  const { x, l, reload } = await setup();
  const p = l.players.p282;
  p.firstDeal = { age: 20, season: l.season };
  const offer = { salary: 975000, minorSalary: 175000, twoWay: true, assign: true, years: 1 };
  const count = Object.values(l.players).filter((q) => q.clubId === l.user).length;
  const rights = [];
  for (let i = count; i < 90; i++) {
    const id = "rights-" + i;
    const q = { ...structuredClone(p), id, status: "rights", clubId: l.user };
    rights.push(q);
    l.players[id] = q;
  }
  assert.ok(x.payroll(l, l.user).contracts < 50);
  assert.match(x.affiliateSigningBlock(l, p, offer.salary, offer.minorSalary), /90 players/);
  assert.throws(() => x.offerContract(l, p.id, offer), /90 players/);
  assert.throws(() => x.offerContract(l, p.id, { ...offer, assign: false }), /90 players/);
  assert.equal(x.canTalk(l, rights[0], l.user), null);
  const other = l.clubs.find((c) => c.id !== l.user).id;
  const incoming = x.roster(l, other, "minors")[0];
  const deal = {
    id: "reserve",
    date: l.date,
    clubs: [l.user, other],
    players: [[], [incoming.id]],
    picks: [[], []],
  };
  assert.match(x.judge(l, deal).problems.join(" "), /90 players/);
  const wire = { playerId: incoming.id, clubId: other, date: l.date, claims: [] };
  l.waivers.push(wire);
  assert.throws(() => x.claim(l, incoming.id), /90 players/);
  wire.claims.push(l.user);
  assert.deepEqual(x.claim(l, incoming.id).waivers[0].claims, []);
  l.waivers = [];
  l.hearings.push({ playerId: rights[0].id, clubId: l.user });
  assert.equal(x.payroll(l, l.user).reserveCount, 90);
  l.hearings = [];
  assert.equal(p.status, "free");
  x.release(rights[1]);
  assert.equal(x.affiliateSigningBlock(l, p, offer.salary, offer.minorSalary), null);
  const signed = reload(x.offerContract(l, p.id, offer).league);
  assert.equal(signed.players[p.id].status, "minors");
  assert.equal(x.payroll(signed, l.user).reserveCount, 90);
  assert.equal(x.payroll(signed, l.user).contracts, x.payroll(l, l.user).contracts + 1);
  l.sheets.push({ to: l.user, playerId: "other-club", salary: 850000 });
  assert.match(x.canTalk(l, p, l.user), /90 players/);
  l.config.nhlRules = false;
  assert.equal(x.canTalk(l, p, l.user), null);
});

test("same-day extension counters survive switching, reload and another round without replenishing patience", async () => {
  const { l, x, reload } = await setup();
  const get = (league, id) => x.extensionCounter(league, league.players[id]);
  const terms = (salary) => ({ twoWay: true, minorSalary: 90000, years: 1, salary });
  const a = x.offerContract(l, "p5", terms(6100000));
  assert.equal(a.reply.answer, "counter");
  const b = x.offerContract(a.league, "p16", terms(3125000));
  assert.equal(b.reply.answer, "counter");
  const n = reload(b.league);
  const before = JSON.stringify(n);
  for (const [id, result] of [
    ["p5", a],
    ["p16", b],
    ["p5", a],
  ]) {
    assert.deepEqual(get(n, id).options, result.reply.options);
    assert.equal(n.talks[id].patience, result.league.talks[id].patience);
  }
  assert.equal(JSON.stringify(n), before);
  const second = x.offerContract(n, "p16", terms(3200000));
  assert.equal(second.reply.answer, "counter");
  const again = reload(second.league);
  assert.equal(again.talks.p16.patience, n.talks.p16.patience - 1);
  const renewed = get(again, "p16");
  assert.deepEqual(renewed.options, second.reply.options);
  assert.deepEqual(get(again, "p5").options, a.reply.options);
  const offer = renewed.options[0];
  const signed = reload(x.offerContract(again, "p16", offer).league);
  assert.deepEqual(signed.players.p16.contract.next, {
    salary: offer.salary,
    years: offer.years,
    minorSalary: 90000,
  });
  assert.equal(get(signed, "p16"), null);
  assert.equal(x.forecast(signed).out.players, x.forecast(l).out.players);
  assert.throws(() => x.offerContract(signed, "p16", offer), /already signed/);
  for (const invalidate of [
    (q) => (q.date = x.addDays(q.date, 1)),
    (q) => (q.talks.p16.until = x.addDays(q.date, 7)),
    (q) => delete q.talks.p16,
    (q) => delete q.pastOffers,
    (q) => delete q.pastOffers.p16.at(-1).want,
    (q) => (q.pastOffers.p16.at(-1).answer = "ended"),
    (q) => (q.pastOffers.p16.at(-1).want.salary = q.config.cap),
    (q) => (q.user = q.clubs.find((c) => c.id !== q.user).id),
  ]) {
    const q = structuredClone(again);
    invalidate(q);
    assert.equal(get(q, "p16"), null);
  }
});

test("extension defaults use assignment, existing pay and projected extras, behind a valid counter", async () => {
  const { createServer } = await import("vite");
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const server = await createServer({
    root: require("node:path").join(__dirname, "../.."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const { Talks } = await server.ssrLoadModule("/src/renderer/sim/pages/Contracts.tsx");
    const { l, x, p, reload } = await setup();
    const form = (q, id) => renderToStaticMarkup(createElement(Talks, { l: q, p: q.players[id] }));
    assert.equal(x.payroll(l, l.user).count, l.config.roster);
    const before = structuredClone(l);
    const two = /value="Two-way" selected/;
    const one = /value="One-way" selected/;
    assert.equal(l.players.p29.status, "minors");
    assert.match(form(l, "p29"), two);
    assert.match(form(l, "p29"), /value="\$493,750"/);
    assert.match(form(l, "p29"), /Player likes these terms/);
    assert.match(form(l, "p23"), two); // Extra on the NHL roster.
    assert.match(form(l, "p16"), one);
    assert.deepEqual(l, before);
    const split = structuredClone(l);
    split.players.p16.contract.minorSalary = 90000;
    assert.match(form(split, "p16"), two);
    assert.match(form(split, "p16"), /value="\$90,000"/);
    const offer = x.offerContract(l, "p29", { twoWay: false, years: 1, salary: 1250000 });
    assert.equal(offer.reply.answer, "counter");
    const restored = reload(offer.league);
    assert.match(form(restored, "p29"), one);
    assert.doesNotMatch(form(restored, "p29"), /aria-label="AHL salary"/);
    const ahl = structuredClone(l);
    ahl.players[p.id].status = "affiliate";
    ahl.players[p.id].ahlDeal = { clubId: l.user, salary: 90000 };
    const incoming = form(ahl, p.id);
    assert.match(incoming, /NHL contract offer/);
    assert.doesNotMatch(incoming, /class="fx-extension"/);
    assert.match(incoming, one);
  } finally {
    await server.close();
  }
});
