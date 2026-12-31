const test = require("node:test"),
  assert = require("node:assert/strict");
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "transactions", "storage", "office", "importer", "season"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    seed: 26,
  });
  const p = Object.values(l.players).find((p) => p.status === "free" && x.twoWayEligible(l, p));
  const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
  return { l, x, p, reload };
}

test("old saves retain only recorded receipts and new transactions stay searchable after rollover and reload", async () => {
  const { l, x, p, reload } = await setup();
  delete l.earlierMoves;
  l.moves = [];
  const initial = reload(l);
  assert.deepEqual(x.transactionRows(initial), []);
  const c = l.clubs[0],
    d = l.clubs[1];
  x.logMove(initial, "Trade", p.name + " for 2028 round 3", c.id, d.id);
  for (let i = 1; i <= 610; i++) x.logMove(initial, "Assignment", "Move " + i, d.id);
  const reopened = reload(initial),
    rows = x.transactionRows(reopened);
  assert.equal(rows.length, 611);
  assert.equal(reopened.moves.length, 600);
  assert.equal(rows[0].text, "Move 610");
  assert.equal(new Set(rows.map((r) => r.text)).size, 611);
  const first = rows.at(-1);
  assert.equal(first.kind, "Trade");
  assert.deepEqual(first.clubs, [c.id, d.id]);
  for (const s of [p.name, "2028 round 3", c.short, x.clubName(d), l.date])
    assert.ok(first.search.includes(s));
  assert.equal(x.peopleIn(x.nameIndex(reopened), first.text)[0].id, p.id);
  reopened.players["other"] = { ...p, id: "other" };
  assert.deepEqual(x.peopleIn(x.nameIndex(reopened), first.text), []);
  reopened.earlierMoves[0].text = null;
  assert.throws(() => reload(reopened));
});
