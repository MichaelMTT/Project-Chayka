const test = require("node:test");
const assert = require("node:assert/strict");
const model = import("../../src/renderer/career/standalone.mts");
test("original clubs, unique players, home and away round robin", async () => {
  const m = await model,
    c = m.newCareer("nor", 42);
  assert.equal(c.clubs.length, 6);
  assert.equal(c.players.length, 120);
  assert.equal(new Set(c.players.map((p) => p.id)).size, 120);
  assert.equal(c.fixtures.length, 30);
  const pairs = new Set(c.fixtures.map((f) => f.home + ":" + f.away));
  assert.equal(pairs.size, 30);
  for (let day = 1; day <= 10; day++) {
    const games = c.fixtures.filter((f) => f.day === day);
    assert.equal(games.length, 3);
    assert.equal(new Set(games.flatMap((g) => [g.home, g.away])).size, 6);
  }
});
test("watching and instant simulation use exactly the same deterministic result", async () => {
  const m = await model,
    c = m.newCareer("nor", 142),
    f = c.fixtures[0];
  const a = m.simulate(c, f),
    b = m.simulate(c, f);
  assert.deepEqual(a, b);
  assert.equal(a.frames.at(-1).phase, "final");
  assert.equal(a.frames.at(-1).home, a.result.home);
  assert.equal(a.frames.at(-1).away, a.result.away);
  assert.notEqual(a.result.home, a.result.away);
  assert.ok(a.frames.every((x, i) => i === 0 || x.time >= a.frames[i - 1].time));
  const after = m.commitResult(c, f, a.result);
  assert.equal(after.results.length, 1);
  assert.equal(c.results.length, 0);
  assert.throws(() => m.commitResult(after, f, a.result), /already/);
  assert.throws(
    () => m.commitResult(c, f, { ...a.result, home: a.result.home + 1 }),
    /does not match/,
  );
  assert.throws(
    () => m.commitResult(c, c.fixtures[3], m.simulate(c, c.fixtures[3]).result),
    /schedule/,
  );
});
test("season progression, standings and save round-trip", async () => {
  const m = await model;
  let c = m.newCareer("nor", 321);
  while (m.nextDay(c) !== null) c = m.completeDay(c);
  assert.equal(c.results.length, 30);
  assert.equal(
    m.standings(c).reduce((n, r) => n + r.w, 0),
    30,
  );
  assert.equal(
    m.standings(c).reduce((n, r) => n + r.gf - r.ga, 0),
    0,
  );
  assert.ok(m.standings(c).every((r) => r.gp === 10 && r.pts === 2 * r.w + r.otl));
  assert.deepEqual(m.readCareer(JSON.stringify(c)), c);
  assert.throws(
    () => m.readCareer(JSON.stringify({ ...c, results: [...c.results, c.results[0]] })),
    /Invalid/,
  );
});
test("goal logs, overtime and shootout accounting stay consistent across seeds", async () => {
  const m = await model,
    finishes = new Set();
  let totalShots = 0,
    games = 0;
  for (let seed = 0; seed < 20; seed++) {
    const c = m.newCareer("nor", seed);
    for (const f of c.fixtures) {
      const { result: r, frames } = m.simulate(c, f);
      games++;
      totalShots += r.homeShots + r.awayShots;
      finishes.add(r.finish);
      assert.notEqual(r.home, r.away);
      assert.equal(r.goals.length, r.home + r.away - (r.finish === "SO" ? 1 : 0));
      assert.ok(r.homeShots >= r.goals.filter((g) => g.clubId === f.home).length);
      assert.ok(r.awayShots >= r.goals.filter((g) => g.clubId === f.away).length);
      assert.ok(frames.at(-1).time <= 3900);
    }
  }
  assert.deepEqual([...finishes].sort(), ["OT", "REG", "SO"]);
  assert.ok(totalShots / games > 40 && totalShots / games < 85);
});
test("tactical changes never mutate prior campaign results", async () => {
  const m = await model,
    c = m.completeDay(m.newCareer("nor", 19));
  const next = m.setTactic(c, "Pressure");
  assert.equal(next.tactics.nor, "Pressure");
  assert.equal(c.tactics.nor, "Balanced");
  assert.deepEqual(next.results, c.results);
  assert.deepEqual(m.readCareer(JSON.stringify(next)), next);
});
