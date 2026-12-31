const test = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/";
const saved = (name) => require("../fixtures/engine/blue-line-live-0.29.0-" + name + ".json");
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// Independently read the slot at each actual 0.29 TOI write, before any later
// exchanges, expiry or whistle in the same tick. Do not infer from sampled frames.
function observe(game) {
  const players = {};
  for (const t of game.teams)
    for (const p of t.roster) {
      const counts = (players[p.id] = {
        even: Array(7).fill(0),
        pp: Array(7).fill(0),
        pk: Array(7).fill(0),
      });
      let toi = p.stat.toi;
      Object.defineProperty(p.stat, "toi", {
        get: () => toi,
        set(v) {
          toi = v;
          const edge = t.count - game.teams[1 - t.i].count;
          counts[edge === 0 ? "even" : edge > 0 ? "pp" : "pk"][p.goalie ? 6 : p.slot]++;
        },
      });
    }
  return players;
}

test("0.31 accounts for every active slot without changing 0.29 playback", async (t) => {
  const { LiveMatch: Prior } = await import(root + "engine/frozen/live-0.29.0/live.mts");
  // Compare the recorded trajectory before 0.33 changed zone entry decisions.
  const { LiveMatch } = await import("../../src/renderer/sim/engine/frozen/live-0.32.0/live.mts");
  const { engineFor } = await import(root + "engine/registry.mts");
  const { digest } = await import(root + "engine/digest.mts");
  let extra = 0,
    pp = 0,
    pk = 0,
    frames = 0,
    random = 0,
    players = 0,
    changes = 0;
  for (const name of ["receiver", "overtime", "playoff", "shootout", "power-play"]) {
    const fixture = saved(name);
    const old = new Prior(structuredClone(fixture.setup), true),
      game = new LiveMatch(structuredClone(fixture.setup), true);
    const expected = observe(old);
    const draws = [],
      log = [];
    const before = old.rng,
      after = game.rng;
    old.rng = () => {
      const v = before();
      draws.push(v);
      return v;
    };
    let cursor = 0;
    game.rng = () => {
      const v = after();
      assert.equal(v, draws[cursor++]);
      return v;
    };
    for (let tick = 500; !old.done; tick += 500) {
      for (const m of [old, game]) m.run(tick, () => {});
      assert.equal(cursor, draws.length);
      random += cursor;
      cursor = draws.length = 0;
      const batch = old.take();
      assert.deepEqual(game.take(), batch);
      frames += batch.frames.length;
      log.push(...batch.events);
    }
    const prev = old.report(engineFor(fixture.engine).info, log);
    const now = game.report(engineFor({ id: "blue-line-live", version: "0.32.0" }).info, log);
    const { pressureTrace, slotTime, engine: info, ...rest } = now;
    assert.equal(pressureTrace.version, 1);
    assert.equal(info.version, "0.32.0");
    assert.equal(slotTime.version, 1);
    assert.deepEqual({ ...rest, engine: prev.engine }, prev);
    assert.equal(digest(now), digest(prev));
    assert.equal(now.finish, fixture.report.finish);
    for (const [id, stat] of Object.entries(now.final.players)) {
      players++;
      const row = slotTime.players[id];
      for (const k of ["even", "pp", "pk"])
        assert.deepEqual(
          row[k],
          expected[id][k].map((n) => n / 10),
        );
      assert.equal(Math.round(sum(Object.values(row).flat()) * 10), Math.round(stat.toi * 10));
      if (!sum(Object.values(row).map((a) => a[6]))) {
        for (const k of ["pp", "pk"])
          assert.equal(Math.round(sum(row[k]) * 10), Math.round(stat[k + "Toi"] * 10));
      }
      extra += sum(Object.values(row).map((a) => a[5]));
      pp += sum(row.pp);
      pk += sum(row.pk);
      if (row.even.filter(Boolean).length > 1) changes++;
    }
  }
  t.diagnostic(JSON.stringify({ frames, random, players, extra, pp, pk, changes }));
  assert.ok(pp > 0 && pk > 0 && extra > 0 && changes > 0);
});

test("coached result, tracked replay and saved slot time agree, old archives stay absent", async () => {
  const { archive, verify } = await import(root + "franchise/replay.mts");
  const { engineFor } = await import(root + "engine/registry.mts");
  const fix = saved("coached"),
    { setup, log } = fix;
  const quick = await engineFor({ id: "blue-line-live", version: "0.32.0" }).result(setup, log);
  const session = await engineFor({ id: "blue-line-live", version: "0.32.0" }).open(setup, log);
  await session.advance(Infinity);
  assert.deepEqual(session.report().slotTime, quick.slotTime);
  session.close();
  const save = (r) =>
    JSON.parse(
      JSON.stringify(
        archive(
          { id: "test", season: 1 },
          { id: setup.matchId, date: "2026-01-01" },
          setup,
          log,
          r,
        ),
      ),
    );
  const current = save(quick);
  const old = save(await engineFor(fix.engine).result(setup, log));
  assert.equal("slotTime" in old, false);
  assert.equal(current.digest, old.digest);
  assert.deepEqual(current.slotTime, quick.slotTime);
  assert.equal((await verify(current, engineFor)).info.version, "0.32.0");
  assert.equal((await verify(old, engineFor)).info.version, "0.29.0");
});
