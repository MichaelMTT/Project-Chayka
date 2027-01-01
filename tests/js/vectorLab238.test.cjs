const test = require("node:test"),
  assert = require("node:assert/strict");
const { setupOf, digest } = require("../../scripts/realism-moments-169.mjs");
const { startOf } = require("../../scripts/realism-situation-moments-169.mjs");
const { netView } = require("../../src/renderer/engine/rules.mts");
const { liveEngine } = require("../../src/renderer/sim/engine/liveEngine.mts");
const v = require("../../scripts/vectorLab238.mjs");
const { compile, vectorVersion } = require("../../scripts/skillVector238.mts");
const grade = (value) => ({ kind: "fictional-prior", value, low: value - 5, high: value + 5 });
const input = (player, skills) => ({ version: 2, players: [{ player, skills }] });
const base = () => setupOf("base", 23812);
test("vectors reject manufactured measurements, duplicates, goalie mixing and aggregate bonuses", () => {
  const s = base(),
    team = s.teams[0],
    id = team.lines.forwards[0][0],
    ok = input(id, { "skater.passing": grade(70) });
  const fn = compile(s, ok);
  ok.players[0].skills["skater.passing"].value = 99;
  assert.equal(fn(id, "skater.passing"), 70);
  for (const bad of [
    { version: 1, players: [] },
    { version: 2, players: [...ok.players, ...ok.players] },
    input(team.lines.goalies[0], {}),
    input("unknown", {}),
    input(id, { overall: grade(70) }),
    input(id, { "goalie.glove": grade(70) }),
    ...[
      { kind: "unknown", value: 80 },
      { ...grade(66), kind: "direct" },
      grade(99),
      grade(NaN),
      { ...grade(70), low: 70 },
    ].map((g) => input(id, { "skater.passing": g })),
  ])
    assert.throws(() => compile(s, bad));
});
function fixture(skills) {
  const s = base();
  const lab = { rows: [], attempts: 0, input: null, reads: {} };
  const g = new v.LiveMatch(s, false, lab),
    [t, foe] = g.teams,
    p = t.ice[0],
    q = t.ice[1];
  lab.lookup = compile(s, input(p.id, skills));
  Object.assign(p, { x: 35, y: 0, energy: 100 });
  Object.assign(q, { x: 65, y: 0, vx: 0, vy: 0 });
  Object.assign(g.puck, { x: 35, y: 0 });
  g.holder = p;
  g.rebound = 0;
  g.clock = 5000;
  g.phase = "play";
  for (const d of foe.ice) Object.assign(d, { x: 0, y: 30 });
  return { lab, g, t, p, q };
}
function fire(skills, u, type = "Wrist shot", x = 35) {
  const { g, t, p, lab } = fixture(skills);
  p.x = g.puck.x = x;
  let n = 0;
  g.rng = () => (n++ === 0 ? 0.999 : u);
  g.fire(p, t, type, 0.25, netView(p, g.dir(0)), false);
  const f = g.flight;
  return {
    result: { outcome: f.outcome, ticks: f.end - f.start, to: f.to, xg: f.xg },
    reads: lab.reads,
  };
}
test("matched wrists isolate conditional miss from speed, without changing other shot types", async (t) => {
  await v.engine();
  const counts = [];
  for (const value of [60, 90]) {
    let misses = 0;
    const acc = { "skater.wristAccuracy": grade(value) };
    for (let i = 0; i < 200; i++) {
      const a = fire(acc, (i + 0.5) / 200);
      assert.deepEqual(a.reads, { "skater.wristAccuracy": 1 });
      misses += Number(a.result.outcome === "missed");
    }
    counts.push(misses);
    const power = { "skater.wristPower": grade(value) };
    for (const type of ["Slap shot", "Snap shot", "Tip", "One-timer", "Backhand"])
      assert.deepEqual(fire({ ...acc, ...power }, 0.8, type), fire({}, 0.8, type));
  }
  const slow = fire({ "skater.wristPower": grade(60) }, 0.9).result,
    fast = fire({ "skater.wristPower": grade(90) }, 0.9).result;
  assert.ok(slow.ticks > fast.ticks);
  assert.deepEqual({ ...slow, ticks: fast.ticks }, fast);
  assert.deepEqual(fire({ "skater.wristAccuracy": grade(90) }, 0.9).result, fire({}, 0.9).result);
  assert.ok(counts[0] > counts[1]);
  t.diagnostic(JSON.stringify({ misses: counts, flight: [slow.ticks, fast.ticks] }));
});
test("passing changes lateral placement alone, with assignment and energy applied once", async (t) => {
  await v.engine();
  const offsets = [];
  for (const value of [60, 90]) {
    const { p, q, t: team, g, lab } = fixture({ "skater.passing": grade(value) });
    p.gifts = { tape: 1 };
    g.rng = () => 0.7;
    g.send(p, q, team, 0.2);
    assert.equal(g.flight.to, q);
    assert.equal(g.flight.at.x, q.x);
    assert.deepEqual(lab.reads, { "skater.passing": 1 });
    offsets.push(Math.abs(g.flight.at.y - q.y));
  }
  assert.ok(offsets[0] > offsets[1]);
  const { p, g, lab } = fixture({});
  p.slot = 3;
  p.energy = 55;
  for (const assigned of [3, -1]) {
    p.assign(assigned);
    for (const [id, key] of [
      ["passing", "passing"],
      ["blocking", "defence"],
      ["shotVolume", "shooting"],
      ["wristAccuracy", "shooting"],
    ]) {
      lab.lookup = () => p.sheet.ratings[key];
      assert.equal(g.skill(p, id, key), p.r(key));
    }
  }
  t.diagnostic(JSON.stringify({ offsets }));
});
test("all 33 pinned games replay with absent or explicitly unknown skills", async () => {
  for (const [f, make] of [
    [require("../fixtures/realism/169-moments.json"), (m) => setupOf(m.scenario, m.seed)],
    [require("../fixtures/realism/169-situations.json"), startOf],
  ]) {
    for (const [i, m] of f.moments.entries()) {
      const s = make(m),
        before = JSON.stringify(s),
        id = s.teams[0].lines.forwards[0][0];
      const g = await v.play(
        s,
        m.commands,
        i % 2
          ? {
              version: 2,
              players: [
                {
                  player: id,
                  skills: Object.fromEntries(
                    ["wristAccuracy", "snapPower", "snapAccuracy", "slapPower", "slapAccuracy"].map(
                      (k) => ["skater." + k, { kind: "unknown" }],
                    ),
                  ),
                },
                {
                  player: s.teams[1].lines.goalies[0],
                  skills: { "goalie.reboundControl": { kind: "unknown" } },
                },
              ],
            }
          : undefined,
      );
      assert.equal(digest(g), m.digest);
      assert.equal(g.exposure.differences, 0);
      assert.equal(g.exposure.postHornTicks, 0);
      assert.deepEqual(g.reads, {});
      assert.equal(g.report.engine.version, vectorVersion);
      assert.equal(JSON.stringify(s), before);
    }
  }
  assert.equal(liveEngine.info.version, "0.35.0");
});
test("paired vector replay retains old sheet accounting but flags a zero-clock restart", async () => {
  const s = base();
  s.seed = 23883;
  const vector = {
    version: 2,
    players: s.teams[0].lines.forwards[0].map((player) => ({
      player,
      skills: { "skater.passing": { kind: "fictional-prior", value: 65, low: 53, high: 77 } },
    })),
  };
  const saved = v.record(s, [], vector);
  const a = await v.play(s, [], vector),
    b = await v.replay(saved);
  for (const bad of [{ vector: undefined }, { engine: "0.35.0" }, { pin: "unverified" }])
    assert.throws(() => v.replay(JSON.stringify({ ...JSON.parse(saved), ...bad })));
  assert.deepEqual(a.reads, b.reads);
  assert.equal(digest(a), digest(b));
  assert.equal(a.exposure.postHornTicks, 1);
  assert.equal(a.exposure.differences, 0);
  assert.equal(a.shifts.filter((x) => x.postHorn)[0].period, 2);
});

test("snap and slap accuracy and velocity each affect their own release only", async (t) => {
  await v.engine();
  for (const family of ["snap", "slap"]) {
    const type = family === "snap" ? "Snap shot" : "Slap shot";
    const accuracy = "skater." + family + "Accuracy",
      power = "skater." + family + "Power";
    const misses = [],
      ticks = [];
    for (const value of [60, 90]) {
      const acc = { [accuracy]: grade(value) },
        vel = { [power]: grade(value) };
      let n = 0;
      for (let i = 0; i < 200; i++) {
        const r = fire(acc, (i + 0.5) / 200, type);
        assert.deepEqual(r.reads, { [accuracy]: 1 });
        n += Number(r.result.outcome === "missed");
      }
      misses.push(n);
      const standard = fire({}, 0.9, type).result;
      const faster = fire(vel, 0.9, type);
      assert.deepEqual(faster.reads, { [power]: 1 });
      assert.deepEqual({ ...faster.result, ticks: standard.ticks }, standard);
      ticks.push(faster.result.ticks);
      assert.deepEqual(fire(acc, 0.9, type).result, standard);
      assert.deepEqual(fire({ ...vel, ...acc }, 0.9, type).result, faster.result);
      for (const other of [
        "Snap shot",
        "Slap shot",
        "Wrist shot",
        "Tip",
        "One-timer",
        "Backhand",
      ].filter((x) => x !== type))
        assert.deepEqual(fire({ ...vel, ...acc }, 0.8, other), fire({}, 0.8, other));
    }
    assert.ok(misses[1] < misses[0]);
    const distances = [25, 30, 35, 40, 45, 50, 55, 60, 65, 70];
    const pairs = distances.map((x) =>
      [60, 90].map((v) => fire({ [power]: grade(v) }, 0.9, type, x).result.ticks),
    );
    assert.ok(pairs.every(([slow, fast]) => fast <= slow));
    const quicker = pairs.filter(([slow, fast]) => fast < slow).length;
    assert.ok(quicker > 0);
    t.diagnostic(JSON.stringify({ type, misses, ticks, quicker }));
  }
});
function save(value, u, cover = 0.99, miss = false) {
  const { g, t, p, lab } = fixture({});
  const keeper = g.teams[1].goalie;
  keeper.energy = 100;
  keeper.gifts = { smother: 1 };
  lab.lookup = compile(
    base(),
    input(keeper.id, {
      "goalie.reboundControl": value === null ? { kind: "unknown" } : grade(value),
    }),
  );
  let n = 0;
  g.rng = () => (n++ === 0 ? 0.99 : miss ? 0.01 : 0.8);
  g.fire(p, t, "Snap shot", 0.25, netView(p, g.dir(0)), false);
  const a = g.flight;
  assert.equal(a.outcome, miss ? "missed" : "saved");
  g.tick = a.end;
  let j = 0;
  g.rng = () => [0.99, cover, u][j++] ?? 0.55;
  g.flyShot(a);
  return {
    evidence: lab.rows[0],
    reads: lab.reads,
    rebounds: lab.rebounds,
    central: g.rebound > g.tick,
    side: Math.abs(g.puck.vy),
    phase: g.phase,
  };
}
test("goalie rebound direction starts only on a live uncovered save", async (t) => {
  await v.engine();
  const s = base(),
    team = s.teams[0],
    key = "goalie.reboundControl";
  assert.throws(() => compile(s, input(team.lines.forwards[0][0], { [key]: grade(75) })));
  assert.throws(() =>
    compile(s, input(team.lines.goalies[0], { [key]: grade(75), "skater.slapPower": grade(85) })),
  );
  const totals = [0, 0];
  for (let i = 0; i < 200; i++) {
    const u = (i + 0.5) / 200;
    const pair = [60, 90].map((v) => save(v, u));
    assert.deepEqual(pair[0].evidence, pair[1].evidence);
    for (const [index, x] of pair.entries()) {
      assert.deepEqual(x.reads, { [key]: 1 });
      assert.equal(x.rebounds[1].eligible, 1);
      assert.equal(x.rebounds[0].eligible, 0);
      assert.equal(x.central, x.side < 20);
      totals[index] += Number(x.central);
    }
  }
  assert.ok(totals[0] > totals[1]);
  for (const args of [
    [0.5, 0.05],
    [0.5, 0.99, true],
  ]) {
    const a = save(60, ...args);
    assert.deepEqual(a, save(90, ...args));
    assert.deepEqual(a.reads, {});
    assert.equal(a.rebounds, undefined);
  }
  assert.deepEqual(save(null, 0.2).reads, {});
  t.diagnostic(JSON.stringify({ central: totals }));
});
