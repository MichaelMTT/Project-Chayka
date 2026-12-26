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
  // A game that is only being simulated skips listing the passes. Everything else is the same.
  const watched = { ...report, events: report.events.filter((v) => v.type !== "pass") };
  const alone = await e.result(input, tape);
  assert.ok(JSON.stringify(alone) === JSON.stringify(watched));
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
          (ev.type === "shot" || ev.type === "goal") &&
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
  let input;
  for (let n = 1; ; n++) {
    input = setup(n);
    if ((await e.result(input)).finish === "SO") break;
  }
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
test("loose pucks stay on the ice, bounce and slow down", async () => {
  const { board, planFor, skaters } = await import("../../src/renderer/engine/rules.mts");
  for (let a = 0; a < 6.3; a += 0.1) {
    const p = { x: 0, y: 0, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120 };
    for (let i = 0; i < 100; i++) {
      p.x += p.vx * 0.1;
      p.y += p.vy * 0.1;
      board(p, 0.4, 0.55);
      const corner = Math.hypot(Math.max(0, Math.abs(p.x) - 72), Math.max(0, Math.abs(p.y) - 14.5));
      assert.ok(corner <= 28.01 && Math.abs(p.x) <= 100 && Math.abs(p.y) <= 42.5);
    }
    assert.ok(Math.hypot(p.vx, p.vy) < 120);
  }
  assert.equal(skaters(2, 0, false), 3);
  assert.equal(skaters(1, 1, false), 4);
  assert.equal(skaters(0, 2, true), 5);
  assert.equal(skaters(1, 0, true), 3);
  assert.equal(planFor(-1, 300), "press");
  assert.equal(planFor(1, 300), "protect");
});
test("whistles restart at the right dots after a real stoppage", async () => {
  const [{ setup }, { liveEngine: e }] = await ready;
  const seen = new Set();
  for (let n = 1; n <= 6; n++) {
    const { events } = await e.result(setup(n));
    events.forEach((s, i) => {
      if (s.type !== "stoppage") return;
      const draw = events.slice(i + 1).find((v) => v.type === "faceoff" || v.type === "final");
      if (draw.type === "final") return;
      seen.add(s.text.replace(/^.* covers/, "Covers"));
      assert.ok(draw.t - s.t > 2 && draw.t - s.t < 25, s.text + (draw.t - s.t));
      assert.ok([0, 20, 69].includes(Math.abs(draw.x)), draw.x);
      if (/Icing|covers/.test(s.text)) assert.equal(Math.abs(draw.x), 69);
    });
  }
  for (const k of ["Icing.", "Offside.", "Penalty.", "Covers the puck."])
    assert.ok(
      [...seen].some((s) => s.toLowerCase() === k.toLowerCase()),
      k,
    );
});
test("advancing always reaches the time asked for", async () => {
  const [{ setup }, { liveEngine: e }] = await ready;
  const g = await e.open(setup(1));
  for (let t = 0.1; t < 40; t += 0.1 + 1 / 60) {
    await g.advance(t);
    assert.ok(g.time >= t);
  }
});

test("drop-pass entries replay on 0.7.0 and use the new decisions in 0.8.0", async () => {
  const [{ setup }] = await ready;
  const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
  const input = setup(3);
  input.teams[0].tactics.entry = "Drop pass";
  const play = (version) => engineFor({ id: "blue-line-live", version }).result(input);
  const old = await play("0.7.0");
  const current = await play("0.8.0");
  assert.notDeepEqual(current.events, old.events);
  assert.deepEqual(await play("0.8.0"), current);
});
