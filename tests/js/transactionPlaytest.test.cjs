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
