const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () => ({
  ...Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "office", "records", "season", "storage", "upgrade"].map(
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
  assert.equal(poor.office.trust, 48);
  assert.equal(poor.office.book.in.owner, 5e6);
  assert.equal(x.balance(poor.office.book), 0);
  assert.equal(x.result(poor.office.book), 0, "the owner's money is not a result");
  const rich = review(met, 1e9);
  assert.equal(x.balance(rich.office.book), Math.round(rich.config.cap * x.economy.most));
  assert.deepEqual(rich.office.goals, []);
  assert.equal(rich.office.reviews.length, 1);
});

test("trust sets the staff budget, and hiring above it is refused with the reason", async () => {
  const x = await load(),
    l = league(x);
  const coach = l.staff.find((s) => s.clubId === l.user && s.role === "Head coach");
  coach.clubId = null;
  const next = l.staff.find((s) => !s.clubId && s.role === "Head coach" && s !== coach);
  next.salary = 1e6;
  assert.ok(x.hire(l, next.id).staff.find((s) => s.id === next.id).clubId === l.user);
  next.salary = x.staffBudget(l);
  assert.throws(() => x.hire(l, next.id), /The owner allows/);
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
  assert.equal(l.office.goals.length, 3);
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
    assert.equal(goals.length, 3);
    assert.deepEqual(goals, league(x, seed).office.goals);
    for (const g of goals) {
      assert.doesNotMatch(x.goalText(g), /undefined|NaN/);
      assert.doesNotMatch(x.goalNow(l, g).text, /undefined|NaN/);
    }
  }
});
