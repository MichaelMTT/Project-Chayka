// Regression tests for the reported roster, payroll, clause, contract and line bugs (BL-003 to BL-015).
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "clauses",
        "clubs",
        "core",
        "create",
        "lines",
        "market",
        "negotiate",
        "season",
        "storage",
      ].map((n) => import(f + n + ".mts")),
    )),
  );
const make = (x, seed = 3) => {
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed,
  });
  for (const p of Object.values(l.players)) if (p.contract) delete p.contract.clause;
  return l;
};
const foeOf = (l) => l.clubs.find((c) => c.id !== l.user).id;
const deal = (l, a, b, more) => ({
  id: "t",
  date: l.date,
  clubs: [l.user, foeOf(l)],
  players: [a, b],
  picks: [[], []],
  ...more,
});
const skaters = (x, l, id) =>
  x
    .roster(l, id)
    .filter((p) => p.position !== "G")
    .sort((a, b) => x.overall(b) - x.overall(a));
const goalies = (x, l, id, status) => x.roster(l, id, status).filter((p) => p.position === "G");
const same = (l, before) => assert.equal(JSON.stringify(l), before, "the career was changed");

test("BL-011 a trade preview shows the payroll every other page shows, before and after", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l);
  const [a, b] = [skaters(x, l, l.user)[2], skaters(x, l, foe)[2]];
  const hurt = skaters(x, l, l.user)[4],
    farm = x.roster(l, l.user, "minors")[0];
  hurt.injury = { description: "Knee", until: x.addDays(l.date, 90) };
  farm.contract.salary = 3_000_000;
  for (const d of [
    deal(l, [a.id], [b.id], { retain: { [a.id]: 0.5 } }),
    deal(l, [hurt.id], [b.id]),
    deal(l, [farm.id], []),
  ]) {
    const v = x.judge(l, d),
      n = structuredClone(l);
    x.swap(n, d);
    d.clubs.forEach((id, i) => {
      assert.deepEqual(v.caps[i].before, x.payroll(l, id));
      assert.deepEqual(v.caps[i].after, x.payroll(n, id));
    });
  }
});

test("BL-011 injured players give no phantom roster spot or cap space in a trade", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l);
  const hurt = skaters(x, l, l.user)[0];
  hurt.injury = { description: "Knee", until: x.addDays(l.date, 90) };
  const count = x.payroll(l, l.user).count;
  // Someone on injured reserve holds no spot, so sending them away frees none.
  const v = x.judge(l, deal(l, [hurt.id], [skaters(x, l, foe)[5].id]));
  assert.equal(v.caps[0].after.count, count + 1);
  // The relief for a long injury goes with the player.
  assert.equal(v.caps[0].after.relief, 0);
  assert.ok(v.caps[0].before.relief > 0);
});

test("BL-011 a trade that breaks the cap names the club and the amount and changes nothing", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l);
  const star = skaters(x, l, foe)[0],
    small = skaters(x, l, l.user).at(-1);
  l.config.cap = Math.ceil(x.payroll(l, l.user).used) + 1000;
  star.contract.salary = 12_000_000;
  const d = deal(l, [small.id], [star.id]),
    before = JSON.stringify(l),
    v = x.judge(l, d);
  assert.match(v.problems.join(" "), /over the cap\. Payroll goes from \$[\d.]+M to \$[\d.]+M/);
  assert.throws(() => x.trade(l, d), /over the cap/);
  same(l, before);
  // A club already over the cap may still make a trade that brings the payroll down.
  l.config.cap -= 5_000_000;
  const shed = deal(l, [skaters(x, l, l.user)[0].id], [skaters(x, l, foe).at(-1).id]);
  const own = x.clubOf(l, l.user).short + " would be";
  assert.ok(!x.judge(l, shed).problems.some((p) => p.startsWith(own)));
});

test("BL-012 with three goalies one can be traded, with two the recall is part of the trade", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l);
  const back = skaters(x, l, foe).at(-1).id;
  const [starter] = goalies(x, l, l.user),
    third = goalies(x, l, l.user, "minors")[0];
  const d = deal(l, [starter.id], [back]);
  let v = x.judge(l, d);
  assert.match(v.problems.join(" "), /fewer than two goalies ready to play: 1 on the roster/);
  const fix = v.fixes.find((q) => q.to === "club");
  assert.ok(fix, "no recall was suggested");
  const legal = { ...d, moves: { [fix.id]: "club" } };
  v = x.judge(l, legal);
  assert.ok(!v.problems.some((p) => /goalie/.test(p)), v.problems.join(" "));
  const n = structuredClone(l);
  x.swap(n, legal);
  assert.equal(goalies(x, n, l.user).length, 2);
  assert.equal(n.players[fix.id].status, "club");
  // Three on the roster need no recall.
  l.players[third.id].status = "club";
  assert.ok(!x.judge(l, d).problems.some((p) => /goalie/.test(p)));
  // Three where one is hurt leave one who can play.
  goalies(x, l, l.user).find((p) => p !== starter).injury = {
    description: "Groin",
    until: x.addDays(l.date, 20),
  };
  assert.match(x.judge(l, d).problems.join(" "), /goalies ready to play/);
});

test("BL-012 the other club calls up its own goalie and stays under the roster limit", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l);
  const theirs = goalies(x, l, foe)[1],
    mine = skaters(x, l, l.user).slice(5, 8);
  const d = deal(
    l,
    mine.map((p) => p.id),
    [theirs.id],
  );
  const v = x.judge(l, d);
  assert.ok(
    v.auto.some((m) => m.to === "club"),
    "no recall",
  );
  assert.ok(!v.problems.some((p) => p.startsWith(x.clubOf(l, foe).short)), v.problems.join(" "));
  const n = structuredClone(l);
  x.swap(n, d);
  assert.ok(goalies(x, n, foe).length >= 2);
  assert.ok(x.payroll(n, foe).count <= l.config.roster);
  assert.ok(x.repairLines(n, x.clubOf(n, foe)).lines);
});

test("a trade over the roster limit offers a player to send down in the same move", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l);
  const up = x.roster(l, l.user, "minors").filter((p) => p.position !== "G");
  while (x.payroll(l, l.user).count < l.config.roster) up.shift() && (up[0].status = "club");
  l.config.cap *= 2;
  const d = deal(
    l,
    [skaters(x, l, l.user)[3].id],
    skaters(x, l, foe)
      .slice(8, 10)
      .map((p) => p.id),
  );
  const v = x.judge(l, d);
  assert.match(v.problems.join(" "), /24 players\. The limit is 23, so 1 must go down/);
  const fix = v.fixes.find((q) => q.to === "minors");
  const legal = { ...d, moves: { [fix.id]: "minors" } };
  assert.ok(!x.judge(l, legal).problems.length, x.judge(l, legal).problems.join(" "));
  const n = structuredClone(l);
  x.swap(n, legal);
  assert.equal(x.payroll(n, l.user).count, 23);
  assert.match(
    x.judge(l, { ...d, moves: { [skaters(x, l, foe)[0].id]: "minors" } }).problems.join(" "),
    /not yours to move/,
  );
});

const expiring = (x, l) => {
  const p = skaters(x, l, l.user).find((q) => !q.contract.entry && x.ageOf(l, q) >= 27);
  p.contract.years = 1;
  p.morale = 60;
  return p;
};
test("BL-003 talks go several rounds, the price moves, and a lower offer is still heard", async () => {
  const x = await load(),
    l = make(x),
    p = expiring(x, l);
  const first = x.talksWith(l, p);
  const say = (league, share, years = first.ask.years) =>
    x.offerContract(league, p.id, {
      salary: Math.round((first.ask.salary * share) / 25000) * 25000,
      years,
    });
  const one = say(l, 0.8);
  assert.equal(one.reply.answer, "counter");
  const price = one.reply.options[0].salary;
  assert.ok(price < first.demand.salary, "the counteroffer did not move");
  assert.ok(price > first.ask.salary * 0.8);
  // An offer under the counteroffer is answered, not refused, and a better one moves the price again.
  const two = say(one.league, 0.86);
  assert.notEqual(two.reply.answer, "reject");
  const now = two.reply.options?.[0].salary ?? 0;
  assert.ok(two.reply.answer === "accept" || now < price);
  // The same offer again moves nothing.
  const stuck = say(one.league, 0.8);
  assert.equal(stuck.reply.options[0].salary, price);
  // Terms the player names are always accepted.
  const done = x.offerContract(two.league, p.id, two.reply.options[0]);
  assert.equal(done.reply.answer, "accept");
});

test("BL-003 term and clauses trade against salary", async () => {
  const x = await load(),
    l = make(x),
    p = expiring(x, l);
  const years = x.asks(l, p, l.user).years > 4 ? 2 : 7;
  const { reply } = x.offerContract(l, p.id, {
    salary: Math.round(x.asks(l, p, l.user).salary * 0.8),
    years,
    clause: "NMC",
  });
  assert.equal(reply.options.length, 2);
  assert.equal(reply.options[1].years, years);
  assert.equal(reply.options[1].clause, "NMC");
  const ask = x.asks(l, p, l.user);
  const free = x.offerWorth(ask, { salary: 5e6, years: 3 }, false);
  assert.ok(x.offerWorth(ask, { salary: 5e6, years: 3, clause: "NTC" }, false) > free);
});

test("BL-003 repeated lowball offers raise the price and end talks", async () => {
  const x = await load();
  let l = make(x);
  const p = expiring(x, l),
    start = x.talksWith(l, p).reserve;
  let last;
  for (let i = 0; i < 6; i++) {
    last = x.offerContract(l, p.id, { salary: l.config.minimum, years: 1 });
    l = last.league;
    if (last.reply.answer === "reject") break;
    assert.equal(last.reply.answer, "counter");
  }
  assert.equal(last.reply.answer, "reject");
  assert.ok(x.talksWith(l, l.players[p.id]).reserve > start);
  assert.ok(l.players[p.id].morale < 60);
  assert.throws(() => x.offerContract(l, p.id, { salary: 5e6, years: 3 }), /Talks are off/);
  l.date = x.addDays(l.date, 15);
  assert.equal(x.canTalk(l, l.players[p.id], l.user), null);
});

test("an extension starts when the running deal ends and leaves this season's cap alone", async () => {
  const x = await load(),
    l = make(x),
    p = expiring(x, l),
    before = x.payroll(l, l.user).used;
  const t = x.talksWith(l, p).demand;
  const { league: n, reply } = x.offerContract(l, p.id, { ...t, clause: "NTC" });
  assert.equal(reply.answer, "accept");
  const q = n.players[p.id];
  assert.equal(x.payroll(n, l.user).used, before);
  assert.equal(q.contract.next.salary, t.salary);
  assert.equal(q.contract.next.clause.from, l.season + 1);
  assert.match(x.canTalk(n, q, l.user), /already signed/);
  assert.equal(x.committed(n, l.user, 1) - x.committed(l, l.user, 1), t.salary);
  assert.equal(x.endsIn(n, q), l.season + 1 + t.years);
});

test("BL-004 salaries can be typed or pasted in any usual form", async () => {
  const { parseMoney, dollars } = await load();
  for (const [text, v] of [
    ["$775,000", 775000],
    ["1000000", 1e6],
    [" $2.5M ", 2.5e6],
    ["2,500,000", 2.5e6],
    ["850k", 850000],
    ["$8 500 000", 8.5e6],
    ["4.1 million", 4.1e6],
    ["$1,234,567.49", 1234567],
  ])
    assert.equal(parseMoney(text), v, text);
  for (const text of ["", "abc", "1,23", "5 5", "-3", "2.5.1", "1e6"])
    assert.equal(parseMoney(text), null, text);
  assert.equal(dollars(8500000), "$8,500,000");
});

test("BL-007 a waiver is for one move, can be refused, and leaves the clause in place", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l),
    p = skaters(x, l, l.user)[1];
  p.contract.clause = { kind: "NMC" };
  const other = l.clubs.find((c) => ![l.user, foe].includes(c.id)).id;
  const d = deal(l, [p.id], [skaters(x, l, foe)[1].id]);
  const v = x.judge(l, d);
  assert.match(v.problems.join(" "), /no-movement clause and has not agreed/);
  assert.deepEqual(
    v.fixes.filter((q) => q.kind === "waive").map((q) => [q.id, q.to]),
    [[p.id, foe]],
  );
  x.clubOf(l, foe).plan = "Contending";
  x.clubOf(l, l.user).plan = "Rebuilding";
  p.morale = 20;
  const yes = x.askToWaive(l, p.id, foe);
  assert.equal(yes.answer.yes, true);
  assert.equal(x.clauseStops(yes.league, yes.league.players[p.id], foe), null);
  assert.equal(x.clauseStops(yes.league, yes.league.players[p.id], other), "blocked");
  assert.deepEqual(yes.league.players[p.id].contract.clause, { kind: "NMC" });
  const n = structuredClone(yes.league);
  x.swap(n, d);
  assert.deepEqual(n.players[p.id].contract.clause, { kind: "NMC" });
  assert.equal(n.waives.length, 0);
  // Consent runs out.
  const late = { ...yes.league, date: x.addDays(l.date, 15) };
  assert.equal(x.clauseStops(late, late.players[p.id], foe), "blocked");
  x.clubOf(l, foe).plan = "Rebuilding";
  x.clubOf(l, l.user).plan = "Contending";
  p.morale = 95;
  const no = x.askToWaive(l, p.id, foe);
  assert.equal(no.answer.yes, false);
  assert.ok(no.league.players[p.id].morale < 95);
  assert.throws(() => x.askToWaive(no.league, p.id, foe), /already said no/);
  assert.throws(() => x.sendDown(l, p.id), /no-movement clause/);
});

test("BL-010 a modified clause blocks the clubs on its list, and an unknown list stays unknown", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l),
    p = skaters(x, l, l.user)[1];
  const other = l.clubs.find((c) => ![l.user, foe].includes(c.id)).id;
  p.contract.clause = { kind: "M-NTC", clubs: [foe] };
  assert.equal(x.clauseStops(l, p, foe), "listed");
  assert.equal(x.clauseStops(l, p, other), null);
  // What a roster file may give: a size, and no clubs.
  p.contract.clause = { kind: "M-NTC", size: 14 };
  for (const id of [foe, other]) assert.equal(x.clauseStops(l, p, id), "unknown");
  assert.match(x.clauseText(l, p), /blocks 14 clubs that are not recorded/);
  assert.match(
    x.judge(l, deal(l, [p.id], [])).problems.join(" "),
    /can block are not recorded, so the player has to agree/,
  );
  // New lists each summer never fill in one that was not recorded.
  x.newLists(l);
  assert.equal(p.contract.clause.clubs, undefined);
  const list = x.noGoList(l, p);
  assert.ok(list.length >= 2 && !list.includes(l.user));
  assert.deepEqual(list, x.noGoList(l, p));
});

test("BL-015 a commissioner can change or remove a clause and it survives a save", async () => {
  const x = await load(),
    l = make(x),
    p = skaters(x, l, l.user)[1];
  p.contract.clause = { kind: "M-NTC", size: 14 };
  assert.throws(() => x.editClause(l, p.id, null), /commissioner/);
  l.config.commissioner = true;
  const foe = foeOf(l);
  assert.throws(() => x.editClause(l, p.id, { kind: "NTC", clubs: [foe] }), /Only a modified/);
  assert.throws(
    () => x.editClause(l, p.id, { kind: "M-NTC", clubs: [l.user] }),
    /cannot be blocked/,
  );
  const trip = (n) => x.checkLeague(JSON.parse(JSON.stringify(n))).players[p.id].contract;
  assert.deepEqual(trip(x.editClause(l, p.id, { kind: "M-NTC", clubs: [foe, foe] })).clause, {
    kind: "M-NTC",
    clubs: [foe],
  });
  assert.equal("clause" in trip(x.editClause(l, p.id, null)), false);
});

test("a clause signed early waits until the player is old enough for one", async () => {
  const x = await load(),
    l = make(x),
    p = skaters(x, l, l.user)[0];
  p.birth = `${l.season - 24}-01-01`;
  p.contract.clause = x.makeClause(l, p, "NTC");
  assert.equal(x.activeClause(l, p), null);
  assert.equal(p.contract.clause.from, l.season + 3);
  l.season += 3;
  assert.ok(x.activeClause(l, p));
});

test("BL-009 unsigned rights are traded once, keep their owner's deadline and are priced", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l);
  const p = x.roster(l, foe, "minors").find((q) => q.position !== "G");
  // Never under contract
  delete p.firstDeal;
  Object.assign(p, {
    status: "rights",
    contract: null,
    career: [],
    growth: [],
    birth: `${l.season - 19}-01-10`,
    drafted: { year: l.season, round: 1, overall: 5, clubId: foe },
  });
  p.potential = 88;
  assert.ok(x.playerValue(l, p, l.user) > 0);
  const until = x.rightsUntil(l, p);
  assert.equal(until, `${l.season + 3}-09-20`);
  assert.match(x.dealText(l, p), /Unsigned, rights until/);
  const d = deal(l, [skaters(x, l, l.user)[1].id], [p.id]);
  const total = Object.keys(l.players).length,
    n = structuredClone(l);
  assert.deepEqual(x.judge(l, d).problems, []);
  x.swap(n, d);
  assert.equal(Object.keys(n.players).length, total);
  assert.equal(n.players[p.id].clubId, l.user);
  assert.equal(n.players[p.id].status, "rights");
  assert.equal(x.rightsUntil(n, n.players[p.id]), until);
  assert.throws(() => x.trade(n, d, false), /no longer with/);
});

test("BL-013 every deal is described with term, end, status, clause and kept salary", async () => {
  const x = await load(),
    l = make(x),
    foe = foeOf(l),
    p = skaters(x, l, foe)[0];
  p.birth = `${l.season - 30}-01-01`;
  Object.assign(p.contract, {
    salary: 8_000_000,
    years: 3,
    entry: false,
    clause: { kind: "M-NTC", clubs: [l.user] },
    retained: [{ clubId: l.user, amount: 2_000_000, years: 3 }],
  });
  const text = x.dealText(l, p);
  for (const part of [
    "$6.00M × 3 years",
    `ends ${l.season + 3}, unrestricted`,
    "modified no-trade clause, blocks 1 club",
    "pay $2.00M",
  ])
    assert.ok(text.includes(part), `${text} | ${part}`);
});

test("BL-014 the trade block lists players with a reason, and the user's own block is private to him", async () => {
  const x = await load(),
    l = make(x);
  const p = skaters(x, l, foeOf(l))[0];
  p.request = { date: l.date, reason: "Wants a bigger role" };
  const row = x.tradeBlock(l).find((r) => r.p.id === p.id);
  assert.equal(row.reason, "Asked for a trade");
  assert.ok(x.tradeBlock(l).every((r) => r.p.clubId !== l.user && r.reason));
  const own = skaters(x, l, l.user)[0].id;
  const on = x.toggleBlock(l, own);
  assert.deepEqual(on.block, [own]);
  assert.deepEqual(x.toggleBlock(on, own).block, []);
  assert.throws(() => x.toggleBlock(l, p.id), /not yours/);
});

test("BL-008 any legal line change saves, and a refused one names the player, spot and remedy", async () => {
  const x = await load();
  for (const seed of [3, 4, 5]) {
    const l = make(x, seed),
      { lines } = x.clubOf(l, l.user);
    const flip = (edit) => {
      const n = structuredClone(lines);
      edit(n);
      return n;
    };
    const swap = (a, i, b, k) => ([a[i], b[k]] = [b[k], a[i]]);
    const legal = [
      ...[0, 1, 2].flatMap((u) =>
        [0, 1, 2].map((s) => flip((n) => swap(n.forwards[u], s, n.forwards[u + 1], s))),
      ),
      flip((n) => swap(n.forwards[0], 0, n.forwards[0], 2)),
      flip((n) => swap(n.defence[0], 0, n.defence[2], 1)),
      flip((n) => swap(n.forwards[3], 0, n.defence[2], 0)),
      flip((n) => n.goalies.reverse()),
      flip((n) => n.powerPlay.reverse()),
      flip((n) => n.penaltyKill.reverse()),
    ];
    for (const next of legal) {
      const n = x.checkLeague(JSON.parse(JSON.stringify(x.setLines(l, next))));
      assert.deepEqual(x.clubOf(n, l.user).lines, next);
      assert.deepEqual(x.repairLines(n, x.clubOf(n, l.user)).lines, next);
    }
  }
  const l = make(x),
    { lines } = x.clubOf(l, l.user),
    before = JSON.stringify(l);
  const refuse = (edit, wanted) => {
    const n = structuredClone(lines);
    edit(n);
    assert.throws(() => x.setLines(l, n), wanted);
  };
  refuse((n) => (n.forwards[1][1] = n.forwards[0][1]), /is in two spots, Line 1 C and Line 2 C/);
  refuse((n) => (n.forwards[2][0] = n.goalies[0]), /Line 3 LW: .* is a goalie\. Choose a skater/);
  refuse((n) => (n.goalies[1] = n.goalies[0]), /starter and the backup are the same/);
  refuse((n) => (n.forwards[0][0] = "nobody"), /Line 1 LW is empty/);
  const farm = x.roster(l, l.user, "minors").find((p) => p.position === "C");
  refuse(
    (n) => (n.forwards[3][1] = farm.id),
    /Line 4 C: .* not on the roster\. Call the player up/,
  );
  const spare = x
    .roster(l, l.user)
    .find(
      (p) => p.position !== "G" && ![...lines.forwards, ...lines.defence].flat().includes(p.id),
    );
  refuse((n) => (n.powerPlay[0][1] = spare.id), /Power play 1: .* is not in the lineup/);
  same(l, before);
  const hurt = l.players[lines.forwards[0][1]];
  hurt.injury = { description: "Wrist", until: x.addDays(l.date, 10) };
  assert.throws(() => x.setLines(l, lines), /is hurt until/);
});

test("a career saved with the old no-trade mark opens with a typed clause", async () => {
  const x = await load(),
    l = make(x),
    [a, b] = skaters(x, l, l.user);
  const old = JSON.parse(JSON.stringify(l));
  old.schema = 2;
  delete old.waives;
  delete old.block;
  for (const p of Object.values(old.players)) if (p.contract) p.contract.noTrade = p.id === a.id;
  const n = x.checkLeague(old);
  assert.equal(n.schema, 18);
  assert.deepEqual(n.players[a.id].contract.clause, { kind: "NTC" });
  assert.equal(n.players[b.id].contract.clause, undefined);
  assert.ok(Object.values(n.players).every((p) => !p.contract || !("noTrade" in p.contract)));
});

test("a computer club counts its buyouts before it extends players", async () => {
  const x = await load();
  for (const seed of [3, 4, 5]) {
    const l = make(x, seed),
      id = foeOf(l);
    for (const p of Object.values(l.players))
      if (p.clubId === id && p.contract) p.contract.years = 1;
    const dead = l.config.cap * 0.6;
    l.dead.push({ clubId: id, playerId: x.roster(l, id)[0].id, amount: dead, years: 4 });
    x.keepOwn(l);
    const next = x
      .roster(l, id)
      .reduce((n, p) => n + (p.contract.next ? p.contract.next.salary : 0), 0);
    assert.ok(next + dead <= l.config.cap, `seed ${seed}: ${next + dead}`);
  }
});
test("buyouts do not feed on themselves over the years", async () => {
  const x = await load();
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const { runDraft, onClock } = await import(f + "scouting.mts");
  let l = make(x, 501);
  const id = foeOf(l),
    before = l.config.cap * 0.6;
  l.dead.push({ clubId: id, playerId: x.roster(l, id)[0].id, amount: before, years: 20 });
  for (let i = 0; i < 80 && l.season < 2029; i++) {
    l.affiliate.schedule = [];
    l = (await x.advance(l, quickEngine, l.phase === "Free agency" ? "week" : "month")).league;
    if (l.draft && onClock(l)) l = runDraft(l, true);
    else if (x.blocker(l)) l = x.assistantRoster(l);
  }
  assert.equal(l.season, 2029);
  // Clubs have until opening night to get under the cap.
  if (l.phase === "Training camp") l = (await x.advance(l, quickEngine, "phase")).league;
  assert.equal(l.phase, "Regular season");
  const { dead, space } = x.payroll(l, id);
  assert.ok(dead - before < l.config.cap * 0.15, `${dead - before} more`);
  assert.ok(space >= 0, String(space));
});

test("M49: a player counts again during camp before his injury clears, even on a day off", async () => {
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const x = await load(),
    l = make(x),
    id = foeOf(l);
  l.phase = "Training camp";
  l.date = x.seasonDates(l.season).camp;
  const hurt = x.roster(l, id).find((p) => p.position !== "G");
  hurt.injury = { description: "Wrist", until: x.addDays(l.date, 7) };
  const extras = x.roster(l, id, "minors").filter((p) => ["LW", "RW", "C"].includes(p.position));
  while (x.payroll(l, id).count < l.config.roster) extras.pop().status = "club";
  assert.equal(x.payroll(l, id).count, l.config.roster);
  const n = (await x.advance(l, quickEngine, "day")).league;
  assert.equal(n.date, x.addDays(l.date, 1));
  assert.equal(n.players[hurt.id].status, "club");
  assert.ok(n.players[hurt.id].injury);
  assert.equal(x.payroll(n, id).count, n.config.roster);
  assert.ok(x.repairLines(n, x.clubOf(n, id)).lines);
  assert.deepEqual(
    x.roster(n, n.user).map((p) => p.id),
    x.roster(l, l.user).map((p) => p.id),
  );
});

test("M50: lineup rejections use the medical estimate while payroll shows current relief", async () => {
  const x = await load(),
    { backText } = await import(f + "medical.mts"),
    l = make(x);
  const lines = x.repairLines(l, x.clubOf(l, l.user)).lines;
  for (const id of [lines.forwards[0][0], lines.defence[0][0], lines.goalies[0]]) {
    const p = l.players[id];
    for (const days of [25, 24, 7]) {
      p.injury = { description: "Wrist", until: x.addDays(l.date, days), days };
      const expected = backText(l, p);
      assert.ok(expected);
      const issues = x.lineProblems(l, l.user, lines);
      assert.ok(issues.length > 0);
      for (const issue of issues) {
        assert.ok(
          issue.endsWith(
            p.name + " is hurt until cleared. Expected back " + expected + ". Choose someone else.",
          ),
          issue,
        );
        assert.ok(!issue.includes(p.injury.until));
      }
      const cap = x.payroll(l, l.user);
      assert.equal(cap.relief, days === 25 ? x.hit(p) : 0);
      assert.equal(cap.space, l.config.cap - cap.used);
    }
    p.injury = null;
  }
});

test("M44: injury relief expiring during camp triggers the CPU cap check on a day off", async () => {
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const x = await load(),
    l = make(x),
    id = foeOf(l);
  l.phase = "Training camp";
  l.date = x.seasonDates(l.season).camp;
  const hurt = x.roster(l, id).sort((a, b) => x.hit(b) - x.hit(a))[0];
  hurt.injury = { description: "Knee", until: x.addDays(l.date, 25) };
  l.config.cap = x.payroll(l, id).used + Math.floor(x.hit(hurt) / 2);
  assert.ok(x.payroll(l, id).space > 0);
  const n = (await x.advance(l, quickEngine, "day")).league;
  assert.equal(x.payroll(n, id).relief, 0);
  assert.ok(x.payroll(n, id).space >= 0);
  assert.ok(x.repairLines(n, x.clubOf(n, id)).lines);
});

test("#151: a full affiliate contract book does not strand a CPU club below the floor", async () => {
  const x = await load(),
    l = make(x),
    id = foeOf(l);
  const spare = x.roster(l, id, "minors")[0];
  while (x.payroll(l, id).contracts < x.contractLimit) {
    const key = "depth-" + x.payroll(l, id).contracts;
    l.players[key] = { ...spare, id: key, contract: { salary: l.config.minimum, years: 1 } };
  }
  l.config.floor = x.payroll(l, id).used + l.config.minimum;
  const contracts = () =>
    Object.values(l.players)
      .filter((p) => p.clubId === id && p.contract)
      .map((p) => [p.id, structuredClone(p.contract)]);
  const original = contracts();
  const blocked = structuredClone(l);
  for (const p of x.roster(blocked, id, "minors"))
    p.injury = { description: "Knee", until: x.addDays(l.date, 8) };
  const held = JSON.stringify(blocked);
  x.floorSignings(blocked, id);
  assert.throws(() => x.signSomeone(blocked, id, "C"), /limit is 50/);
  same(blocked, held);
  assert.ok(x.payroll(blocked, id).floorShortfall > 0);
  const full = structuredClone(l);
  x.floorSignings(full, id);
  assert.equal(x.payroll(full, id).floorShortfall, l.config.minimum);
  assert.deepEqual(full.players, l.players);
  // One active spot lets a club recall an existing contract.
  const extra = x.surplus(x.roster(l, id)).at(-1);
  extra.status = "minors";
  l.config.floor = x.payroll(l, id).used + l.config.minimum;
  const user = { ...structuredClone(l), user: id };
  const before = JSON.stringify(user);
  x.floorSignings(user, id);
  same(user, before);
  x.floorSignings(l, id);
  assert.deepEqual(contracts(), original);
  const cap = x.payroll(l, id);
  assert.equal(cap.floorShortfall, 0);
  assert.equal(cap.contracts, x.contractLimit);
  assert.ok(cap.count <= l.config.roster && cap.space >= 0);
  assert.ok(x.repairLines(l, x.clubOf(l, id)).lines);
});
test("a floor deal still covers the outgoing salary when a pending waiver clears or is claimed", async () => {
  const x = await load(),
    l = make(x),
    id = foeOf(l);
  l.config.roster = x.payroll(l, id).count;
  for (const p of x.roster(l, id)) {
    delete p.firstDeal;
    p.birth = l.season - 30 + "-01-01";
    delete p.contract.entry;
  }
  l.config.floor = x.payroll(l, id).used + 8000000;
  l.config.cap = l.config.floor + 30000000;
  const old = x.payroll(l, id);
  x.floorSignings(l, id);
  const w = l.waivers.find((w) => w.clubId === id);
  assert.ok(w);
  assert.equal(x.payroll(l, id).contracts, old.contracts + 1);
  assert.equal(x.payroll(l, id).count, old.count);
  assert.ok(x.payroll(l, id).space >= 0);
  for (const claimed of [false, true]) {
    const n = structuredClone(l);
    n.date = x.addDays(n.date, 1);
    if (claimed) {
      n.config.roster++;
      n.waivers.find((a) => a.playerId === w.playerId).claims = [n.user];
    }
    x.settleWaivers(n, claimed ? [n.user] : []);
    const out = n.players[w.playerId];
    assert.equal(out.clubId, claimed ? n.user : id);
    assert.ok(out.contract);
    assert.equal(x.payroll(n, id).floorShortfall, 0);
    assert.ok(x.payroll(n, id).space >= 0);
  }
});
test("a pending offer reserves the final contract slot during an emergency", async () => {
  const x = await load(),
    l = make(x),
    id = foeOf(l);
  const spare = x.roster(l, id, "minors")[0];
  while (x.payroll(l, id).contracts < 49) {
    const key = "depth-" + x.payroll(l, id).contracts;
    l.players[key] = { ...spare, id: key, contract: { salary: l.config.minimum, years: 1 } };
  }
  const free = Object.values(l.players).find((p) => p.status === "free");
  l.sheets.push({ to: id, playerId: free.id });
  assert.equal(x.payroll(l, id).contracts, 50);
  const before = structuredClone(l);
  assert.throws(() => x.signSomeone(l, id, "G"), /limit is 50/);
  assert.deepEqual(l, before);
});
test("a return after the deadline need not force an optional loan below the floor", async () => {
  const x = await load(),
    l = make(x),
    id = foeOf(l);
  l.phase = "Regular season";
  const extra = x.roster(l, id, "minors")[0];
  extra.status = "club";
  const cap = x.payroll(l, id);
  l.config.floor = cap.used;
  assert.equal(cap.count, 24);
  l.date = x.seasonDates(l.season).deadline;
  const earlier = structuredClone(l);
  earlier.date = x.addDays(l.date, -1);
  x.upkeep(earlier, id);
  assert.equal(x.payroll(earlier, id).count, 23);
  x.upkeep(l, id);
  assert.deepEqual(x.payroll(l, id), cap);
  assert.equal(l.waivers.length, 0);
});
test("daily CPU review protects the floor when an older pending loan clears", async () => {
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const x = await load(),
    l = make(x),
    id = foeOf(l);
  l.phase = "Regular season";
  l.date = l.season + "-10-09";
  const p = x.surplus(x.roster(l, id))[0];
  p.birth = l.season - 30 + "-01-01";
  delete p.contract.entry;
  delete p.firstDeal;
  x.toMinors(l, p);
  assert.ok(l.waivers.some((w) => w.playerId === p.id));
  l.config.floor = x.payroll(l, id).used;
  const n = (await x.advance(l, quickEngine, "day")).league;
  assert.notEqual(n.date, l.date);
  assert.ok(n.players[p.id].contract);
  assert.equal(x.payroll(n, id).floorShortfall, 0);
  assert.ok(x.payroll(n, id).count <= n.config.roster);
  assert.ok(x.payroll(n, id).space >= 0);
});

test("full-book depth exchanges retain deals and require a willing legal partner", async () => {
  const x = await load(),
    l = make(x, 1),
    id = foeOf(l);
  l.phase = "Regular season";
  const spare = x.roster(l, id, "minors")[0];
  while (x.payroll(l, id).contracts < x.contractLimit) {
    const key = "depth-" + x.payroll(l, id).contracts;
    l.players[key] = { ...spare, id: key, contract: { salary: l.config.minimum, years: 1 } };
  }
  const fits = (p) => p.position === "C";
  const before = structuredClone(l);
  assert.equal(x.exchangeDepth(l, l.user, fits), false);
  assert.equal(
    x.exchangeDepth(l, id, () => false),
    false,
  );
  assert.deepEqual(l, before);
  const late = structuredClone(l);
  late.date = x.seasonDates(l.season).deadline;
  assert.equal(x.exchangeDepth(late, id, fits), false);
  assert.equal(x.exchangeDepth(l, id, fits), true);
  const move = l.moves[0];
  assert.equal(move.kind, "Trade");
  assert.ok(!move.clubs.includes(l.user));
  for (const team of move.clubs) {
    const cap = x.payroll(l, team);
    assert.equal(cap.contracts, x.payroll(before, team).contracts);
    assert.ok(cap.space >= 0 && !cap.floorShortfall);
    assert.ok(x.repairLines(l, x.clubOf(l, team)).lines);
  }
  for (const { id: key } of move.participants)
    assert.deepEqual(l.players[key].contract, before.players[key].contract);
});

test("NHL expansion starts on deadline day without waiving the cap or changing a GM's roster", async () => {
  const x = await load(),
    l = make(x);
  l.phase = "Regular season";
  x.roster(l, l.user, "minors")[0].status = "club";
  const g = l.schedule.find((g) => [g.home, g.away].includes(l.user));
  const deadline = x.seasonDates(l.season).deadline;
  l.date = g.date = x.addDays(deadline, -1);
  assert.equal(x.blocker(l)?.page, "Roster");
  l.date = g.date = deadline;
  const before = structuredClone(l);
  assert.equal(x.payroll(l, l.user).count, 24);
  assert.equal(x.blocker(l), null);
  assert.equal(x.spare(l, l.user), 0);
  assert.deepEqual(l, before);
  l.config.cap = x.payroll(l, l.user).used - 1;
  assert.equal(x.blocker(l)?.page, "Contracts");
  l.config.nhlRules = false;
  assert.equal(x.spare(l, l.user), 1);
});

test("a deadline trade must cover pending waiver clearance without changing the current charge", async () => {
  const x = await load(),
    l = make(x),
    id = l.user;
  l.phase = "Regular season";
  l.date = x.seasonDates(l.season).deadline;
  const [out, pending] = skaters(x, l, id).filter((p) => x.needsWaivers(l, p));
  const incoming = skaters(x, l, foeOf(l))[0];
  out.contract.salary = 3000000;
  incoming.contract.salary = 2000000;
  pending.contract.salary = 2000000;
  l.config.cap = 150000000;
  x.toMinors(l, pending);
  const d = deal(l, [out.id], [incoming.id]),
    cap = x.payroll(l, id);
  assert.equal(x.assignmentSavings(l, pending), 0);
  l.config.floor = cap.used - x.recallCost(l, pending) - 500000;
  const before = JSON.stringify(l);
  const v = x.judge(l, d);
  assert.equal(v.caps[0].after.floorShortfall, 0);
  assert.ok(v.problems.some((s) => s.includes("pending waivers clear")));
  same(l, before);
  const deadline = l.date;
  l.date = l.waivers[0].date = x.addDays(deadline, -1);
  assert.ok(x.judge(l, d).problems.some((s) => s.includes("pending waivers clear")));
  l.date = l.waivers[0].date = x.addDays(deadline, -2);
  assert.ok(!x.judge(l, d).problems.some((s) => s.includes("pending waivers clear")));
  l.date = l.waivers[0].date = deadline;
  l.config.floor -= 500000;
  assert.ok(!x.judge(l, d).problems.some((s) => s.includes("salary floor")));
});
