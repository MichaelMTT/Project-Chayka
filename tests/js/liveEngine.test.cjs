const test = require("node:test"),
  assert = require("node:assert/strict");
const ready = Promise.all([
  import("../../scripts/simlab.mjs"),
  import("../../src/renderer/sim/engine/liveEngine.mts"),
]);
test("live engine matches headless replay, including coaching and frame integrity", async () => {
  const [{ setup }, { liveEngine: e }] = await ready;
  const input = setup(3),
    before = structuredClone(input),
    g = await e.open(input);
  const b = await g.advance(10);
  assert.equal(b.frames.length, 101);
  assert.equal(b.states[0].t, 0);
  const tape = [];
  for (const command of [
    { type: "tactics", tactics: { shooting: "Shoot more", forecheck: "2-1-2" } },
    { type: "timeout" },
    { type: "goalie", playerId: input.teams[0].lines.goalies[1] },
  ]) {
    const r = await g.send("home", command);
    assert.equal(r.status, "accepted");
    tape.push({ at: r.at, side: r.side, command });
  }
  assert.equal((await g.send("home", { type: "timeout" })).status, "rejected");
  assert.throws(() => g.report());
  let last = 10,
    events = b.events.length;
  for (;;) {
    const chunk = await g.advance(g.time + 37);
    events += chunk.events.length;
    for (const f of chunk.frames) {
      assert.ok(f.t > last && f.t - last <= 0.100001);
      last = f.t;
      assert.equal(f.motion.length, f.onIce.length * 4);
      assert.equal(new Set(f.onIce).size, f.onIce.length);
      assert.ok(f.motion.every(Number.isFinite));
      if (f.carrier) assert.ok(f.onIce.includes(f.carrier));
    }
    if (chunk.done) break;
  }
  const report = g.report();
  assert.equal(report.events.length, events);
  assert.deepEqual(await e.result(input, tape), report);
  assert.deepEqual(input, before);
  assert.equal(report.final.goalies[0], input.teams[0].lines.goalies[1]);
  assert.equal(report.final.timeouts[0], 0);
  assert.equal((await g.send("home", { type: "timeout" })).status, "rejected");
  g.close();
  await assert.rejects(g.advance(10000));
});
test("box score and goalie ledgers reconcile, including extra time", async () => {
  const [{ setup }, { liveEngine: e }] = await ready;
  const finishes = new Set();
  for (let i = 1; i <= 16; i++) {
    const input = setup(i),
      r = await e.result(input);
    finishes.add(r.finish);
    assert.notEqual(...r.score);
    assert.equal(r.events.at(-1).type, "final");
    for (let j = 0; j < 2; j++) {
      const t = r.final.teams[j],
        rows = input.teams[j].players.map((p) => r.final.players[p.id]);
      const sum = (k) => rows.reduce((a, b) => a + b[k], 0);
      assert.equal(sum("sog"), t.shots);
      assert.equal(sum("attempts"), t.attempts);
      assert.equal(
        sum("g"),
        r.final.byPeriod[j].reduce((a, b) => a + b, 0),
      );
      const emptyNet = r.events.filter(
        (ev) =>
          ev.type === "shot" &&
          ev.side === (j ? "home" : "away") &&
          !ev.other &&
          ["saved", "goal"].includes(ev.outcome),
      );
      assert.equal(sum("sa") + emptyNet.length, r.final.teams[1 - j].shots);
      assert.equal(
        sum("ga") + emptyNet.filter((ev) => ev.outcome === "goal").length,
        r.final.byPeriod[1 - j].reduce((a, b) => a + b, 0),
      );
      assert.equal(sum("passesCompleted"), t.passesCompleted);
      assert.equal(sum("pim"), t.pim);
      assert.ok(Math.abs(sum("xg") - t.xg) < 1e-7);
      assert.ok(Object.values(r.final.energy).every((x) => x >= 0 && x <= 100));
    }
  }
  console.log([...finishes]);
});
test("tactics change future play, invalid inputs are refused, snapshots are isolated", async () => {
  const [{ setup }, { liveEngine: e }] = await ready;
  const input = setup(7),
    a = await e.open(input),
    b = await e.open(input);
  assert.deepEqual(await a.advance(60), await b.advance(60));
  assert.equal((await a.send("home", { type: "goalie", playerId: "x" })).status, "rejected");
  assert.equal(
    (await a.send("home", { type: "tactics", tactics: { coverage: "x" } })).status,
    "rejected",
  );
  await a.send("home", { type: "tactics", tactics: { forecheck: "2-1-2" } });
  assert.notDeepEqual((await a.advance(120)).frames, (await b.advance(120)).frames);
  const invalid = setup();
  invalid.teams[0].lines.forwards = [];
  await assert.rejects(e.open(invalid));
});
test("playoff overtime continues at even strength without a shootout", async () => {
  const [{ setup }, { liveEngine: e }] = await ready;
  const input = setup(6);
  assert.equal((await e.result(input)).finish, "SO");
  input.rules.playoff = true;
  const r = await e.result(input);
  assert.equal(r.finish, "OT");
  assert.ok(r.final.t > 3600);
  assert.equal(
    r.events.some((ev) => ev.type === "shootout"),
    false,
  );
});
test("line matching, individual coaching and special teams use validated sheet ids", async () => {
  const [{ setup }, { liveEngine: e }] = await ready;
  const input = setup(9),
    g = await e.open(input);
  const sheet = input.teams[0],
    id = sheet.lines.forwards[0][0];
  const orders = [
    { type: "matching", rules: [{ ours: 1, theirs: 0, unit: "forwards" }] },
    {
      type: "instruction",
      playerId: id,
      instruction: { physical: "Finish checks", shifts: "Short shifts" },
    },
    { type: "lines", lines: sheet.lines },
    { type: "empty-net", pulled: true },
  ];
  const log = [];
  await g.advance(1);
  for (const command of orders) {
    const r = await g.send("home", command);
    assert.equal(r.status, "accepted");
    log.push({ at: r.at, side: r.side, command });
  }
  const b = await g.advance(10);
  assert.equal(b.states.at(-1).netEmpty[0], true);
  assert.equal(b.frames.at(-1).onIce.includes(sheet.lines.goalies[0]), false);
  assert.equal(
    (await g.send("home", { type: "matching", rules: [{ unit: "defence", ours: 4, theirs: 1 }] }))
      .status,
    "rejected",
  );
  const replay = await e.open(input, log);
  await replay.advance(1);
  assert.deepEqual(await replay.advance(10), b);
});
test("opening commands replay once and preserve the requested starter", async () => {
  const [{ setup }, { liveEngine: e }] = await ready;
  const input = setup(1),
    g = await e.open(input);
  const playerId = input.teams[0].lines.goalies[1];
  const log = [];
  for (const command of [
    { type: "goalie", playerId },
    { type: "tactics", tactics: { shooting: "Selective" } },
  ]) {
    const r = await g.send("home", command);
    log.push({ at: r.at, side: r.side, command });
  }
  const start = await g.advance(10);
  assert.equal(start.events.filter((e) => e.type === "goalie-change").length, 1);
  assert.equal(start.states.at(-1).goalies[0], playerId);
  assert.deepEqual(await (await e.open(input, log)).advance(10), start);
});
test("rounded boards reflect a loose puck, dissipate energy and preserve rink bounds", async () => {
  const { drift, crossesLine, strengthCounts, strategy } =
    await import("../../src/renderer/engine/rules.mts");
  const p = { x: 99, y: 50, vx: 80, vy: 0 };
  drift(p);
  assert.ok(p.vx < 0 && p.vx > -80);
  for (const sign of [-1, 1]) {
    const q = { x: 50, y: 50, vx: sign * 125, vy: 200 };
    for (let i = 0; i < 240; i++) {
      drift(q, 1);
      assert.ok(
        Math.hypot(
          Math.max(0, Math.abs(q.x - 50) * 2 - 72),
          Math.max(0, Math.abs(q.y - 50) * 0.85 - 14.5),
        ) <= 28.000001,
      );
    }
    assert.ok(crossesLine(50, 50 + sign * 13, sign));
    assert.ok(!crossesLine(50 + sign * 13, 50, sign));
  }
  assert.equal(strengthCounts(2, 0, false), 3);
  assert.equal(strengthCounts(1, 1, false), 4);
  assert.equal(strengthCounts(0, 2, true), 5);
  assert.equal(strategy(-1, 1, 300), "press");
  assert.equal(strategy(1, 1, 300), "protect");
});
test("whistles restart at the correct dots and overlapping minors remain independent", async () => {
  const [{ setup }, { liveEngine: e }] = await ready;
  const g = await e.open(setup(2));
  let overlap = false,
    air = false,
    stopped = false;
  for (;;) {
    const b = await g.advance(g.time + 60);
    for (const v of b.states) {
      assert.equal(new Set(v.penalties.map((p) => p.player)).size, v.penalties.length);
      for (const side of ["home", "away"])
        assert.ok(v.penalties.filter((p) => p.side === side).length <= 2);
      if (v.penalties.length > 1) overlap = true;
    }
    air ||= b.frames.some((f) => f.puck.z > 0);
    stopped ||= b.frames.some((f) => !f.running);
    if (b.done) break;
  }
  assert.ok(overlap && air && stopped);
  const events = g.report().events;
  for (const reason of ["Icing", "Offside", "Penalty touch", "Goalie cover"]) {
    const i = events.findIndex((e) => e.type === "stoppage" && e.text === reason);
    assert.ok(i >= 0);
    const draw = events.slice(i + 1).find((e) => e.type === "faceoff");
    assert.ok(draw && draw.t - events[i].t <= 0.25);
    assert.ok(Math.abs(draw.x) === 18 || Math.abs(draw.x) === 60);
  }
});
