// J30, first part: the user's trades, what was known then, and what came of it.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "pastTrades", "projections", "records", "storage"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const league = (x) => x.createLeague({ ...x.defaultConfig(), seed: 12 });
/** Two skaters, a goalie and a pick from each club, without asking whether it is a good deal */
const setup = (x, l) => {
  const other = l.clubs.find((c) => c.id !== l.user).id;
  const deal = {
    id: "deal",
    date: l.date,
    clubs: [other, l.user],
    players: [other, l.user].map((id) =>
      x
        .roster(l, id)
        .filter((p) => p.position !== "G")
        .slice(0, 1)
        .map((p) => p.id),
    ),
    picks: [other, l.user].map((id) => [l.picks.find((k) => k.owner === id && k.round === 1).id]),
  };
  return { other, deal, theirs: deal.players[0][0], mine: deal.players[1][0] };
};
/** Adds games to a season line, as the league does for the club of the day */
const play = (x, l, id, gp, g, book = "stats") => {
  const p = l.players[id];
  const line = (l[book][id] ??= x.blank(l.season, book !== "stats", p.clubId));
  line.gp += gp;
  line.g += g;
  line.clubId = p.clubId;
};

test("a trade keeps what was known that day, and later changes do not touch it", async () => {
  const x = await load(),
    l = league(x),
    { other, deal, theirs, mine } = setup(x, l);
  const p = l.players[theirs],
    was = { overall: x.overall(p), age: x.ageOf(l, p), salary: p.contract.salary };
  const { range, confidence } = x.projections(l)(p);
  x.swap(l, deal);
  assert.equal(l.pastTrades.length, 1);
  const [t] = l.pastTrades;
  // The user's club and what it gave come first, whoever offered the trade.
  assert.deepEqual(t.clubs, [l.user, other]);
  assert.equal(t.players[0][0].id, mine);
  const kept = t.players[1][0];
  assert.deepEqual({ overall: kept.overall, age: kept.age, salary: kept.salary }, was);
  assert.deepEqual(kept.range, confidence ? range : undefined);
  const before = structuredClone(kept);
  for (const k of Object.keys(p.ratings)) p.ratings[k] = 40;
  p.contract.salary = 1;
  l.date = x.addDays(l.date, 400);
  x.followTrades(l);
  assert.deepEqual({ ...l.pastTrades[0].players[1][0], seen: 0 }, { ...before, seen: 0 });
  // The true potential is nowhere in it.
  assert.ok(!/potential|ceiling/.test(JSON.stringify(l.pastTrades)));
});

test("only what a player did for the new club counts, until the player left", async () => {
  const x = await load(),
    l = league(x),
    { other, deal, theirs } = setup(x, l);
  play(x, l, theirs, 50, 20);
  x.swap(l, deal);
  const since = () => l.pastTrades[0].players[1][0].since;
  x.followTrades(l);
  assert.equal(since()[0].gp, 0);
  play(x, l, theirs, 10, 4);
  play(x, l, theirs, 7, 3, "playoffStats");
  x.followTrades(l);
  x.followTrades(l);
  assert.deepEqual(since()[0], { gp: 10, g: 4, a: 0, w: 0 });
  assert.deepEqual(since()[1], { gp: 7, g: 3, a: 0, w: 0 });
  // A new season starts new lines.
  l.stats = {};
  l.playoffStats = {};
  l.season++;
  play(x, l, theirs, 5, 1);
  // The player is traded on before anybody looked, and the last games still count.
  const third = l.clubs.find((c) => c.id !== l.user && c.id !== other).id;
  x.swap(l, {
    id: "next",
    date: l.date,
    clubs: [l.user, third],
    players: [[theirs], []],
    picks: [[], []],
  });
  play(x, l, theirs, 30, 12);
  x.followTrades(l);
  assert.deepEqual(since()[0], { gp: 15, g: 5, a: 0, w: 0 });
  assert.equal(l.pastTrades[0].players[1][0].left, l.date);
  assert.deepEqual(l.pastTrades[1].players[0][0].since[0], { gp: 30, g: 12, a: 0, w: 0 });
  assert.equal(x.sideSums(l.pastTrades[0].players[1]).points, 8);
});

test("a player who is gone from the career does not stop the count", async () => {
  const x = await load(),
    l = league(x),
    { deal, theirs } = setup(x, l);
  x.swap(l, deal);
  delete l.players[theirs];
  x.followTrades(l);
  assert.equal(l.pastTrades[0].players[1][0].left, l.date);
  assert.equal(x.gamesOf(l, theirs), null);
  assert.ok(x.checkLeague(structuredClone(l)));
});

test("a traded pick leads to the player drafted with it, also when it was protected", async () => {
  const x = await load(),
    l = league(x),
    { other, deal } = setup(x, l);
  const [[theirs], [mine]] = deal.picks;
  const k = l.picks.find((p) => p.id === theirs);
  const later = l.picks.find(
    (p) => p.year === k.year + 1 && p.round === 1 && p.original === k.original,
  );
  later.owner = other;
  deal.terms = { [theirs]: { kind: "lottery", subject: k.original, target: 5 } };
  x.swap(l, deal);
  const { careerTradeHistory } = await import(f + "clubHistory.mts");
  const before = careerTradeHistory(l);
  assert.deepEqual(before[0].recordedReceivedPickIds, [theirs]);
  assert.ok(Object.isFrozen(before[0].recordedReceivedPickIds));
  const picks = () => l.pastTrades[0].picks;
  const [a, b, c] = Object.keys(l.players);
  // The other club kept its pick, and mine was used by it.
  l.draft = {
    order: [],
    made: [
      { overall: 2, pickId: theirs, clubId: other, playerId: a },
      { overall: 9, pickId: mine, clubId: other, playerId: b },
    ],
  };
  x.settlePicks(l);
  assert.equal(picks()[0][0].taken.name, l.players[b].name);
  assert.equal(picks()[1][0].taken, undefined);
  assert.equal(picks()[1][0].id, later.id);
  l.draft.made = [{ overall: 12, pickId: later.id, clubId: l.user, playerId: c }];
  x.settlePicks(l);
  assert.deepEqual(picks()[1][0].taken, {
    id: c,
    name: l.players[c].name,
    overall: 12,
    clubId: l.user,
  });
  assert.equal(picks()[0][0].taken.id, b);
  assert.deepEqual(before[0].recordedReceivedPickIds, [theirs]);
  l.draft = null;
  l.pastTrades[0].note = "Private reasoning";
  const after = careerTradeHistory(x.checkLeague(JSON.parse(JSON.stringify(l))));
  assert.deepEqual(after, [{ ...before[0], recordedReceivedPickIds: [later.id] }]);
  assert.deepEqual(after[0].recordedSentPickIds, [mine]);
});

test("a reason can be written for 30 days, and other clubs' trades are not kept", async () => {
  const x = await load();
  let l = league(x);
  const { other, deal } = setup(x, l);
  const third = l.clubs.find((c) => c.id !== l.user && c.id !== other).id;
  x.swap(l, {
    id: "o",
    date: l.date,
    clubs: [other, third],
    players: [[x.roster(l, other)[3].id], []],
    picks: [[], []],
  });
  assert.equal(l.pastTrades, undefined);
  x.swap(l, deal);
  const { id } = l.pastTrades[0];
  const n = x.noteTrade(l, id, "  We need a centre  ");
  assert.equal(n.pastTrades[0].note, "We need a centre");
  assert.equal(l.pastTrades[0].note, undefined);
  assert.equal(x.noteTrade(n, id, " ").pastTrades[0].note, undefined);
  assert.equal(x.noteTrade(n, id, "x".repeat(500)).pastTrades[0].note.length, x.NOTE_LENGTH);
  l = { ...n, date: x.addDays(n.date, 31) };
  assert.throws(() => x.noteTrade(l, id, "I knew it"), /30 days/);
});

test("careers without it open, and a damaged record is refused", async () => {
  const x = await load(),
    l = league(x);
  assert.ok(x.checkLeague(structuredClone(l)));
  x.swap(l, setup(x, l).deal);
  assert.ok(x.checkLeague(structuredClone(l)));
  const good = l.pastTrades[0];
  for (const change of [
    (t) => (t.date = "2099-01-01"),
    (t) => (t.clubs = ["a"]),
    (t) => (t.players[0][0].since = [{}, {}]),
    (t) => (t.players[1] = null),
    (t) => (t.picks[0][0].taken = { id: "x" }),
    (t) => (t.note = 5),
  ]) {
    const bad = structuredClone(good);
    change(bad);
    assert.throws(
      () => x.checkLeague({ ...structuredClone(l), pastTrades: [bad] }),
      /past trades are damaged/,
    );
  }
});

test("#157 private reports stay at the club while the GM keeps public history", async () => {
  const x = await load(),
    { clubTradeReports, careerTradeHistory } = await import(f + "clubHistory.mts"),
    { tradesWith } = await import(f + "rivals.mts"),
    l = league(x),
    a = l.user,
    { other, deal, mine, theirs } = setup(x, l),
    b = l.clubs.find((c) => c.id !== a && c.id !== other).id;
  // Synthetic club contexts only. No career transition is enabled by these helpers.
  const reopen = (state, user) => x.checkLeague(JSON.parse(JSON.stringify({ ...state, user })));
  assert.deepEqual(clubTradeReports(l), []);
  assert.deepEqual(careerTradeHistory(l), []);
  assert.equal(deal.clubs[0], other);
  x.swap(l, deal);
  const id = l.pastTrades[0].id;
  const first = x.noteTrade(l, id, "Private assessment");
  const report = first.pastTrades[0];
  report.players[1][0].range = [81, 90];
  assert.ok(x.canNote(first, report));
  const away = reopen(first, b);
  assert.deepEqual(tradesWith(away, other), []);
  assert.deepEqual(clubTradeReports(away), []);
  assert.equal(x.canNote(away, away.pastTrades[0]), false);
  for (const text of ["", "Replacement"]) {
    assert.throws(() => x.noteTrade(away, id, text), /not on record/);
  }
  // A different club deals with the same rival.
  x.swap(away, {
    ...deal,
    clubs: [b, other],
    players: [[x.roster(away, b)[2].id], [x.roster(away, other)[2].id]],
    picks: [[], []],
  });
  const second = away.pastTrades[1];
  assert.deepEqual(tradesWith(away, other), [second]);
  assert.ok(x.canNote(away, second));
  const before = JSON.stringify(away);
  const history = careerTradeHistory(away);
  assert.deepEqual(history[0], {
    id,
    date: l.date,
    managedClubId: a,
    partnerId: other,
    sentPlayers: [mine],
    receivedPlayers: [theirs],
    recordedSentPickIds: deal.picks[1],
    recordedReceivedPickIds: deal.picks[0],
  });
  assert.equal(history[1].managedClubId, b);
  assert.ok(Object.isFrozen(history) && Object.isFrozen(history[0]));
  assert.throws(() => history[0].receivedPlayers.push("changed"), TypeError);
  assert.equal(JSON.stringify(away), before);
  const back = reopen(away, a);
  assert.deepEqual(careerTradeHistory(back), history);
  assert.deepEqual(clubTradeReports(back), [back.pastTrades[0]]);
  assert.deepEqual(tradesWith(back, other), [back.pastTrades[0]]);
  assert.equal(back.pastTrades[0].note, "Private assessment");
  assert.deepEqual(back.pastTrades[0].players[1][0].range, [81, 90]);
  assert.equal(x.canNote(back, report), false, "old references are not live reports");
  assert.throws(() => x.noteTrade(back, second.id, "replacement"), /not on record/);
  assert.equal(back.rng, away.rng);
});
