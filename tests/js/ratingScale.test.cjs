const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    await import("../../src/renderer/engine/curve.mts"),
    ...(await Promise.all(
      ["core", "create", "lines", "importer", "upgrade", "market", "backups"].map(
        (n) => import(f + "franchise/" + n + ".mts"),
      ),
    )),
    await import(f + "engine/registry.mts"),
  );
const league = (x, seed) => x.createLeague({ ...x.defaultConfig(), seed });
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
/** A league as version 0.1 would have stored it */
const older = (x, l) => {
  const old = structuredClone(l);
  old.schema = 3;
  for (const p of Object.values(old.players)) {
    const by = Math.round(x.qualityOf(x.overall(p))) - x.overall(p);
    p.ratings = x.moved(p.ratings, p.position, by);
    p.potential = Math.round(x.qualityOf(p.potential));
  }
  return old;
};

test("the curve goes both ways, never falls and keeps its fixed points", async () => {
  const x = await load();
  for (let v = 0; v < 100; v++) {
    assert.ok(Math.abs(x.qualityOf(x.ratingFor(v)) - v) < 1e-9);
    assert.ok(x.ratingFor(v + 1) > x.ratingFor(v));
  }
  // Stored careers were converted with these. A new curve needs its own conversion.
  assert.deepEqual(
    [60, 70, 76, 78, 80, 85, 90, 95].map((v) => Math.round(x.ratingFor(v))),
    [60, 70, 77, 81, 84, 88, 91, 95],
  );
});
test("the four lines of a new league average 88, 84, 80 and 77", async () => {
  const x = await load(),
    lines = [[], [], [], []];
  for (const seed of [1, 2, 3, 4]) {
    const l = league(x, seed);
    for (const c of l.clubs)
      x.sheetFor(l, c).lines.forwards.forEach((line, i) =>
        lines[i].push(...line.map((id) => x.overall(l.players[id]))),
      );
  }
  const got = lines.map(mean);
  assert.ok(got[0] >= 88, `${got[0]}`);
  [84, 80, 77].forEach((want, i) => assert.ok(Math.abs(got[i + 1] - want) < 0.7, `${got}`));
});
test("engine 0.5.0 plays a game as 0.4.0 did with the older numbers", async () => {
  const x = await load(),
    l = league(x, 5);
  const now = { ...x.setupFor(l, l.schedule[3]), seed: 99 },
    was = structuredClone(now);
  for (const t of was.teams) for (const p of t.players) p.ratings = x.played(p.ratings, p.position);
  const [before, after] = ["0.4.0", "0.5.0"].map((version) =>
    x.engineFor({ id: "blue-line-live", version }),
  );
  assert.deepEqual((await after.result(now)).final, (await before.result(was)).final);
});
test("an older career is converted once, with everyone in the same order and on the same pay", async () => {
  const x = await load(),
    old = older(x, league(x, 6));
  const copy = JSON.stringify(old),
    n = x.upgrade(old);
  assert.equal(JSON.stringify(old), copy, "the stored career was touched");
  assert.equal(n.schema, 16);
  assert.equal(x.upgrade(n), n);
  const list = Object.values(old.players).map((p) => ({ p, q: n.players[p.id] }));
  for (const { p, q } of list) {
    assert.equal(x.overall(q), Math.round(x.ratingFor(x.overall(p))));
    assert.ok(q.potential >= x.overall(q));
    // Rounding is the only thing that may change what a player is worth.
    assert.ok(Math.abs(x.quality(q) - x.overall(p)) < 0.6, p.name);
    assert.deepEqual(q.contract, p.contract);
    q.growth.forEach((g, i) =>
      assert.equal(g.overall, Math.round(x.ratingFor(p.growth[i].overall))),
    );
  }
  list.sort((a, b) => x.overall(a.p) - x.overall(b.p));
  for (let i = 1; i < list.length; i++)
    assert.ok(x.overall(list[i].q) >= x.overall(list[i - 1].q) || i === 0);
  assert.match(n.news[0].title, /Ratings/);
});
test("the copy from before a conversion is never cleaned up", async () => {
  const { makeBackup, expired } = await load();
  const l = (season) => ({ id: "bl-a", date: `${season}-10-01`, season, phase: "x" });
  const first = makeBackup(l(2026), "converted", 1);
  const rest = Array.from({ length: 40 }, (_, i) => makeBackup(l(2027 + i), "calendar", 2 + i));
  const gone = expired([first, ...rest]);
  assert.ok(!gone.includes(first.key));
  assert.equal(gone.length, 30);
});
test("a roster file from 0.1 comes in on the new scale and a new one stays as it is", async () => {
  const x = await load(),
    l = league(x, 7),
    file = x.rosterFileFrom(l);
  const read = (v) => x.readRosterFile(JSON.stringify(v), "a.json").file.players;
  assert.equal(file.version, 2);
  const now = read(file),
    was = read(x.rosterFileFrom(older(x, l)) && { ...x.rosterFileFrom(older(x, l)), version: 1 });
  now.forEach((p, i) => {
    assert.deepEqual(p.ratings, file.players[i].ratings);
    const gap = x.overallAs(p.ratings, p.position) - x.overallAs(was[i].ratings, p.position);
    assert.ok(Math.abs(gap) <= 1, `${p.name} ${gap}`);
  });
});
