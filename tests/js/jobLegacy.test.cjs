const test = require("node:test"),
  assert = require("node:assert/strict");
const fixture = require("./jobFixture.cjs");
const root = "../../src/renderer/sim/franchise/";
test("former players, reports, rival executives and league history survive A-B-A and each reload", async () => {
  const { x, l, a, b, c, summer } = await fixture();
  for (const mod of ["secondCareers", "rivals", "pastTrades", "legacy", "records"])
    Object.assign(x, await import(root + mod + ".mts"));
  const move = (league) => {
    const invited = x.issueInvitation(league);
    const next = x.acceptInvitation(invited, invited.employment.offer.id);
    const saved = x.checkLeague(JSON.parse(JSON.stringify(next)));
    assert.deepEqual(saved.history, league.history);
    return saved;
  };
  const third = x.rivalOf(l, c),
    before = x.rivalOf(l, b);
  assert.ok(before && third);
  assert.equal(x.rivalOf(l, a), null);
  const skater = (id) => x.roster(l, id).find((p) => p.position !== "G").id;
  const sent = skater(a),
    got = skater(c);
  x.swap(l, {
    id: "legacy",
    date: l.date,
    clubs: [a, c],
    players: [[sent], [got]],
    picks: [[], []],
  });
  const trade = l.pastTrades[0];
  trade.note = "Private assessment for A";
  const report = JSON.parse(JSON.stringify(trade.players[0][0]));
  const record = x.careerTradeHistory(l);
  assert.equal(record[0].sentPlayers[0], sent);
  assert.ok(!JSON.stringify(record).includes(trade.note));
  // Existing retired skater employed as a scout by a third club.
  const p = Object.values(l.players).find((p) => p.status === "free" && p.position !== "G");
  assert.ok(p);
  Object.assign(p, {
    status: "retired",
    clubId: null,
    contract: null,
    career: [],
    totals: {
      regular: {
        gp: 300,
        g: 76,
        a: 92,
        w: 0,
        seasons: 5,
        first: l.season - 5,
        last: l.season - 1,
        clubs: [a, c],
      },
    },
  });
  const scout = l.staff.find((s) => s.role === "Scout" && s.clubId === c);
  Object.assign(scout, { name: p.name, playerId: p.id });
  const check = (league) => {
    const s = x.staffJob(league, league.players[p.id]);
    assert.equal(s.id, scout.id);
    assert.equal(x.playerOf(league, s).id, p.id);
    assert.equal(x.playedText(league.players[p.id]), x.playedText(p));
    assert.deepEqual(x.careerTradeHistory(league), record);
    assert.deepEqual(x.rivalOf(league, c), third);
    assert.equal(league.players[sent].clubId, c);
    assert.equal(league.players[got].clubId, a);
  };
  const away = move(l);
  check(away);
  assert.ok(x.rivalOf(away, a));
  assert.equal(x.rivalOf(away, b), null);
  assert.deepEqual(x.tradesWith(away, c), []);
  assert.throws(() => x.noteTrade(away, trade.id, "overwrite"), /not on record/);
  // Actual follow-up totals should update even while the original report stays private.
  away.stats[sent] = { ...x.blank(away.season, false, c), gp: 12, g: 3, a: 4, w: 0 };
  x.followTrades(away);
  x.followTrades(away);

  summer(away, a);
  const rivalries = x.rivalries(away);
  assert.ok(rivalries.length);
  const back = move(away);
  check(back);
  assert.ok(
    back.players[sent].career.some(
      (line) => line.clubId === c && line.gp === 12 && line.g === 3 && line.a === 4,
    ),
  );
  assert.deepEqual(x.rivalries(back), rivalries);
  assert.deepEqual(x.rivalOf(back, b), before);
  assert.equal(x.rivalOf(back, a), null);
  const [old] = x.tradesWith(back, c);
  assert.equal(old.note, trade.note);
  assert.ok(back.date >= x.judgeDay(old));
  assert.equal(x.canNote(back, old), false);
  const then = old.players[0][0];
  assert.deepEqual(then.since[0], { gp: 12, g: 3, a: 4, w: 0 });
  for (const key of Object.keys(report).filter((k) => !["seen", "since"].includes(k)))
    assert.deepEqual(then[key], report[key], key);
});
