// J17: staff weigh an offer, refuse, counter or leave, and the other clubs fire and hire.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "season", "staff", "staffMarket", "subjects"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const league = (x, seed = 3) => x.createLeague({ ...x.defaultConfig(), seed });
/** Free head coaches of one rating */
const coaches = (x, l, rating, n = 200) =>
  Array.from({ length: n }, () => Object.assign(x.makeStaff(l, "Head coach", null), { rating }));
const refused = (x, list, club, place) =>
  list.filter((s) => x.interest(s, club, place) === "Refuses").length / list.length;

test("a bottom-five club is refused by most coaches rated 85 or more, a good club by few", async () => {
  const x = await load(),
    l = league(x);
  for (const place of [27, 29, 31].map((i) => i / 31))
    assert.ok(refused(x, coaches(x, l, 86), l.user, place) > 0.5, `place ${place}`);
  assert.ok(refused(x, coaches(x, l, 86), l.user, 0.1) < 0.05);
  assert.ok(
    refused(x, coaches(x, l, 66), l.user, 1) < 0.35,
    "an average coach comes to a weak club",
  );
});
test("a counter offer is enough, and three poor offers end the talks for a month", async () => {
  const x = await load();
  let l = league(x);
  l.staff = l.staff.filter((s) => s.clubId !== l.user);
  const s = coaches(x, l, 70, 60).find((c) => {
    l.staff.push(c);
    return x.interest(c, l.user, x.placesOf(l).get(l.user)) !== "Refuses";
  });
  const poor = { ...x.asks(s), salary: Math.round(x.asks(s).salary * 0.5) };
  const first = x.approach(l, s.id, poor);
  assert.equal(first.answer.kind, "Counters");
  const deal = x.approach(first.league, s.id, first.answer.terms);
  assert.equal(deal.answer.kind, "Signs");
  assert.equal(deal.league.staff.find((c) => c.id === s.id).clubId, l.user);
  l = first.league;
  l = x.approach(l, s.id, poor).league;
  const third = x.approach(l, s.id, poor);
  assert.equal(third.answer.kind, "Refuses");
  assert.throws(() => x.approach(third.league, s.id, x.asks(s)), /ended the talks/);
  third.league.date = x.addDays(third.league.date, 31);
  assert.equal(x.approach(third.league, s.id, x.asks(s)).answer.kind === "Refuses", false);
});
test("the owner's budget, a filled post and a long contract stand in the way", async () => {
  const x = await load(),
    l = league(x),
    free = l.staff.find((s) => !s.clubId && s.role === "Head coach"),
    mine = l.staff.find((s) => s.clubId === l.user && s.role === "Head coach");
  assert.match(x.hindered(l, free, x.asks(free)), /Release your current head coach/);
  mine.years = 3;
  assert.match(x.hindered(l, mine, x.asks(mine)), /last season/);
  mine.clubId = null;
  assert.match(x.hindered(l, free, { ...x.asks(free), salary: 9e6 }), /The owner allows/);
  const theirs = l.staff.find((s) => s.clubId && s.clubId !== l.user);
  assert.match(x.hindered(l, theirs, x.asks(theirs)), /works for/);
});
test("an extension follows the contract that ends this summer", async () => {
  const x = await load(),
    l = league(x),
    s = l.staff.find((c) => c.clubId === l.user && c.role === "Trainer");
  Object.assign(s, { years: 1, rating: 60 });
  for (const c of l.staff) if (c.clubId === l.user && c !== s) c.salary = 25000;
  const place = x.placesOf(l).get(l.user),
    said = x.answer(s, l.user, x.asks(s), place),
    { league: n } = x.approach(l, s.id, said.terms ?? x.asks(s)),
    t = n.staff.find((c) => c.id === s.id),
    { years } = t;
  assert.equal(years, x.wishes(s) + 1);
  x.staffYears(n);
  assert.equal(t.clubId, l.user);
  assert.equal(t.years, years - 1);
});
test("a coach whose contract ends can be lost to another club, and you are told", async () => {
  const x = await load();
  let lost = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const l = league(x, seed),
      s = l.staff.find((c) => c.clubId === l.user && c.role === "Head coach");
    Object.assign(s, { years: 1, rating: 88 });
    l.phase = "Free agency";
    l.date = `${l.season + 1}-07-01`;
    x.staffYears(l);
    assert.equal(s.clubId, null);
    for (let d = 0; d < 60; d++) {
      l.date = x.addDays(l.date, 1);
      x.staffDay(l, x.makeStaff);
    }
    if (!s.clubId) continue;
    lost++;
    const note = l.news.find((n) => n.title.startsWith(`${s.name} joins`));
    assert.deepEqual(x.subjectOf(l, note), { kind: "page", page: "Front office", tab: "Staff" });
    assert.ok(!x.aroundLeague(note));
  }
  assert.ok(lost >= 3, `${lost} of 6`);
});
test("other clubs change several head coaches a year, fill every post and stay average", async () => {
  const x = await load(),
    l = league(x, 8),
    { user } = l;
  let changes = 0;
  const years = 12;
  for (let y = 0; y < years; y++) {
    const before = new Map(
      l.staff.filter((s) => s.role === "Head coach" && s.clubId).map((s) => [s.clubId, s.id]),
    );
    l.phase = "Regular season";
    for (let d = 0; d < 180; d++) {
      l.date = x.addDays(`${l.season}-10-07`, d);
      x.staffDay(l, x.makeStaff);
    }
    l.phase = "Free agency";
    x.staffYears(l);
    for (let d = 0; d < 70; d++) {
      l.date = x.addDays(`${l.season + 1}-07-01`, d);
      x.staffDay(l, x.makeStaff);
    }
    x.staffCamp(l, x.makeStaff);
    l.season++;
    for (const c of l.clubs) {
      if (c.id === user) continue;
      const own = l.staff.filter((s) => s.clubId === c.id);
      assert.equal(own.length, 7, c.id);
      if (own.find((s) => s.role === "Head coach").id !== before.get(c.id)) changes++;
    }
  }
  const rate = changes / years;
  assert.ok(rate > 5 && rate < 13, `${rate} changes a year`);
  const theirs = l.staff.filter((s) => s.clubId && s.clubId !== user),
    mean = theirs.reduce((n, s) => n + s.rating, 0) / theirs.length;
  assert.ok(Math.abs(mean - x.AVERAGE) < 2, `average ${mean}`);
  assert.ok(l.staff.filter((s) => !s.clubId).length < 60);
});
test("the usual pay is the pay people start with", async () => {
  const x = await load();
  for (const s of league(x).staff) assert.equal(x.wage(s.role, s.rating), s.salary);
});
