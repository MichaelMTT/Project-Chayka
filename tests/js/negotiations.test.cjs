const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "negotiate", "restricted", "storage", "wants", "agenda", "market"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const league = (x, more = {}) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5, ...more });
const regulars = (x, l) =>
  Object.values(l.players).filter((p) => p.contract && !p.contract.entry && x.quality(p) >= 74);
/** July 1, with room for everyone to sign people, and one good free agent */
function summer(x) {
  const l = league(x);
  l.phase = "Free agency";
  l.date = x.seasonDates(l.season).market;
  for (const c of l.clubs)
    for (const p of x.roster(l, c.id)) p.contract.salary = Math.min(p.contract.salary, 2e6);
  for (const p of x.roster(l, l.user).slice(-3)) p.status = "minors";
  const foe = l.clubs.find((c) => c.id !== l.user);
  const p = x.roster(l, foe.id).sort((a, b) => x.quality(b) - x.quality(a))[1];
  Object.assign(p, { status: "free", clubId: null, contract: null, birth: "1998-01-01" });
  return { l, p };
}

test("a player has two or three wants, always the same, and home only with a home club", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 7 }),
    first = {};
  for (const p of regulars(x, l)) {
    const list = x.wantsOf(l, p);
    assert.ok(list.length === 2 || list.length === 3);
    assert.equal(new Set(list.map((w) => w.want)).size, list.length);
    assert.deepEqual(x.wantsOf(l, p), list);
    if (!p.home) assert.ok(!list.some((w) => w.want === "home"));
    first[list[0].want] = (first[list[0].want] ?? 0) + 1;
    assert.ok(x.styles[x.agentOf(p)]);
  }
  for (const w of ["money", "term", "role", "winning", "security"])
    assert.ok(first[w] > 20, `${w} comes first for ${first[w]}`);
});

test("most players would sign for terms at least 10% apart with two clubs", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 7 });
  const apart = regulars(x, l)
    .slice(0, 200)
    .map((p) => {
      const free = { ...p, status: "free", clubId: null, contract: null };
      const pay = l.clubs.map((c) => x.asks(l, free, c.id).salary);
      return Math.max(...pay) / Math.min(...pay);
    });
  const n = apart.filter((v) => v >= 1.1).length;
  assert.ok(n > 100, `${n} of 200`);
});

test("no fixed share of the opening demand signs more than half of 200 players", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 1 });
  const people = regulars(x, l).slice(0, 200);
  assert.equal(people.length, 200);
  for (const share of [0.88, 0.91, 0.94, 0.97]) {
    let signed = 0;
    for (const p of people) {
      const value = x.stance(p, undefined, false).demand * share;
      let talk;
      for (let i = 0; i < 4; i++) {
        const r = x.answer(p, talk, value, false);
        if (r.accept) signed++;
        if (r.accept || r.ended) break;
        ({ talk } = r);
      }
    }
    assert.ok(signed <= 100, `${share}: ${signed} of 200`);
  }
});

test("security makes a clause worth more, and a wrong term costs more with those who care", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 7 });
  const all = regulars(x, l),
    has = (w, not) =>
      all.find((p) => {
        const list = x.wantsOf(l, p);
        return list[0].want === w && !list.some((q) => q.want === not);
      });
  assert.ok(x.leaning(l, has("security", "money")).clause > 2);
  assert.ok(x.leaning(l, has("term")).term > x.leaning(l, has("money", "term")).term * 2);
  const wish = { salary: 5e6, years: 4, lean: { term: 0.05, clause: 2 } };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.006, `${a} and ${b}`);
  near(x.offerWorth(wish, { salary: 5e6, years: 2 }, false), 0.9);
  near(x.offerWorth(wish, { salary: 5e6, years: 4, clause: "NMC" }, false), 1.1);
  // What it would take is worth exactly what was asked for.
  const pay = x.salaryFor(wish, 1, 6, "NTC", false);
  near(x.offerWorth(wish, { salary: pay, years: 6, clause: "NTC" }, false), 1);
});

test("failed negotiations cost morale and money, and an unrestricted player then waits for July 1", async () => {
  const x = await load();
  let l = league(x);
  const p = x.roster(l, l.user).find((q) => !q.contract.entry && x.quality(q) >= 76);
  Object.assign(p, { birth: "1997-01-01", morale: 60 });
  p.contract = { salary: 3e6, years: 1, entry: false };
  const before = x.talksWith(l, p);
  const fail = () => {
    for (let i = 0; i < 9; i++) {
      const r = x.offerContract(l, p.id, { salary: l.config.minimum, years: 1 });
      l = r.league;
      if (r.reply.answer === "reject") return r.reply;
    }
    return assert.fail("negotiations never ended");
  };
  assert.match(fail().text, /cost more/);
  assert.ok(l.players[p.id].morale <= 60 - x.failure.morale);
  l.date = x.addDays(l.date, 15);
  const after = x.talksWith(l, l.players[p.id]);
  assert.ok(after.reserve > before.reserve && after.demand.salary >= before.demand.salary);
  fail();
  assert.equal(l.talks[p.id].until, x.seasonDates(l.season).market);
  assert.ok(x.checkLeague(JSON.parse(JSON.stringify(l))));
});

test("another club bids for a free agent the user talks to, and gets the player at the deadline", async () => {
  const x = await load(),
    { l, p } = summer(x);
  const { ask } = x.talksWith(l, p);
  const low = { salary: Math.round(ask.salary * 0.85), years: ask.years };
  let n = x.offerContract(l, p.id, low).league;
  assert.ok(x.courted(n, n.players[p.id]));
  for (let i = 0; i < 200 && !n.bids?.length; i++) x.clubsShop(n, 8);
  const bid = x.bidFor(n, p.id);
  assert.ok(bid, "nobody bid");
  assert.equal(n.players[p.id].status, "free", "signed without giving the user a chance");
  assert.ok(n.news.some((m) => m.playerId === p.id && /offer$/.test(m.title)));
  assert.ok(x.agenda(n).some((e) => e.date === bid.until && e.about?.id === p.id));
  assert.ok(x.checkLeague(JSON.parse(JSON.stringify(n))));
  // Beating it never takes less than the player would have signed for before.
  const now = x.talksWith(n, n.players[p.id]);
  assert.ok(now.reserve >= x.talksWith(l, p).reserve);
  const won = x.offerContract(n, p.id, now.demand);
  assert.equal(won.reply.answer, "accept");
  assert.equal(won.league.players[p.id].clubId, l.user);
  assert.equal(won.league.bids.length, 0);
  // Without a better offer the player leaves on the day that was named, not before.
  n = structuredClone(n);
  n.date = x.addDays(bid.until, -1);
  x.settleBids(n);
  assert.equal(n.players[p.id].status, "free");
  n.date = bid.until;
  x.settleBids(n);
  assert.equal(n.players[p.id].clubId, bid.clubId);
  assert.equal(n.bids.length, 0);
});

test("nobody asks for or is awarded more than 20% of the cap, and a star is not let go over an award", async () => {
  const x = await load(),
    { l, p } = summer(x);
  for (const k of Object.keys(p.ratings)) p.ratings[k] = 97;
  p.potential = 97;
  const most = x.maxSalary(l);
  assert.equal(x.asks(l, p, l.user).salary, most);
  const { demand } = x.talksWith(l, p);
  assert.ok(demand.salary <= most);
  for (const q of x.roster(l, l.user)) q.contract.salary = l.config.minimum;
  const top = x.offerContract(l, p.id, { salary: most, years: demand.years });
  assert.equal(top.reply.answer, "accept", "the highest salary there is has to be enough");
  const foe = l.clubs.find((c) => c.id !== l.user);
  Object.assign(p, { status: "rights", clubId: foe.id, birth: l.season - 23 + "-01-01" });
  const h = { playerId: p.id, clubId: foe.id, date: l.date, club: most * 0.9, player: most * 1.18 };
  for (let i = 0; i < 20; i++) assert.ok(x.decide(l, h).salary <= most);
  l.hearings = [h];
  x.restrictedDay(l);
  assert.equal(l.players[p.id].clubId, foe.id);
  assert.equal(l.players[p.id].status, "club");
});

test("a career without bids opens, and a damaged one does not", async () => {
  const x = await load(),
    l = league(x);
  assert.ok(x.checkLeague(JSON.parse(JSON.stringify(l))));
  assert.throws(() => x.checkLeague({ ...l, bids: [{ playerId: "nobody" }] }), /offer is damaged/);
});

test("the player says before the offer that would end negotiations, and never keeps talking after it", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 7 });
  let ended = 0,
    insults = 0;
  const own = Object.values(l.players).filter((p) => p.clubId === l.user && p.contract);
  for (const q of own.slice(0, 20))
    for (const share of [0.97, 0.9, 0.8, 0.7]) {
      let n = structuredClone(l);
      n.players[q.id].contract = { salary: 1e6, years: 1, entry: false };
      n.config.minimum = 1;
      for (let i = 0; i < 9; i++) {
        const p = n.players[q.id],
          { demand } = x.talksWith(n, p);
        const offer = { ...demand, salary: demand.salary * share };
        const { ends, mood } = x.talksWith(n, p, offer);
        const r = x.offerContract(n, q.id, offer);
        assert.equal(ends, r.reply.answer === "reject");
        assert.equal(mood === "insult", /insult|too low/.test(r.reply.text));
        assert.equal(mood === "yes", r.reply.answer === "accept");
        ended += Number(ends);
        insults += Number(mood === "insult");
        n = r.league;
        if (r.reply.answer !== "counter") break;
      }
    }
  assert.ok(ended > 20 && insults > 5, `${ended} ended, ${insults} insults`);
});
