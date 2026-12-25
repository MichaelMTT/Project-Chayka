const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["clubs", "core", "create", "market", "season"].map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x, seed = 4) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 16, playoffClubs: 8, seed });

test("other clubs trade with each other, and every deal keeps to the rules", async () => {
  const x = await load(),
    l = league(x);
  const mine = JSON.stringify(x.roster(l, l.user).map((p) => p.id));
  l.date = "2027-03-05";
  l.phase = "Regular season";
  for (let i = 0; i < 12; i++) x.clubsTrade(l);
  const deals = l.moves.filter((m) => m.kind === "Trade");
  assert.ok(deals.length > 3, `${deals.length} trades`);
  assert.equal(JSON.stringify(x.roster(l, l.user).map((p) => p.id)), mine);
  for (const c of l.clubs) {
    assert.ok(x.payroll(l, c.id).space >= 0, c.short);
    assert.ok(x.payroll(l, c.id).count <= l.config.roster, c.short);
  }
  const before = l.moves.length;
  l.date = "2027-03-20";
  for (let i = 0; i < 20; i++) x.clubsTrade(l);
  assert.equal(l.moves.length, before, "no trades after the deadline");
});

test("good and young players carry on, and players under contract never retire", async () => {
  const x = await load(),
    l = league(x);
  const p = x.roster(l, l.clubs[1].id).find((q) => q.position === "C");
  const at = (age, rating) => {
    p.birth = `${2026 - age}-01-01`;
    for (const k of Object.keys(p.ratings)) p.ratings[k] = rating;
    return x.quits(l, p);
  };
  assert.equal(at(32, 60), 0);
  assert.ok(at(37, 70) > at(37, 85));
  assert.ok(at(40, 75) > at(35, 75));
  const signed = Object.values(l.players).filter((q) => q.contract).length;
  x.retirements(l);
  assert.equal(Object.values(l.players).filter((q) => q.contract).length, signed);
});

test("no star is left without a club when camp opens", async () => {
  const x = await load(),
    l = league(x, 6);
  l.phase = "Free agency";
  l.date = "2027-07-01";
  const star = x.roster(l, l.clubs[2].id).sort((a, b) => x.overall(b) - x.overall(a))[0];
  x.release(star);
  for (let i = 0; i < 60 && star.status === "free"; i++) {
    x.clubsShop(l, l.clubs.length);
    l.date = x.addDays(l.date, 1);
  }
  assert.equal(star.status, "club");
});

test("an unsigned player asks for less as the summer goes on", async () => {
  const x = await load(),
    l = league(x);
  l.phase = "Free agency";
  const p = x.roster(l, l.clubs[1].id).sort((a, b) => x.overall(b) - x.overall(a))[0];
  x.release(p);
  const ask = (date) => x.asks({ ...l, date }, p, l.user).salary;
  assert.ok(ask("2027-07-01") > ask("2027-08-01"));
  assert.ok(ask("2027-08-01") > ask("2027-09-10"));
});

test("a club with more players than jersey numbers can still sign someone", async () => {
  const x = await load(),
    l = league(x);
  const ids = Object.values(l.players)
    .filter((p) => p.clubId !== l.user)
    .slice(0, 110);
  ids.forEach((p, i) =>
    Object.assign(p, { clubId: l.user, status: "minors", number: 1 + (i % 98) }),
  );
  const free = Object.values(l.players).find((p) => p.status === "free");
  x.sign(l, free, l.user, { salary: l.config.minimum, years: 1 });
  assert.equal(free.clubId, l.user);
  x.trimClub(l, l.user);
  assert.ok(Object.values(l.players).filter((p) => p.clubId === l.user && p.contract).length < 110);
});
