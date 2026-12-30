const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "lines", "storage", "affiliate", "clubs", "promises"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
const make = (x) =>
  x.setLines(
    x.createLeague({ ...x.defaultConfig(), seed: 1, clubs: 8, playoffClubs: 4, games: 28 }),
    null,
  );
const club = (x, l) => x.clubOf(l, l.user);
const reopen = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
const centre = { unit: "forwards", row: 0, slot: 1 },
  back = { unit: "defence", row: 1, slot: 0 };
const status = (x, l) => x.lineLockStatus(l, club(x, l));
function sheet(x, l) {
  const { lines, players } = x.sheetFor(l, club(x, l));
  assert.equal(new Set(players.map((p) => p.id)).size, 20);
  assert.deepEqual(x.lineProblems(l, l.user, lines), []);
  for (const s of status(x, l))
    if (!s.reason) assert.equal(lines[s.unit][s.row][s.slot], s.playerId);
  return lines;
}
test("#204 Best lines honors player and pair locks, releases them and keeps old saves unchanged", async () => {
  const x = await load(),
    l = make(x),
    base = sheet(x, l);
  assert.deepEqual(status(x, reopen(x, l)), []);
  const d = base.defence[2][1],
    f = base.forwards[3][1];
  let n = x.setLineLock(x.setLineLock(l, centre, f), back, d);
  n = reopen(x, x.setLines(n, null));
  assert.equal(club(x, n).lines, null);
  assert.equal(sheet(x, n).forwards[0][1], f);
  assert.equal(sheet(x, n).defence[1][0], d);
  assert.deepEqual(sheet(x, l), base);
  n = x.setLineLock(x.setLineLock(n, centre, null), back, null);
  assert.equal(club(x, n).lineLocks, undefined);
  assert.deepEqual(sheet(x, reopen(x, n)), base);
  assert.equal(n.rng, l.rng);
});
test("#204 borrowed replacements never take over a lock during an absence", async () => {
  const x = await load(),
    l = make(x),
    id = sheet(x, l).forwards[3][1],
    pinned = x.setLineLock(l, centre, id);
  for (const cause of [
    "Injured",
    "Suspended",
    "Off this roster",
    "On waivers",
    "No longer with this club",
  ]) {
    const n = structuredClone(pinned),
      p = n.players[id];
    if (cause === "Injured") p.injury = { description: "Knee", until: x.addDays(n.date, 10) };
    if (cause === "Suspended") p.suspension = { games: 2 };
    if (cause === "Off this roster") p.status = "minors";
    if (cause === "On waivers")
      n.waivers.push({ playerId: id, clubId: n.user, date: n.date, claims: [] });
    if (cause === "No longer with this club") p.clubId = n.clubs.find((c) => c.id !== n.user).id;
    const r = reopen(x, n);
    assert.equal(status(x, r)[0].reason, cause);
    assert.ok(!sheet(x, r).forwards.flat().includes(id));
    assert.throws(() => x.setLineLock(r, centre, id), /available/);
    r.players[id] = structuredClone(pinned.players[id]);
    r.waivers = [];
    assert.equal(sheet(x, reopen(x, r)).forwards[0][1], id);
  }
  x.retire(pinned, pinned.players[id]);
  assert.deepEqual(status(x, reopen(x, pinned)), []);
});
test("#204 unrelated manual edits preserve return rights, replacing a slot cancels its lock", async () => {
  const x = await load(),
    l = make(x),
    base = sheet(x, l),
    id = base.forwards[0][1];
  const n = x.setLineLock(x.setLines(l, base), centre, id);
  n.players[id].injury = { description: "Hip", until: x.addDays(n.date, 7) };
  for (const replace of [false, true]) {
    const shown = structuredClone(sheet(x, n));
    const k = replace ? 1 : 0;
    [shown.forwards[0][k], shown.forwards[1][k]] = [shown.forwards[1][k], shown.forwards[0][k]];
    const r = reopen(x, x.setLines(n, shown));
    assert.equal(status(x, r).length, replace ? 0 : 1);
    assert.deepEqual(sheet(x, r).forwards, shown.forwards);
    r.players[id].injury = null;
    const healed = sheet(x, reopen(x, r));
    assert.equal(healed.forwards[0][1], replace ? shown.forwards[0][1] : id);
    assert.equal(healed.forwards[0][0], shown.forwards[0][0]);
  }
});
test("#204 rejects damaged, duplicate and incompatible pins, including affiliate saves", async () => {
  const x = await load(),
    l = make(x),
    base = sheet(x, l),
    id = base.forwards[0][1],
    n = x.setLineLock(l, centre, id);
  assert.throws(() => x.setLineLock(n, { ...centre, row: 3 }, id), /Unlock/);
  assert.throws(() => x.setLineLock(n, back, id), /available/);
  assert.throws(() => x.setLineLock(n, centre, base.goalies[0]), /available/);
  assert.throws(() => x.setLineLock(n, { ...centre, row: 4 }, id), /slot/);
  for (const bad of [
    null,
    {},
    [null],
    [{ ...centre, slot: 3, playerId: id }],
    [{ ...centre, playerId: "missing" }],
    [{ ...back, playerId: id }],
    [...club(x, n).lineLocks, { ...centre, playerId: base.forwards[1][0] }],
    [...club(x, n).lineLocks, { ...centre, row: 1, playerId: id }],
  ]) {
    const r = structuredClone(n);
    club(x, r).lineLocks = bad;
    assert.throws(() => reopen(x, r), /locks/);
  }
  const view = x.viewOf(n),
    f = x
      .roster(view, n.user)
      .find((p) => !x.isTryout(p.id) && ["LW", "C", "RW"].includes(p.position));
  const both = reopen(
    x,
    x.throughAffiliate(n, (v) => x.setLineLock(x.setLines(v, null), centre, f.id)),
  );
  assert.equal(sheet(x, x.viewOf(both)).forwards[0][1], f.id);
  assert.equal(sheet(x, both).forwards[0][1], id);
  both.affiliate.benches[n.user].lineLocks[0].row = -1;
  assert.throws(() => reopen(x, both), /AHL/);
});
test("#204 promise repairs cannot displace locked players or put a scratch on special teams", async () => {
  const x = await load();
  let n = make(x);
  const base = sheet(x, n);
  for (const [row, line] of base.forwards.entries())
    for (const [slot, id] of line.entries())
      n = x.setLineLock(n, { unit: "forwards", row, slot }, id);
  const spare = x
    .roster(n, n.user)
    .find((p) => ["C", "LW", "RW"].includes(p.position) && !base.forwards.flat().includes(p.id));
  x.makePromise(n, spare, "powerPlay");
  x.makePromise(n, n.players[base.forwards[3][1]], "line");
  const result = sheet(x, n);
  assert.deepEqual(result.forwards, base.forwards);
  assert.ok(!result.powerPlay.flat().includes(spare.id));
});

test("#204 an AHL manual edit keeps the cover skater legal on special teams across reload", async () => {
  const x = await load(),
    n = make(x),
    v = x.viewOf(n),
    line = sheet(x, v);
  const row = line.forwards.findIndex((unit) => !x.isTryout(unit[1]));
  assert.ok(row >= 0);
  const spot = { ...centre, row },
    id = line.forwards[row][1];
  let r = x.throughAffiliate(n, (v) => x.setLineLock(x.setLines(v, line), spot, id));
  r.players[id].injury = { description: "Knee", until: x.addDays(r.date, 7) };
  const shown = structuredClone(sheet(x, x.viewOf(r))),
    cover = shown.forwards[row][1];
  if (!shown.powerPlay[0].includes(cover)) shown.powerPlay[0][1] = cover;
  r = reopen(
    x,
    x.throughAffiliate(r, (v) => x.setLines(v, shown)),
  );
  assert.deepEqual(sheet(x, x.viewOf(r)).powerPlay[0], shown.powerPlay[0]);
  r.players[id].injury = null;
  assert.equal(sheet(x, x.viewOf(reopen(x, r))).forwards[row][1], id);
});
