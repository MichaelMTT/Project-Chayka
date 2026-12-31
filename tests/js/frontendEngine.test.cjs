const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const load = async () => ({
  ...(await import(sim + "engine/liveEngine.mts")),
  ...(await import(sim + "engine/preview.mts")),
  ...(await import(sim + "engine/registry.mts")),
  ...(await import(sim + "engine/contract.mts")),
  ...(await import(sim + "franchise/create.mts")),
  ...(await import(sim + "franchise/lines.mts")),
  ...(await import(sim + "match/controller.mts")),
  ...(await import(sim + "match/playback.mts")),
  ...(await import(sim + "analytics/derive.mts")),
});
const setupOf = (x, seed = 12) => {
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed,
  });
  return x.setupFor(l, l.schedule[0]);
};
/** Runs a controller as the page does, without a page. */
async function watch(c, until, step = 0.25) {
  for (let i = 0; i < 60000 && !until(); i++) {
    c.tick(step);
    await new Promise((done) => setImmediate(done));
  }
  assert.ok(until(), "The match never got there: " + c.time + " " + c.error);
}

test("new games run on the live engine, and recorded games find theirs", async () => {
  const x = await load();
  assert.equal(x.engine().info.id, "blue-line-live");
  assert.equal(x.engine().info.preview, false);
  assert.throws(
    () => x.registerEngine({ info: { ...x.liveEngine.info, contract: 99 } }),
    /contract 99/,
  );
  for (const e of [x.liveEngine, x.previewEngine]) assert.equal(x.engineFor(e.info), e);
  assert.equal(x.engineFor({ id: "blue-line-live", version: "0.0.1" }), undefined);
  // Either engine can be registered, and the choice can be undone.
  x.registerEngine(x.previewEngine);
  assert.equal(x.engine().info.preview, true);
  x.registerEngine(x.liveEngine);
  assert.equal(x.engine(), x.liveEngine);
});

test("background workers run the engine that was asked for", async () => {
  const x = await load(),
    { pooled } = await import(sim + "engine/pool.mts"),
    setup = setupOf(x);
  const before = globalThis.self;
  globalThis.self = { postMessage: (data) => globalThis.self.reply({ data }) };
  await import(sim + "engine/worker.mts");
  // Stands in for a browser Worker and runs the real worker file.
  const make = () => ({
    postMessage(data) {
      globalThis.self.reply = (e) => this.onmessage(e);
      void globalThis.self.onmessage({ data: structuredClone(data) });
    },
    terminate() {},
  });
  for (const e of [x.liveEngine, x.previewEngine]) {
    const r = await pooled(e, make, 1).result(setup);
    assert.equal(r.engine.id, e.info.id);
    assert.deepEqual(r.score, (await e.result(setup)).score);
  }
  const old = { ...x.liveEngine, info: { ...x.liveEngine.info, version: "0.0.1" } };
  await assert.rejects(pooled(old, make, 1).result(setup), /not in this build/);
  globalThis.self = before;
});

// Anything that plugs into the interface has to pass this.
for (const key of ["liveEngine", "previewEngine"])
  test(key + " keeps the contract", async () => {
    const x = await load(),
      e = x[key],
      setup = setupOf(x),
      copy = structuredClone(setup);
    const s = await e.open(setup);
    const seen = { frames: 0, events: [], states: [] };
    const take = (b) => {
      for (const f of b.frames) {
        assert.equal(f.motion.length, f.onIce.length * 4);
        assert.ok(
          Math.abs(f.puck.x) <= 101 && Math.abs(f.puck.y) <= 44,
          "puck left the rink at " + f.t,
        );
        for (let k = 0; k < f.motion.length; k += 4)
          assert.ok(
            Math.abs(f.motion[k]) <= 101 && Math.abs(f.motion[k + 1]) <= 44,
            "skater left the rink at " + f.t,
          );
      }
      seen.frames += b.frames.length;
      seen.events.push(...b.events);
      seen.states.push(...b.states);
      return b.done;
    };
    take(await s.advance(30));
    const log = [];
    const send = async (side, command) => {
      const r = await s.send(side, command);
      assert.equal(r.status, "accepted", r.reason);
      log.push({ at: r.at, side, command });
    };
    await send("home", { type: "tactics", tactics: { forecheck: x.tacticChoices.forecheck[1] } });
    await send("away", { type: "timeout" });
    assert.equal((await s.send("away", { type: "timeout" })).status, "rejected");
    assert.equal((await s.send("home", { type: "goalie", playerId: "nobody" })).status, "rejected");
    while (!take(await s.advance(s.time + 120)));
    const r = s.report();
    assert.deepEqual(setup, copy, "the setup was changed");
    assert.ok(seen.frames > 30000);
    assert.deepEqual(
      seen.events.map((v) => v.id),
      [...new Set(seen.events.map((v) => v.id))],
    );
    for (const i of [0, 1]) {
      const own = setup.teams[i].players.map((p) => r.final.players[p.id]);
      const total = (k) => own.reduce((n, p) => n + p[k], 0);
      assert.equal(
        total("g") + (r.finish === "SO" && r.score[i] > r.score[1 - i] ? 1 : 0),
        r.score[i],
      );
      assert.equal(total("sog"), r.final.teams[i].shots);
      assert.equal(total("attempts"), r.final.teams[i].attempts);
      // The chart helpers have to agree with the box score.
      const side = i ? "away" : "home";
      const shots = seen.events.filter((v) => x.isShot(v) && v.side === side);
      assert.equal(shots.length, r.final.teams[i].attempts);
      assert.ok(Math.abs(x.xgSteps(seen.events).at(-1)[side] - r.final.teams[i].xg) < 0.01);
    }
    const again = await e.result(setup, log);
    assert.deepEqual(again.score, r.score);
    assert.deepEqual(again.final.players, r.final.players);
  });

test("a coached game in the controller replays from its own log", async () => {
  const x = await load(),
    setup = setupOf(x);
  const c = await x.MatchController.open(x.liveEngine, setup, { speed: 30, autoReplay: false });
  c.play(true);
  await watch(c, () => c.time > 60);
  await c.send("home", { type: "tactics", tactics: { shooting: "Shoot more" } });
  await watch(c, () => c.time > 200);
  await c.send("home", { type: "timeout" });
  await watch(c, () => c.intermission);
  assert.equal(c.playing, false);
  await c.send("home", { type: "empty-net", pulled: true });
  await c.send("home", { type: "empty-net", pulled: false });
  assert.ok(
    c.log.length === 4 && c.log.every((v, i) => !i || v.at >= c.log[i - 1].at),
    "oldest first",
  );
  c.setMode("Instant");
  await watch(c, () => c.over && c.report);
  const again = await x.liveEngine.result(setup, c.log);
  assert.deepEqual(again.score, c.report.score);
  assert.deepEqual(again.final.players, c.report.final.players);
  const goal = c.tape.events.find((v) => v.type === "goal");
  c.watch(goal);
  // The replay opens with the buildup.
  assert.ok(c.time <= goal.t - 5 && c.time >= goal.t - 10);
  await watch(c, () => !c.replay);
  assert.equal(c.time, c.tape.end);
  c.close();
});

test("nothing past the viewed moment is shown, and highlight modes only skip", async () => {
  const x = await load(),
    setup = setupOf(x);
  const counts = [];
  for (const mode of ["Goals only", "Key"]) {
    const c = await x.MatchController.open(x.liveEngine, setup, {
      mode,
      speed: 120,
      autoReplay: false,
    });
    c.play(true);
    let goals = 0,
      last = null;
    await watch(c, () => {
      assert.ok(c.events().every((v) => v.t <= c.time + 1e-6));
      if (c.goal && c.goal.event !== last) {
        goals++;
        last = c.goal.event;
      }
      if (c.intermission) c.play(true);
      return c.over;
    });
    assert.equal(goals, c.tape.events.filter((v) => v.type === "goal").length, mode);
    counts.push(goals);
    c.close();
  }
  assert.equal(counts[0], counts[1]);
});

test("motion between samples follows the engine and holds across resets", async () => {
  const { sample, curve, skaters } = await load();
  assert.equal(curve(0, 10, 1, 10, 0.5, 0.1), 0.5);
  const f = (t, x) => ({
    t,
    period: 1,
    clock: 1200 - t,
    running: true,
    onIce: ["a"],
    motion: new Float32Array([x, 0, 10, 0]),
    puck: { x, y: 0, z: 0 },
    carrier: null,
    possession: null,
  });
  const mid = sample([f(0, 0), f(0.1, 1)], 0.05);
  assert.ok(Math.abs(mid.bodies[0].x - 0.5) < 1e-6 && Math.abs(mid.clock - 1199.95) < 1e-6);
  assert.equal(sample([f(0, 0), f(0.1, 60)], 0.05).bodies[0].x, 0);
  assert.equal(sample([f(0, 0), f(30, 1)], 15).bodies[0].x, 0);
  assert.equal(skaters("5v4"), "5 on 4");
  assert.equal(skaters("Shootout"), "Shootout");
});
test("highlights are windows with buildup, merged when they touch, and never lose a goal", async () => {
  const { windows } = await import("../../src/renderer/sim/match/playback.mts");
  const e = (t, importance, from) => ({
    t,
    importance,
    from,
    type: importance === 4 ? "goal" : "shot",
  });
  assert.deepEqual(
    windows([e(20, 3, 12), e(30, 2, 25), e(31, 0), e(90, 4)], "Extended").map((w) => [
      w.from,
      w.to,
    ]),
    [
      [12, 33],
      [82, 95],
    ],
  );
  // Buildup is never shorter than five seconds or longer than fourteen.
  assert.deepEqual(windows([e(100, 4, 99)], "Key")[0].from, 95);
  assert.deepEqual(windows([e(100, 4, 40)], "Key")[0].from, 86);
  const x = await load();
  const c = await x.MatchController.open(x.liveEngine, setupOf(x), { autoReplay: false });
  const shown = [];
  while (!c.over) {
    await c.skip();
    if (c.intermission || c.over) continue;
    const w = c.tape.next(c.time, "Extended");
    assert.ok(w.from <= c.time && c.time < w.to);
    shown.push(...w.events.map((v) => v.id));
  }
  const goals = c.tape.events.filter((v) => v.type === "goal").map((v) => v.id);
  assert.ok(goals.every((id) => shown.includes(id)));
  c.close();
});
test("a finished game can be watched again from the start", async () => {
  const x = await load();
  const c = await x.MatchController.open(x.liveEngine, setupOf(x), { mode: "Instant" });
  c.play(true);
  await watch(c, () => c.over);
  assert.ok(c.finished);
  c.seek(0);
  assert.equal(c.over, false);
  assert.ok(c.finished, "still a finished game");
  c.setMode("Full match");
  c.play(true);
  await watch(c, () => c.time > 20);
  assert.equal(c.over, false);
  c.close();
});

test("the moments of a finished game can be watched one by one or in a row", async () => {
  const x = await load(),
    setup = setupOf(x);
  const c = await x.MatchController.open(x.liveEngine, setup, { log: [], mode: "Instant" });
  c.play(true);
  await watch(c, () => c.report);
  c.time = c.seen = c.tape.end;
  const goals = x.moments(c.tape.events, "Goals");
  assert.equal(
    goals.filter((e) => e.type === "goal").length,
    c.tape.events.filter((e) => e.type === "goal").length,
  );
  const all = x.moments(c.tape.events, "All of them");
  for (const kind of x.kinds) {
    const list = x.moments(c.tape.events, kind);
    assert.ok(list.every((e, i) => all.includes(e) && (!i || e.t >= list[i - 1].t)));
    assert.equal(
      x.moments(c.tape.events, kind, "home").length + x.moments(c.tape.events, kind, "away").length,
      list.length,
    );
  }
  assert.ok(goals.length > 1, "this test needs a game with two goals");
  const seen = [];
  c.watchAll(goals);
  await watch(c, () => {
    if (c.replay && seen.at(-1) !== c.replay.event) seen.push(c.replay.event);
    return !c.replay;
  });
  assert.deepEqual(seen, goals);
  assert.equal(c.time, c.tape.end, "and the game is at its end again");
  // Choosing one stops the row.
  c.watchAll(goals);
  c.watch(goals[1]);
  await watch(c, () => !c.replay);
  assert.equal(c.queue.length, 0);
  c.watchAll([]);
  assert.equal(c.replay, null);
  c.close();
});

for (const legacy of [true, false])
  test(
    (legacy ? "Recorded 0.12" : "Current") +
      " overtime winner replays before the viewer ends the match",
    async () => {
      const x = await load();
      // The original seed 15 lineup no longer reaches overtime after reselection.
      const { engine, setup } = legacy
        ? await require("./pre033Inputs.cjs")(15)
        : { engine: x.liveEngine, setup: setupOf(x, 11) };
      const c = await x.MatchController.open(engine, setup, {
        mode: "Goals only",
        speed: 1,
        autoReplay: true,
      });
      try {
        c.play(true);
        await watch(c, () => {
          if (c.intermission) c.play(true);
          return c.over || (c.tape.done && c.replay?.event.t === c.tape.end);
        });
        assert.equal(c.replay?.event.type, "goal");
        assert.equal(c.replay.event.period, 4);
        assert.equal(c.replay.to, c.tape.end);
        assert.equal(c.over, false);
        await watch(c, () => c.replay?.finalHold !== undefined);
        assert.equal(c.replay.finalHold, 0.5);
        assert.equal(c.time, c.tape.end);
        c.tick(0.25);
        assert.equal(c.over, false);
        // The controller publishes the report after yielding to paint the last batch.
        await watch(c, () => c.over && !!c.report);
        assert.equal(c.report.finish, "OT");
        assert.equal(c.time, c.tape.end);
      } finally {
        c.close();
      }
    },
  );
