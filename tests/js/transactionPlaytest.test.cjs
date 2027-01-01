const test = require("node:test");
const assert = require("node:assert/strict");
test("named move receipts survive rollover, namesakes, reload and retirement", async () => {
  let { l, x, p, q, fa } = await require("./tradeHistoryFixture.cjs")();
  const moves = x.transactionRows(l);
  for (const kind of ["Trade", "Waivers", "Assignment", "Recall", "Extension", "Signing"]) {
    const m = moves.find((r) => r.kind === kind);
    assert.ok(m, kind);
    const parts = x.receiptParts(m);
    assert.equal(parts.map((a) => a.text).join(""), m.text);
    assert.deepEqual(
      parts.flatMap((a) => (a.id ? [a.id] : [])),
      kind === "Trade" ? [p.id, q.id] : [kind === "Signing" ? fa.id : q.id],
    );
  }
  for (let i = 0; i < 605; i++) x.logMove(l, "Club", "Move " + i, l.user);
  const count = x.transactionRows(l).length;
  const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
  l = reload(reload(l));
  const rows = x.transactionRows(l);
  assert.equal(rows.length, count);
  assert.deepEqual(
    rows.slice(-moves.length).map((r) => r.participants),
    moves.map((r) => r.participants),
  );
  const receipt = rows.find((r) => r.kind === "Trade");
  delete l.players[p.id];
  assert.deepEqual(
    x
      .receiptParts(receipt)
      .filter((a) => l.players[a.id])
      .map((a) => a.id),
    [q.id],
  );
  assert.equal(x.validHistory([{ ...receipt, participants: [null] }]), false);
});

test("#291 tracked picks retain their actual identity without an NHL game, including archived receipts", async () => {
  const f = "../../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "clubs", "core", "season", "transactions", "storage", "market"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 26,
    clubs: 8,
    games: 28,
    playoffClubs: 4,
  });
  const [a, b, c] = Object.values(l.players).filter((p) => p.status === "pool");
  const id = l.clubs.find((c) => c.id !== l.user).id;
  for (const [i, p] of [a, b, c].entries()) {
    const pick = { clubId: id, round: 2, overall: 9 + i, pickId: "test-" + i };
    Object.assign(p, {
      status: "free",
      clubId: null,
      birth: "2002-03-01",
      potential: 50,
      drafted: { clubId: id, year: l.season + 1, round: 2, overall: pick.overall },
    });
    if (i === 0) {
      x.logTrackedSelection(l, pick, p);
      for (let j = 0; j < 601; j++) x.logMove(l, "Club", "Move " + j, id);
    } else if (i === 1) x.logTrackedSelection(l, pick, p);
    else {
      p.name = a.name;
      x.logMove(l, "Draft", "11. " + p.name, id);
    }
  }
  assert.equal(l.earlierMoves[0].asset.playerId, a.id);
  const reload = (n) => x.checkLeague(JSON.parse(JSON.stringify(n)));
  // The earlier contract-expiry pass uses the same identity rule.
  const july = structuredClone(l);
  july.players[a.id].birth = "1980-03-01";
  x.retirements(july);
  assert.equal(reload(july).players[a.id]?.status, "retired");
  const missing = structuredClone(l);
  delete missing.players[a.id];
  assert.equal(reload(missing).players[a.id], undefined);
  l.phase = "Free agency";
  l.date = x.addDays(x.seasonDates(l.season).camp, -1);
  l.history = [
    {
      year: l.season,
      champion: l.user,
      awards: [],
      standings: l.clubs.map((c) => ({ clubId: c.id, gp: 28, pts: 30 })),
    },
  ];
  const control = structuredClone(l);
  for (const m of [...control.moves, ...control.earlierMoves]) delete m.asset;
  const camp = async (n) => (await x.advance(n, { info: { id: n.engine } }, "day")).league;
  const actual = await camp(l),
    before = await camp(control);
  assert.equal(actual.phase, "Training camp");
  assert.equal(actual.rng, before.rng);
  assert.deepEqual(actual.schedule, before.schedule);
  const opened = reload(actual);
  for (const p of [a, b]) {
    const saved = opened.players[p.id];
    assert.equal(saved?.status, "retired");
    assert.equal(saved.clubId, null);
    assert.equal(saved.name, p.name);
    assert.deepEqual(saved.drafted, p.drafted);
    assert.equal(saved.career.length, 0);
    assert.equal(saved.totals?.regular, undefined);
    assert.ok(x.canTalk(opened, saved, l.user));
    assert.equal(before.players[p.id], undefined);
    delete actual.players[p.id];
  }
  assert.equal(opened.players[c.id], undefined);
  assert.deepEqual(actual.players, before.players);
});
