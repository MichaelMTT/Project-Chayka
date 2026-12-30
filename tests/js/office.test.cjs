const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () => ({
  ...Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "office", "records", "season", "staffMarket", "storage", "upgrade"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  ),
  ...(await import("../../scripts/quick.mjs")),
});
const league = (x, seed = 4) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} against ${b}`);

test("a season on the books: every pay day once, and the balance is the sum of its lines", async () => {
  const x = await load();
  let l = league(x);
  const { open, playoffs } = x.seasonDates(l.season);
  const wages = Object.values(l.players)
    .filter((p) => p.clubId === l.user && p.contract)
    .reduce((n, p) => n + x.hit(p), 0);
  for (let d = open; d <= x.addDays(playoffs, 5); d = x.addDays(d, 1)) {
    l.date = d;
    x.payDay(l);
  }
  const b = l.office.book;
  near(b.out.players, wages, 2, "salaries");
  near(b.out.operations, l.config.cap * x.economy.operations, 2, "operations");
  assert.equal(b.in.tickets, 0);
  const sum = (r) => Object.values(r).reduce((n, v) => n + v, 0);
  assert.equal(x.balance(b), b.open + sum(b.in) - sum(b.out));
  // What the forecast said on the first day is what was paid.
  const first = x.forecast(league(x));
  near(first.out.players, b.out.players, 2, "forecast");
});

test("only home games of the user's club bring in money, and each one is filed once", async () => {
  const x = await load();
  let l = league(x);
  l = (await x.advance(l, x.quickEngine, "month")).league;
  const played = l.schedule.filter((g) => g.home === l.user && g.result);
  assert.ok(played.length > 1);
  assert.equal(l.office.book.gates, played.length);
  assert.deepEqual(l.office.home.map((h) => h.id).sort(), played.map((g) => g.id).sort());
  const gates = l.office.home.reduce((n, h) => n + h.income, 0);
  assert.equal(gates, l.office.book.in.tickets + l.office.book.in.concessions);
  assert.ok(l.office.home.every((h) => h.crowd <= x.economy.arena));
});

test("a higher price empties seats, and the price has limits", async () => {
  const x = await load(),
    l = league(x);
  const crowds = [0.8, 1, 1.2, 1.4].map((p) => x.gateAt(l, p).crowd);
  assert.deepEqual(
    crowds,
    [...crowds].sort((a, b) => b - a),
  );
  // Neither end of the range is the best answer.
  const income = (p) => x.gateAt(l, p).tickets + x.gateAt(l, p).concessions;
  assert.ok(income(1) > income(0.6));
  assert.ok(income(1) > income(1.6));
  assert.equal(x.setPrice(l, 1.2).office.price, 1.2);
  assert.equal(l.office.price, 1, "the career before is left alone");
  for (const bad of [0.1, 3, NaN]) assert.throws(() => x.setPrice(l, bad), /not allowed/);
});

test("goals move the owner's trust, and debt is paid by the owner", async () => {
  const x = await load();
  const review = (goal, open, champion = "nobody") => {
    const l = league(x);
    l.office.goals = [goal];
    l.office.trust = 50;
    l.office.book.open = open;
    x.reviewSeason(l, champion);
    return l;
  };
  const met = { kind: "young", target: 0, worth: 6 },
    missed = { kind: "young", target: 999, worth: 6 };
  assert.equal(review(met, 1e6).office.trust, 56);
  assert.equal(review(missed, 1e6).office.trust, 44);
  assert.equal(review(met, 1e6, league(x).user).office.trust, 76);
  const poor = review(met, -5e6);
  assert.equal(poor.office.trust, 56);
  assert.equal(poor.office.book.in.owner, 5e6);
  assert.equal(x.balance(poor.office.book), 0);
  assert.equal(x.result(poor.office.book), 0, "the owner's money is not a result");
  const rich = review(met, 1e9);
  assert.equal(x.balance(rich.office.book), Math.round(rich.config.cap * x.economy.most));
  assert.deepEqual(rich.office.goals, []);
  assert.equal(rich.office.reviews.length, 1);
});

test("a club that falls is asked for as much as before, and loses trust", async () => {
  const x = await load();
  // Eight clubs, four in the playoffs.
  const after = (last, now) => {
    const l = league(x),
      others = l.clubs.map((c) => c.id).filter((c) => c !== l.user);
    const order = (at) => [...others.slice(0, at - 1), l.user, ...others.slice(at - 1)];
    if (last)
      l.history = [{ year: l.season - 1, standings: order(last).map((clubId) => ({ clubId })) }];
    // Every club beats those below it, which gives the table in this order.
    const table = order(now);
    l.schedule.forEach((g) => {
      const home = table.indexOf(g.home) < table.indexOf(g.away);
      g.result = { score: home ? [2, 1] : [1, 2], finish: "REG" };
    });
    l.office.trust = 50;
    l.office.book.open = 1e6;
    return l;
  };
  const judged = (l) => {
    l.office.goals = [];
    x.reviewSeason(l, "nobody");
    return l;
  };
  const goal = { kind: "young", target: 0, worth: 6 };
  const trust = (last, now, inPlayoffs = false) => {
    const l = after(last, now);
    l.office.goals = [goal];
    if (inPlayoffs) l.series = [{ clubs: [l.user, "x"], wins: [0, 0], round: 1 }];
    x.reviewSeason(l, "nobody");
    return l.office.trust;
  };
  assert.equal(trust(5, 8), 56 - x.fallCost);
  assert.equal(trust(6, 8), 56, "two places are not a fall");
  assert.equal(trust(8, 5), 56);
  assert.equal(trust(0, 8), 56, "nothing to compare in the first season");
  assert.equal(trust(1, 4, true), 56, "a playoff place is enough");
  assert.match(judged(after(5, 8)).news[0].body, /fell from 5th to 8th/);
  // The weakest lineup of the league, and a better place last season
  const asked = (last) => {
    const l = after(last, 8);
    for (const p of Object.values(l.players))
      if (p.clubId === l.user) for (const k of Object.keys(p.ratings)) p.ratings[k] = 30;
    x.setGoals(l);
    return l.office.goals[0];
  };
  assert.deepEqual(asked(0), { kind: "place", target: 7, worth: 13 });
  assert.equal(asked(8).target, 7);
  assert.equal(asked(6).target, 5);
  assert.equal(asked(2).target, 5, "never a playoff place");
});

test("trust sets the staff budget, and hiring above it is refused with the reason", async () => {
  const x = await load(),
    l = league(x);
  const coach = l.staff.find((s) => s.clubId === l.user && s.role === "Head coach");
  coach.clubId = null;
  const next = l.staff.find((s) => !s.clubId && s.role === "Head coach" && s !== coach);
  const offer = { ...x.asks(next), salary: 1e6 };
  assert.equal(x.hindered(l, next, offer), null);
  offer.salary = x.staffBudget(l);
  assert.throws(() => x.approach(l, next.id, offer), /The owner allows/);
  const low = structuredClone(l);
  low.office.trust = 0;
  assert.ok(x.staffBudget(low) < x.staffBudget(l));
});

test("a career from before opens its books on its next day and gets goals at camp", async () => {
  const x = await load();
  let l = league(x);
  l = (await x.advance(l, x.quickEngine, "month")).league;
  delete l.office;
  assert.equal(x.checkLeague(l), l, "it still opens");
  assert.equal(x.officeOf(l).book.since, l.date);
  assert.equal(l.office, undefined, "looking changes nothing");
  l = (await x.advance(l, x.quickEngine, "week")).league;
  assert.ok(l.office.book.since);
  assert.deepEqual(l.office.goals, []);
  assert.ok(l.office.book.out.players > 0);
  x.newBooks(Object.assign(l, { season: l.season + 1 }));
  assert.ok(l.office.goals.length >= 2);
  assert.equal(l.office.book.since, undefined);
  assert.equal(l.office.book.open, x.balance(l.office.past[0]));
  l.office.book.open = NaN;
  assert.throws(() => x.checkLeague(l), /finances are damaged/);
});

test("every goal can be read, and the same career gets the same ones", async () => {
  const x = await load();
  for (let seed = 1; seed < 9; seed++) {
    const l = league(x, seed),
      { goals } = l.office;
    assert.ok([2, 3].includes(goals.length));
    assert.deepEqual(goals, league(x, seed).office.goals);
    for (const g of goals) {
      assert.doesNotMatch(x.goalText(g), /undefined|NaN/);
      assert.doesNotMatch(x.goalNow(l, g).text, /undefined|NaN/);
    }
  }
});

test("M34: goals for a supplied roster are stable", async () => {
  const x = await load(),
    sample = league(x);
  const teams = sample.clubs.map(({ city, nickname, field, trim, short, division, id }) => ({
    look: { city, nickname, field, trim, short, division },
    players: x.roster(sample, id).map(({ name, number, birth, position, nation, ratings }) => ({
      name,
      number,
      birth,
      position,
      nation,
      ratings,
    })),
  }));
  for (const c of sample.clubs) {
    const l = x.createLeague(sample.config, c.id, teams);
    const goals = structuredClone(l.office.goals);
    x.setGoals(l);
    assert.deepEqual(goals, l.office.goals);
  }
});

test("M34: owner's verdict agrees with wild cards and the actual bracket", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 1 });
  const g = { kind: "playoffs", target: 1, worth: 15 };
  assert.equal(x.goalNow(l, g).met, false);
  const east = l.clubs.filter((c) => c.conference === l.clubs[0].conference);
  const ranked = [...east.slice(0, 6), ...east.slice(8), ...east.slice(6, 8)];
  l.schedule = ranked.flatMap((c, i) =>
    ranked
      .slice(i + 1)
      .map((d) => ({ home: c.id, away: d.id, result: { score: [4, 1], finish: "REG" } })),
  );
  l.user = ranked[5].id;
  assert.equal(x.goalNow(l, g).met, false);
  l.user = ranked[8].id;
  assert.equal(x.goalNow(l, g).met, true);
  l.series = [{ round: 1, clubs: [ranked[0].id, ranked[2].id] }];
  assert.equal(x.goalNow(l, g).met, false);
});

test("M34: youth credit survives birthdays, trades and reload, then resets at camp", async () => {
  const x = await load(),
    l = league(x),
    p = x.roster(l, l.user)[0],
    q = x.roster(l, l.user)[1];
  p.birth = q.birth = "2003-12-01";
  const game = {
    home: l.user,
    away: l.clubs[1].id,
    date: "2026-11-01",
    id: "first",
    result: { score: [2, 0] },
  };
  const played = { [p.id]: { toi: 20 }, [q.id]: { toi: 0 } };
  x.clubGame(l, game, played);
  assert.equal(x.youngGames(l), 1);
  l.date = "2026-12-02";
  x.clubGame(l, { ...game, date: l.date }, played);
  x.clubGame(l, { ...game, series: "s" }, played);
  p.clubId = game.away;
  assert.equal(x.youngGames(x.checkLeague(JSON.parse(JSON.stringify(l)))), 1);
  l.season++;
  x.newBooks(l);
  assert.equal(x.youngGames(l), 0);
});

test("M34: beta.22 keeps existing goals and career scoring, invalid credits fail validation", async () => {
  const x = await load(),
    l = league(x),
    p = x.roster(l, l.user)[0];
  const old = structuredClone(l);
  old.schema = 7;
  delete old.config.officeVersion;
  delete old.office.youthGames;
  old.players[p.id].birth = "2005-01-01";
  old.stats[p.id] = { gp: 14 };
  const n = x.upgrade(old);
  assert.deepEqual(x.upgrade(n), n);
  assert.deepEqual(n.office.goals, l.office.goals);
  assert.equal(x.youngGames(n), 14);
  l.office.youthGames = -1;
  assert.throws(() => x.checkLeague(l));
});

const fullSeason = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 84, seed: 11 });
test("M35: patient rebuilds, contenders and a camp counter with a real cost", async () => {
  const x = await load(),
    l = fullSeason(x),
    c = x.clubOf(l, l.user);
  assert.deepEqual(l.office.owner, fullSeason(x).office.owner);
  assert.ok(l.office.owner);
  c.plan = "Rebuilding";
  delete l.office.mandate;
  for (const p of x.roster(l, l.user)) p.birth = "1997-01-01";
  x.setGoals(l);
  assert.equal(l.office.goals[0].kind, "place");
  assert.ok(l.office.goals[0].target > 4);
  assert.ok(!l.office.goals.some((g) => g.kind === "young"));
  const n = x.checkLeague(JSON.parse(JSON.stringify(x.acceptMandate(l, true))));
  assert.ok(n.office.trust < l.office.trust);
  assert.ok(n.office.goals[1].target < l.office.goals[1].target);
  assert.throws(() => x.acceptMandate(n, true));
  const first = structuredClone(n.office.mandate);
  n.season++;
  x.newBooks(n);
  assert.equal(n.office.mandate.start, first.start);
  assert.equal(n.office.mandate.choice, "Countered");
  assert.deepEqual(n.office.owner, l.office.owner);
  c.plan = "Contending";
  delete l.office.mandate;
  x.setGoals(l);
  assert.ok(["rounds", "playoffs"].includes(l.office.goals[0].kind));
  assert.equal(x.acceptMandate(l, false).office.trust, l.office.trust);
});
test("M35: reviews are unique, give partial credit, never double charge debt and survive a save", async () => {
  const x = await load(),
    l = fullSeason(x);
  const n = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(n.office.owner, l.office.owner);
  for (const stage of ["Game 20", "Midseason", "Trade deadline"]) {
    x.ownerUpdate(l, stage);
    x.ownerUpdate(l, stage);
  }
  assert.equal(l.office.updates.length, 3);
  assert.equal(l.office.trust, 60);
  assert.throws(() => x.acceptMandate(l, true));
  l.office.youthGames = 9;
  l.office.goals = [{ kind: "young", target: 10, worth: 10 }];
  l.office.book.open = -1e6;
  x.reviewSeason(l, "elsewhere");
  assert.ok(l.office.trust > 60 && l.office.trust < 70);
  assert.equal(l.office.updates.length, 4);
  assert.equal(l.office.reviews[0].goals[0].change, l.office.trust - 60);
  const invalid = structuredClone(n);
  invalid.office.owner.patience = -1;
  assert.throws(() => x.checkLeague(invalid));
});
test("M35: beta.25 keeps annual reviews and prices", async () => {
  const x = await load(),
    l = x.createLeague({
      ...x.defaultConfig(),
      clubs: 8,
      playoffClubs: 4,
      games: 84,
      officeVersion: 1,
    });
  l.schema = 8;
  const n = x.checkLeague(x.upgrade(l));
  x.setGoals(n);
  assert.equal(n.office.owner, undefined);
  assert.equal(n.config.officeVersion, 1);
});

test("M35: playing the calendar accepts the default and records the checkpoints", async () => {
  const x = await load();
  let l = fullSeason(x);
  for (let i = 0; i < 9 && l.office.updates.length < 3; i++)
    l = (await x.advance(l, x.quickEngine, "month")).league;
  assert.equal(l.office.mandate.choice, "Accepted");
  assert.deepEqual(
    l.office.updates
      .map((u) => u.stage)
      .reverse()
      .slice(0, 3),
    ["Game 20", "Midseason", "Trade deadline"],
  );
});

test("M36: staff choose different policies, sold seats stay fixed, and the GM can leave prices alone", async () => {
  const x = await load(),
    l = fullSeason(x);
  assert.equal(l.office.sales.mode, "Delegated");
  assert.ok(new Set(l.clubs.map((c) => x.market(l, c.id))).size > 1);
  const low = x.setPolicy(l, "Access"),
    high = x.setPolicy(l, "Premium");
  assert.ok(low.office.price < high.office.price);
  const gate = x.gateAt(low, low.office.price),
    expensive = x.gateAt(high, high.office.price);
  assert.equal(gate.committed, expensive.committed);
  assert.ok(gate.committed > 0);
  assert.ok(gate.crowd >= expensive.crowd);
  const n = (await x.advance(l, x.quickEngine, "month")).league;
  assert.ok(n.office.home.length);
  assert.equal(n.office.sales.mode, "Delegated");
  assert.equal(x.checkLeague(JSON.parse(JSON.stringify(n))).office.sales.sold, l.office.sales.sold);
  const changed = x.setPolicy(n, "Renewals");
  assert.deepEqual(changed.office.home, n.office.home);
  assert.deepEqual(changed.office.book, n.office.book);
  assert.throws(() => x.setPrice(l, 1.1));
  const invalid = structuredClone(n);
  invalid.office.sales.sold = 99999;
  assert.throws(() => x.checkLeague(invalid));
});
test("M36: renewal history changes membership and staff investment is bounded by cash", async () => {
  const x = await load(),
    l = fullSeason(x);
  const cheap = (await x.advance(x.setPolicy(l, "Access"), x.quickEngine, "month")).league,
    high = (await x.advance(x.setPolicy(l, "Premium"), x.quickEngine, "month")).league;
  for (const n of [cheap, high]) {
    assert.ok(n.office.sales.dates > 0);
    n.season++;
    x.newBooks(n);
  }
  assert.ok(cheap.office.sales.sold > high.office.sales.sold);
  const before = x.staffBudget(l),
    cash = x.balance(l.office.book);
  const agreed = x.requestInvestment(l);
  assert.ok(x.staffBudget(agreed) > before);
  assert.equal(agreed.config.cap, l.config.cap);
  assert.equal(x.balance(agreed.office.book), cash);
  assert.throws(() => x.requestInvestment(agreed));
  l.office.book.open = 0;
  assert.throws(() => x.requestInvestment(l));
});
test("M36: beta.27 retains the price slider and the earlier budget", async () => {
  const x = await load(),
    l = fullSeason(x);
  l.schema = 9;
  l.config.officeVersion = 2;
  delete l.office.sales;
  const n = x.checkLeague(x.upgrade(l));
  assert.equal(n.office.sales, undefined);
  assert.equal(x.setPrice(n, 0.8).office.price, 0.8);
});

test("the owner review leaves the next staff budget to Owner after a cap change (#143)", async () => {
  const x = await load();
  const l = league(x, 26);
  x.reviewSeason(l, "nobody");
  const before = x.staffBudget(l);
  l.config.cap += 15000000;
  assert.notEqual(x.staffBudget(l), before);
  assert.match(l.news[0].body, /Trust went from/);
  assert.match(l.news[0].body, /See Owner for the current staff budget/);
});

test("#231 goal weights and partial credit set next season's staff award once", async () => {
  const x = await load();
  const l = fullSeason(x);
  l.phase = "Playoffs";
  const o = l.office;
  const max = Math.floor(l.config.cap * 0.005);
  o.goals = [
    { kind: "young", target: 10, worth: 3 },
    { kind: "playoffs", target: 1, worth: 1 },
  ];
  o.book.gates = 1;
  o.book.crowd = 0;
  o.youthGames = 0;
  assert.equal(x.staffReward(l).amount, 0);
  o.youthGames = 5;
  l.series = [{ round: 1, clubs: [l.user, l.clubs[1].id], wins: [0, 0] }];
  const partial = x.staffReward(l);
  assert.deepEqual(partial.contributions, [(max * 3) / 8, max / 4]);
  assert.equal(partial.amount, (max * 5) / 8);
  o.youthGames = 10;
  assert.equal(x.staffReward(l).amount, max);
  o.book.open = 400000;
  assert.equal(x.staffReward(l).amount, max);
  o.book.open = -10;
  assert.equal(x.staffReward(l).amount, max);
  o.book.open = 20000000;
  o.youthGames = 5;
  x.ownerUpdate(l, "Midseason");
  assert.equal(x.earnedStaff(l), 0);
  x.reviewSeason(l, l.user);
  assert.deepEqual(o.reviews[0].staffReward, partial);
  assert.equal(x.earnedStaff(l), 0);
  const n = x.checkLeague(JSON.parse(JSON.stringify(l)));
  const before = JSON.stringify(n);
  x.reviewSeason(n, n.user);
  assert.equal(JSON.stringify(n), before);
  n.season++;
  x.newBooks(n);
  assert.equal(x.earnedStaff(n), partial.amount);
  const legacy = structuredClone(n);
  delete legacy.office.reviews[0].staffReward;
  assert.equal(x.staffBudget(n) - x.staffBudget(x.checkLeague(legacy)), partial.amount);
  n.config.cap = 50000000;
  assert.equal(x.earnedStaff(n), partial.amount);
  assert.equal(x.usableStaff(n), 250000);
  n.season++;
  x.newBooks(n);
  assert.equal(x.earnedStaff(n), 0);
  assert.equal(x.staffReward(league(x)), undefined);
});

test("#231 the earned limit funds a real staff offer independently of the player cap and request", async () => {
  const x = await load();
  const { payroll } = await import(f + "market.mts");
  const l = fullSeason(x);
  l.office.goals = [{ kind: "young", target: 10, worth: 7 }];
  l.office.youthGames = 10;
  x.reviewSeason(l, "other");
  l.season++;
  x.newBooks(l);
  const budget = x.staffBudget(l),
    award = x.earnedStaff(l),
    cap = payroll(l, l.user);
  assert.ok(award > 0);
  const member = l.staff.find((s) => s.clubId === l.user && s.role === "Head coach");
  member.years = 1;
  const terms = { role: member.role, years: 3, salary: budget - cap.staff + member.salary };
  assert.match(x.hindered(l, member, { ...terms, salary: terms.salary + 1 }), /owner allows/);
  const old = structuredClone(l);
  delete old.office.reviews[0].staffReward;
  assert.match(
    x.hindered(
      old,
      old.staff.find((s) => s.id === member.id),
      terms,
    ),
    /owner allows/,
  );
  const cash = x.balance(l.office.book);
  const signed = x.approach(l, member.id, terms);
  assert.equal(signed.answer.kind, "Signs");
  const after = payroll(signed.league, l.user);
  assert.equal(after.staff, budget);
  assert.equal(after.space, cap.space);
  assert.equal(x.balance(signed.league.office.book), cash);
  signed.league.office.book.open = 0;
  assert.equal(x.staffBudget(signed.league), budget);
  signed.league.season++;
  signed.league.office.trust = 0;
  x.newBooks(signed.league);
  assert.equal(x.earnedStaff(signed.league), 0);
  assert.ok(x.staffBudget(signed.league) >= budget);
  const requested = x.requestInvestment(l);
  assert.equal(x.staffBudget(requested), budget + x.investment(l).amount);
  assert.equal(x.earnedStaff(requested), award);
  assert.throws(() => x.requestInvestment(requested));
  l.office.book.open = 4 * award;
  assert.throws(() => x.requestInvestment(l), /reserve/);
});

test("#231 ticket policy stays optional through reload and camp", async () => {
  const x = await load();
  for (const commissioner of [false, true]) {
    const l = fullSeason(x);
    l.config.commissioner = commissioner;
    for (const mode of x.policies) {
      const n = x.checkLeague(JSON.parse(JSON.stringify(x.setPolicy(l, mode))));
      n.season++;
      x.newBooks(n);
      assert.equal(n.office.sales.mode, mode);
      const delegated = x.setPolicy(n, "Delegated");
      assert.equal(delegated.office.sales.mode, "Delegated");
      assert.equal(
        delegated.office.price,
        x.setPolicy(n, x.policyFor(n, "Delegated")).office.price,
      );
      assert.throws(() => x.setPrice(n, 1), /policy/);
    }
  }
});

test("#231 legacy financial targets retire on load, preserving hockey goals and paid reviews", async () => {
  const x = await load();
  const l = fullSeason(x),
    o = l.office;
  o.owner.priority = "Attendance";
  const hockey = { kind: "young", target: 10, worth: 6 };
  o.goals = [
    hockey,
    { kind: "result", target: 1e6, worth: 9 },
    { kind: "crowd", target: 0.87, worth: 10 },
  ];
  o.mandate.choice = "Countered";
  o.updates = [{ season: l.season, stage: "Game 20", text: "Fill seats" }];
  o.reviews = [
    {
      season: l.season - 1,
      goals: [],
      trust: 50,
      champion: false,
      staffReward: { amount: 250000, contributions: [250000] },
    },
  ];
  const n = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(n.office.goals, [hockey]);
  assert.equal(n.office.updates.length, 1);
  assert.doesNotMatch(n.office.updates[0].text, /seats/);
  assert.equal(n.office.trust, o.trust + o.mandate.cost);
  assert.notEqual(n.office.owner.priority, "Attendance");
  assert.equal(x.earnedStaff(n), 250000);
  assert.deepEqual(x.checkLeague(structuredClone(n)), n);
  n.office.youthGames = 10;
  const broke = structuredClone(n);
  broke.office.book.open = -500000;
  broke.office.book.crowd = 0;
  for (const club of [broke, n]) {
    x.reviewSeason(club, "other");
    assert.equal(club.office.reviews[0].staffReward.amount, Math.floor(n.config.cap * 0.005));
  }
  assert.equal(broke.office.trust, n.office.trust);
  broke.season++;
  x.newBooks(broke);
  assert.equal(x.usableStaff(broke), 0);
  assert.ok(x.earnedStaff(broke) > 0);
  broke.office.book.open = 400000;
  assert.equal(x.usableStaff(broke), 100000);
});

test("#231 hockey goals follow club direction, previous scoring and schedule length", async () => {
  const x = await load();
  for (const plan of ["Rebuilding", "Building", "Contending"]) {
    const l = fullSeason(x),
      o = l.office;
    o.mandate.plan = plan;
    for (const priority of ["Development", "Results"]) {
      o.owner.priority = priority;
      for (const kind of ["offence", "defence", "wins"]) {
        l.history = [
          {
            standings: l.clubs.map((c) => ({
              clubId: c.id,
              gp: 84,
              gf: c.id === l.user && kind === "offence" ? 180 : 252,
              ga: c.id === l.user && kind === "defence" ? 310 : 252,
            })),
          },
        ];
        x.setGoals(l);
        assert.equal(o.goals[1].kind, kind);
        if (plan === "Rebuilding") assert.equal(o.goals[0].kind, "place");
        if (plan === "Contending") assert.ok(["playoffs", "rounds"].includes(o.goals[0].kind));
        assert.ok(!o.goals.some((g) => ["crowd", "result"].includes(g.kind)));
        assert.equal(x.goalNow(l, o.goals[1]).met, false);
        const lower = x.counterGoal(l);
        assert.ok(
          kind === "defence" ? lower.target > o.goals[1].target : lower.target < o.goals[1].target,
        );
        const goals = structuredClone(o.goals);
        o.book.open = -1e7;
        o.interest = 0;
        o.owner.spending = 1;
        x.setGoals(l);
        assert.deepEqual(o.goals, goals);
      }
    }
  }
  const s = league(x);
  assert.equal(s.office.goals[1].kind, "wins");
  assert.ok(s.office.goals[1].target <= Math.ceil(s.config.games * 0.55));
});

test("#231 meaningful youth ice time excludes cameos and playoffs and adjusts for injuries", async () => {
  const x = await load(),
    l = fullSeason(x);
  const players = x.roster(l, l.user);
  for (const p of [...players, ...x.roster(l, l.user, "minors")]) p.birth = "1997-01-01";
  x.setGoals(l);
  assert.ok(!l.office.goals.some((g) => g.kind === "usage"));
  const p = players
    .filter((p) => p.position === "C")
    .sort((a, b) => x.quality(b) - x.quality(a))[0];
  p.birth = "2006-01-01";
  x.setGoals(l);
  const goal = l.office.goals.find((g) => g.kind === "usage");
  assert.deepEqual(goal.cohort, [p.id]);
  const game = {
    home: l.user,
    away: l.clubs[1].id,
    date: l.date,
    id: "g",
    result: { score: [1, 0] },
  };
  x.clubGame(l, game, { [p.id]: { toi: 959 } });
  x.clubGame(l, { ...game, series: "s" }, { [p.id]: { toi: 1000 } });
  assert.equal(goal.used, 0);
  x.clubGame(l, game, { [p.id]: { toi: 960 } });
  assert.equal(goal.used, 1);
  x.watchUsage(l, game, { [p.id]: { toi: 899 } }, true);
  assert.equal(goal.used, 1);
  x.watchUsage(l, game, { [p.id]: { toi: 900 } }, true);
  assert.equal(goal.used, 2);
  assert.equal(goal.farmUsed, 1);
  p.injury = { until: x.addDays(l.date, 30), description: "Knee" };
  for (let i = 0; i < 10; i++) x.clubGame(l, game, {});
  assert.equal(goal.missed, 10);
  assert.match(x.goalNow(l, goal).text, /injury relief/);
  assert.equal(
    x.checkLeague(JSON.parse(JSON.stringify(l))).office.goals.find((g) => g.kind === "usage").used,
    2,
  );
});

test("#231 all injured opportunities waive a youth target without free trust or penalty", async () => {
  const x = await load(),
    l = fullSeason(x);
  const g = {
    kind: "usage",
    cohort: ["p1"],
    used: 0,
    missed: l.config.games,
    target: 34,
    worth: 8,
  };
  l.office.goals = [g];
  assert.match(x.goalNow(l, g).text, /Waived/);
  assert.equal(x.reviewChange(l, g), 0);
  assert.equal(x.staffReward(l), undefined);
  const trust = l.office.trust;
  x.reviewSeason(l, "elsewhere");
  assert.equal(l.office.trust, trust);
});

test("#231 opening Finances is optional and ticket policy cannot change hockey results or awards", async () => {
  const x = await load();
  const original = fullSeason(x);
  const run = async (l) => {
    x.setGoals(l);
    const initial = structuredClone(l.office.goals);
    for (let i = 0; i < 32 && !l.office.reviews.length; i++) {
      l = (await x.advance(l, x.quickEngine, "month")).league;
      if (x.blocker(l)) l = x.assistantRoster(l);
    }
    assert.equal(l.office.reviews.length, 1);
    const review = l.office.reviews[0];
    assert.ok(review.goals.find((g) => g.kind === "usage").farmUsed > 0);
    return { initial, review, cash: x.balance(l.office.book), rng: l.rng };
  };
  const a = await run(original);
  const b = await run(
    x.setPolicy(
      fullSeason(x),
      x.policyFor(original, "Delegated") === "Premium" ? "Access" : "Premium",
    ),
  );
  assert.notEqual(a.cash, b.cash);
  assert.deepEqual(a.initial, b.initial);
  assert.deepEqual(a.review, b.review);
  assert.equal(a.rng, b.rng);
});

test("#231 a genuine centre gap needs actual deployment, with a veteran option", async () => {
  const x = await load(),
    l = fullSeason(x);
  const skaters = x
    .roster(l, l.user)
    .filter((p) => p.position !== "G" && !p.position.endsWith("D"));
  for (const [i, p] of skaters.entries()) {
    p.position = i < 3 ? "C" : "LW";
    delete p.alternate;
  }
  const reserves = x.roster(l, l.user, "minors").filter((p) => p.position !== "G");
  for (const p of reserves) p.birth = "2006-01-01";
  x.setGoals(l);
  assert.ok(!l.office.goals.some((g) => g.kind === "centres"));
  const spare = reserves[0];
  spare.birth = "1998-01-01";
  spare.position = "C";
  x.setGoals(l);
  const goal = l.office.goals.find((g) => g.kind === "centres");
  assert.ok(goal);
  const g = { home: l.user, away: l.clubs[1].id, date: l.date, id: "g", result: { score: [2, 1] } };
  const ice = Object.fromEntries(skaters.slice(0, 4).map((p) => [p.id, { toi: 720 }]));
  x.clubGame(l, g, ice);
  assert.equal(goal.used, 0);
  skaters[3].alternate = "C";
  ice[skaters[3].id].toi = 599;
  x.clubGame(l, g, ice);
  assert.equal(goal.used, 0);
  ice[skaters[3].id].toi = 600;
  x.clubGame(l, g, ice);
  x.clubGame(l, { ...g, series: "s" }, ice);
  assert.equal(goal.used, 1);
  x.setGoals(l);
  assert.ok(!l.office.goals.some((g) => g.kind === "centres"));
});
