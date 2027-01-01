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
                    [
                      "wristAccuracy",
                      "snapPower",
                      "snapAccuracy",
                      "slapPower",
                      "slapAccuracy",
                      "stickChecking",
                      "puckControl",
                      "interception",
                    ].map((k) => ["skater." + k, { kind: "unknown" }]),
                  ),
                },
                {
                  player: s.teams[1].lines.goalies[0],
                  skills: {
                    "goalie.reboundControl": { kind: "unknown" },
                    "goalie.positioning": { kind: "unknown" },
                  },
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
function contest(which, u, check = 75, control = 75, read = 75, far = false, foul = 0.99) {
  const { g, t, p, q, lab } = fixture({});
  const d = g.teams[1].ice[0];
  Object.assign(d, { x: far ? 47 : 37, y: 0, energy: 100, vx: 0, vy: 0, busy: 0, down: 0 });
  Object.assign(p, { vx: 0, vy: 0 });
  d.gifts = { stick: 1 };
  p.gifts = { hands: 1 };
  lab.lookup = compile(base(), {
    version: 2,
    players: [
      {
        player: d.id,
        skills: { "skater.stickChecking": grade(check), "skater.interception": grade(read) },
      },
      { player: p.id, skills: { "skater.puckControl": grade(control) } },
    ],
  });
  g.rng = () => 0.5;
  if (which === "lane") g.send(p, q, t, 0.5);
  const uniforms = which === "lane" ? [u, 0.99, 0.5, 0.5] : [0.1, 0.5, u, foul, 0.5, 0.5];
  let n = 0;
  g.rng = () => uniforms[n++] ?? 0.99;
  if (which === "lane") g.flyPass(g.flight);
  else g.challenge(p);
  return {
    reads: lab.reads,
    failedStick: lab.fouls?.[1],
    called: g.called?.infraction,
    result: lab.contests?.[1][which]?.won ?? null,
    busy: d.busy,
    phase: g.phase,
    draws: n,
    loose: !g.holder && !g.flight,
  };
}
test("matched stick challenges trade one check against one retention input", async (t) => {
  await v.engine();
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 200; i++) {
    const u = (i + 0.5) / 200;
    const rows = [
      [60, 75],
      [90, 75],
      [75, 60],
      [75, 90],
    ].map(([d, p]) => contest("stick", u, d, p));
    for (const [j, row] of rows.entries()) {
      assert.deepEqual(row.reads, { "skater.stickChecking": 1, "skater.puckControl": 1 });
      assert.equal(row.result, Number(row.loose));
      counts[j] += row.result;
    }
    assert.deepEqual(rows[0], rows[3]);
    assert.deepEqual(rows[1], rows[2]);
    assert.deepEqual(contest("stick", u, 60, 60, 90), contest("stick", u, 90, 90, 60));
  }
  assert.ok(counts[0] < counts[1] && counts[2] > counts[3]);
  assert.deepEqual(contest("stick", 0.9, 60, 75), contest("stick", 0.9, 90, 75));
  assert.deepEqual(contest("stick", 0.5, 60, 60, 75, true).reads, {});
  t.diagnostic(JSON.stringify({ stick: counts }));
});
test("lane reaches change disruption only, independent of carrier and stick grades", async (t) => {
  await v.engine();
  const counts = [0, 0];
  for (let i = 0; i < 200; i++) {
    const u = (i + 0.5) / 200;
    for (const [j, read] of [60, 90].entries()) {
      const result = contest("lane", u, 60, 90, read);
      assert.deepEqual(result.reads, { "skater.interception": 1 });
      assert.deepEqual(result, contest("lane", u, 90, 60, read));
      assert.equal(result.result, Number(result.loose));
      counts[j] += result.result;
    }
  }
  assert.ok(counts[0] < counts[1]);
  assert.deepEqual(contest("lane", 0.1, 75, 75, 75, true).reads, {});
  t.diagnostic(JSON.stringify({ lane: counts }));
});
function position(value, state) {
  const { g, p, lab } = fixture({});
  const t = g.teams[1],
    keeper = t.goalie,
    d = g.dir(1);
  lab.lookup = compile(
    base(),
    input(keeper.id, { "goalie.positioning": value ? grade(value) : { kind: "unknown" } }),
  );
  Object.assign(keeper, { x: -87 * d, y: 0, vx: 0, vy: 0, energy: 85 });
  Object.assign(g.puck, { x: (state === "far" ? -10 : -68) * d, y: 17 });
  if (state === "own") g.holder = t.ice[0];
  if (state === "loose") g.holder = null;
  if (state === "flight") g.flight = { kind: "shot", by: p, to: { y: 1 } };
  if (state === "pulled") t.pulled = true;
  g.tend(t, d);
  return {
    reads: lab.reads,
    x: keeper.tx,
    y: keeper.ty,
    pace: keeper.effort,
    energy: keeper.energy,
    vx: keeper.vx,
    vy: keeper.vy,
  };
}
test("goalie targets change only before shots on controlled attacks", async (t) => {
  await v.engine();
  const ref = position(null);
  const gaps = [60, 90].map((v) => {
    const a = position(v);
    assert.deepEqual(a.reads, { "goalie.positioning": 1 });
    assert.deepEqual({ ...a, x: ref.x, y: ref.y, reads: {} }, ref);
    return Math.hypot(a.x - ref.x, a.y - ref.y);
  });
  assert.ok(gaps[1] < gaps[0] && gaps[1] > 0);
  for (const state of ["own", "loose", "far", "flight", "pulled"])
    assert.deepEqual(position(90, state), position(null, state));
  assert.throws(() =>
    compile(
      base(),
      input(base().teams[0].lines.forwards[0][0], { "goalie.positioning": grade(75) }),
    ),
  );
  t.diagnostic(JSON.stringify({ targetGapFeet: gaps }));
});

test("failed stick checks preserve the same foul threshold, queued call and RNG consumption", async () => {
  await v.engine();
  for (const roll of [0, 0.99]) {
    const a = contest("stick", 0.999, 60, 90, 75, false, roll);
    const b = contest("stick", 0.999, 90, 60, 75, false, roll);
    assert.deepEqual(a, b);
    assert.equal(a.failedStick.failed, 1);
    assert.equal(a.failedStick.queued, Number(!roll));
    assert.equal(a.called, roll ? undefined : "Hooking");
  }
});
