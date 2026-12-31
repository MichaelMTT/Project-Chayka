const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "create",
        "core",
        "lines",
        "lineupPresets",
        "unitLines",
        "storage",
        "affiliate",
        "positions",
      ].map((name) => import("../../src/renderer/sim/franchise/" + name + ".mts")),
    )),
  );
const league = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 1 });
const club = (x, l) => x.clubOf(l, l.user);
const sheet = (x, l) => x.sheetFor(l, club(x, l)).lines;
const reopen = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));

test("short units derive for schema 15, carry edited players through reload and remain independent on both benches", async () => {
  const x = await load(),
    l = league(x);
  const old = x.setLines(l, sheet(x, l));
  old.schema = 15;
  for (const key of x.shortKeys) delete club(x, old).lines[key];
  const next = reopen(x, old);
  assert.equal(next.schema, 17);
  assert.deepEqual(reopen(x, next), next);
  const edit = (n) => {
    const before = sheet(x, n);
    const lines = structuredClone(before);
    for (const key of x.shortKeys) {
      assert.equal(lines[key].length, 2);
      const [a, b] = lines[key];
      assert.equal(a.length, x.shortUnits[key].spots.length);
      [a[0], b[0]] = [b[0], a[0]];
    }
    const after = x.setLines(n, lines);
    assert.deepEqual(sheet(x, after), lines);
    assert.deepEqual(sheet(x, n), before);
    return after;
  };
  const own = reopen(x, edit(next));
  const saved = sheet(x, own);
  const farm = reopen(x, x.throughAffiliate(own, edit));
  assert.deepEqual(sheet(x, farm), saved);
  assert.deepEqual(sheet(x, x.viewOf(farm)), farm.affiliate.benches[farm.user].lines);
  for (const key of x.shortKeys) {
    const broken = structuredClone(farm);
    const [row] = club(x, broken).lines[key];
    row[0] = row[1];
    assert.throws(() => reopen(x, broken), /lineup/);
    const bad = structuredClone(farm);
    bad.affiliate.benches[bad.user].lines[key] = [null, null];
    assert.throws(() => reopen(x, bad));
  }
});

test("short units keep temporary cover until the locked skater returns", async () => {
  const x = await load(),
    l = league(x),
    before = sheet(x, l);
  const id = before.threeOnThree[0][0];
  const n = x.setLineLock(x.setLines(l, before), { unit: "forwards", row: 0, slot: 1 }, id);
  n.players[id].injury = { description: "Knee", until: x.addDays(n.date, 5) };
  const shown = sheet(x, n);
  assert.ok(!x.deployments(shown).flat().includes(id));
  assert.deepEqual(x.lineProblems(n, n.user, shown), []);
  const saved = reopen(x, x.setLines(n, shown));
  assert.deepEqual(sheet(x, saved), shown);
  saved.players[id].injury = null;
  assert.deepEqual(sheet(x, saved), before);
});

test("Best lines and each preset use listed positions before stronger out-of-position players, including dual-position cover", async () => {
  const x = await load(),
    l = league(x);
  const c = club(x, l);
  const ready = x.roster(l, c.id).filter((p) => x.available(l, p));
  const wing = ready.find((p) => p.position === "RW");
  for (const key of Object.keys(wing.ratings)) wing.ratings[key] = 30;
  const verify = (lines) => {
    assert.deepEqual(x.lineProblems(l, c.id, lines), []);
    for (const unit of ["forwards", "defence"])
      for (const row of lines[unit])
        row.forEach((id, i) =>
          assert.ok(x.atPosition(l.players[id], x.slots[unit][i]), id + " as " + x.slots[unit][i]),
        );
  };
  verify(x.bestLines(l, c));
  for (const preset of x.lineupPresets) verify(x.previewPreset(l, preset).lines);
  // The only way to dress four right wings now is to move the top centre off the draw.
  const top = ready.find((p) => p.position === "C");
  top.alternate = "RW";
  wing.position = "LW";
  const lines = x.bestLines(l, c);
  verify(lines);
  assert.ok(lines.forwards.some((row) => row[2] === top.id));
  assert.equal(x.sheetFor(l, c).players.find((p) => p.id === top.id).alternate, "RW");
});
