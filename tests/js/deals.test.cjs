const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "lines", "market", "records", "scouting", "season", "storage"].map(
        (n) => import(f + "franchise/" + n + ".mts"),
      ),
    )),
    await import(f + "engine/preview.mts"),
  );
const small = (x, more) =>
  x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 3,
    ...more,
  });
const movable = (x, l, id) =>
  x
    .roster(l, id)
    .filter((p) => !p.contract.clause && p.position !== "G")
    .sort((a, b) => x.overall(b) - x.overall(a));
const deal = (l, foe, a, b, more) => ({
  id: "t",
  date: l.date,
  clubs: [l.user, foe],
  players: [a, b],
  picks: [[], []],
  ...more,
});
/** Total cap charged to all clubs. Retention moves cost around and never creates or loses it. */
const bill = (x, l) => l.clubs.reduce((n, c) => n + x.payroll(l, c.id).used, 0);

test("retained salary moves cap from one club to the other and nothing is lost", async () => {
  const x = await load(),
    l = small(x),
    foe = l.clubs.find((c) => c.id !== l.user).id;
  const star = movable(x, l, l.user)[0],
    back = movable(x, l, foe).at(-1);
  star.contract.years = 3;
  const plain = deal(l, foe, [star.id], [back.id]);
  const half = { ...plain, retain: { [star.id]: 0.5 } };
  assert.ok(x.judge(l, half).get > x.judge(l, plain).get, "a cheaper player is worth more");
  const n = x.trade(l, half, false);
  const p = n.players[star.id],
    amount = p.contract.retained[0].amount;
  assert.ok(Math.abs(amount - star.contract.salary / 2) < 1000);
  assert.equal(x.hit(p) + amount, star.contract.salary);
  assert.equal(x.payroll(n, l.user).retained, amount);
  assert.equal(bill(x, n), bill(x, l));
  assert.equal(
    x.committed(n, foe, 1) + x.committed(n, l.user, 1),
    x.committed(l, foe, 1) + x.committed(l, l.user, 1),
  );
  assert.ok(x.checkLeague(JSON.parse(JSON.stringify(n))));
  // The other way round, the answering club wants something for paying.
  const take = deal(l, foe, [back.id], [star.id]);
  const other = { ...take, clubs: [foe, l.user] };
  assert.ok(x.judge(l, { ...other, retain: { [star.id]: 0.5 } }).need > x.judge(l, other).need);
});

test("retention has limits", async () => {
  const x = await load(),
    l = small(x),
    foe = l.clubs.find((c) => c.id !== l.user).id;
  const mine = movable(x, l, l.user),
    theirs = movable(x, l, foe);
  const problems = (d, league = l) => x.judge(league, d).problems.join();
  assert.match(
    problems(deal(l, foe, [mine[0].id], [theirs[0].id], { retain: { [mine[0].id]: 0.6 } })),
    /At most half/,
  );
  const four = mine.slice(8, 12).map((p) => p.id);
  assert.match(
    problems(
      deal(
        l,
        foe,
        four,
        theirs.slice(8, 12).map((p) => p.id),
        {
          retain: Object.fromEntries(four.map((id) => [id, 0.1])),
        },
      ),
    ),
    /3 players at most/,
  );
  const n = x.trade(
    l,
    deal(l, foe, [mine[5].id], [theirs[5].id], { retain: { [mine[5].id]: 0.25 } }),
    false,
  );
  assert.match(problems(deal(l, foe, [mine[6].id], [mine[5].id]), n), /cannot take them back/);
});

test("retained salary ends with the contract, and a buyout is shared", async () => {
  const x = await load(),
    l = small(x),
    foe = l.clubs.find((c) => c.id !== l.user).id;
  const a = movable(x, l, l.user)[4],
    b = movable(x, l, foe)[4];
  b.contract.years = 2;
  const n = x.trade(l, deal(l, foe, [a.id], [b.id], { retain: { [b.id]: 0.5 } }), false);
  const share = n.players[b.id].contract.retained[0].amount;
  const out = x.buyout(n, b.id);
  assert.equal(out.players[b.id].status, "free");
  const dead = out.dead.filter((d) => d.playerId === b.id);
  assert.deepEqual(dead.map((d) => d.clubId).sort(), [foe, l.user].sort());
  assert.ok(Math.abs(dead.find((d) => d.clubId === foe).amount - share / 3) < 1000);
  assert.ok(dead.every((d) => d.years === 4));
  assert.equal(x.keptBy(out, foe).length, 0);
});

const cond = async () =>
  Object.assign({}, await load(), await import(f + "franchise/conditions.mts"));
test("a conditional pick stays home until its condition is settled", async () => {
  const x = await cond(),
    l = small(x),
    foe = l.clubs.find((c) => c.id !== l.user).id;
  const k = l.picks.find((q) => q.owner === l.user && q.round === 2 && q.year === l.season + 1),
    p = movable(x, l, foe)[8];
  const make = (t) =>
    x.trade(
      l,
      deal(l, foe, [movable(x, l, l.user)[8].id], [p.id], {
        picks: [[k.id], []],
        terms: { [k.id]: t },
      }),
      false,
    );
  const owner = (n) => n.picks.find((q) => q.id === k.id).owner;
  for (const [kind, reach, stat] of [
    ["games", 20, "gp"],
    ["points", 15, "g"],
  ])
    for (const met of [true, false]) {
      const n = make({ kind, subject: p.id, target: reach });
      assert.equal(owner(n), l.user);
      assert.match(
        x.judge(n, deal(n, foe, [], [], { picks: [[k.id], []] })).problems.join(),
        /promised/,
      );
      assert.ok(x.checkLeague(JSON.parse(JSON.stringify(n))));
      n.stats[p.id] = { gp: 0, g: 0, a: 0, [stat]: met ? reach : reach - 1 };
      x.settleConditions(n, "playoffs");
      assert.equal(n.conditions.length, 1, "too early");
      x.settleConditions(n, "season");
      assert.equal(owner(n), met ? foe : l.user);
      assert.equal(n.conditions.length, 0);
    }
  for (const met of [true, false]) {
    const n = make({ kind: "playoffs", subject: foe, target: 1 });
    n.series = [{ clubs: [met ? foe : "x", "y"] }];
    x.settleConditions(n, "playoffs");
    assert.equal(owner(n), met ? foe : l.user);
  }
});

test("a protected first moves outside the top places, or else a year later", async () => {
  const x = await cond(),
    l = small(x),
    foe = l.clubs.find((c) => c.id !== l.user).id;
  const k = l.picks.find((q) => q.owner === l.user && q.round === 1 && q.year === l.season + 1),
    later = x.laterPick(l, k);
  const d = deal(l, foe, [movable(x, l, l.user)[9].id], [movable(x, l, foe)[9].id], {
    picks: [[k.id], []],
  });
  d.terms = { [k.id]: x.termChoices(l, k, l.user, foe, d.players[1])[0] };
  assert.equal(d.terms[k.id].kind, "lottery");
  assert.ok(x.judge(l, d).get < x.judge(l, { ...d, terms: {} }).get, "protection costs value");
  const ids = l.clubs.map((c) => c.id).filter((id) => id !== l.user);
  for (const high of [true, false]) {
    const n = x.trade(l, d, false);
    n.draft = { order: high ? [l.user, ...ids] : [...ids, l.user], made: [] };
    x.settleConditions(n, "draft");
    const owner = (id) => n.picks.find((q) => q.id === id).owner;
    assert.equal(owner(k.id), high ? l.user : foe);
    assert.equal(owner(later.id), high ? foe : l.user);
  }
  const gone = structuredClone(l);
  gone.picks.find((q) => q.id === later.id).owner = foe;
  assert.match(x.judge(gone, d).problems.join(), /year later/);
});

test("Home counts only roster deals ending without an extension (#142)", async () => {
  const x = await load();
  const l = small(x, { seed: 26 });
  const players = x.roster(l, l.user);
  for (const p of players) p.contract = { years: 2, salary: 2 };
  for (const p of players.slice(0, 9)) p.contract.years = 1;
  for (const p of players.slice(0, 2)) p.contract.next = { years: 3, salary: 4 };
  assert.equal(x.expiringContracts(l, l.user), 7);
});
