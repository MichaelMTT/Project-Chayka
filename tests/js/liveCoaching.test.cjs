const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all([
      import("../../src/renderer/sim/match/controller.mts"),
      import("../../src/renderer/sim/match/playback.mts"),
      import("../../src/renderer/sim/engine/liveEngine.mts"),
      import("../../src/renderer/sim/engine/digest.mts"),
      import("../../scripts/simlab.mjs"),
    ])),
  );
const until = async (c, ok, dt = 0.1) => {
  for (let i = 0; i < 400000 && !ok(); i++) {
    c.tick(dt);
    if (c.intermission && !ok()) c.play(true);
    await new Promise((r) => setImmediate(r));
  }
  assert.ok(ok(), "reached");
};
/** Everything the user has seen, as text */
const past = (c, t) =>
  JSON.stringify({
    frames: c.tape.frames
      .filter((f) => f.t <= t)
      .map((f) => [f.t, f.clock, f.onIce, [...f.motion], f.puck, f.carrier]),
    events: c.tape.events.filter((e) => e.t <= t),
    // A command adds a state at its own moment, so those at t itself are left out.
    states: c.tape.states.filter((s) => s.t < t),
  });
const shoot = { type: "tactics", tactics: { shooting: "Shoot on sight" } };

test("a change counts from the moment being watched, in every mode and at every speed", async () => {
  const x = await load();
  for (const [k, [mode, speed]] of [
    ["Full match", 1],
    ["Full match", 120],
    ["Comprehensive", 8],
    ["Extended", 30],
    ["Key", 60],
    ["Goals only", 120],
  ].entries()) {
    const setup = x.labGame("league", 40 + k);
    const c = await x.MatchController.open(x.liveEngine, setup, { mode, speed, autoReplay: false });
    c.play(true);
    await until(c, () => c.time > 300, 0.05);
    await until(c, () => c.ahead > c.seen + 1);
    const seen = c.seen,
      before = past(c, seen),
      score = JSON.stringify(c.state().teams),
      old = c.ahead;
    const r = await c.send("home", shoot);
    assert.equal(r.status, "accepted");
    assert.ok(r.at >= seen - 1e-6 && r.at <= seen + 0.1 + 1e-6, `${mode}: ${r.at} after ${seen}`);
    assert.ok(old > r.at + 0.5, `${mode}: the engine had been ahead`);
    assert.equal(past(c, seen), before, `${mode}: nothing seen changed`);
    assert.equal(JSON.stringify(c.state().teams), score);
    // The next period can come with a change too.
    c.setMode("Instant");
    await until(c, () => c.over && c.report);
    assert.equal(past(c, seen), before, `${mode}: still so at the end`);
    const again = await x.liveEngine.open(setup, c.log);
    const whole = await again.advance(Infinity);
    assert.equal(
      x.digest(again.report()),
      x.digest(c.report),
      `${mode}: replays to the same digest`,
    );
    assert.equal(x.digest(await x.liveEngine.result(setup, c.log)), x.digest(c.report));
    // The recording shows what the user saw, sample by sample.
    assert.equal(whole.frames.length, c.tape.frames.length);
    for (const [i, f] of whole.frames.entries())
      assert.deepEqual([f.t, ...f.motion], [c.tape.frames[i].t, ...c.tape.frames[i].motion]);
    assert.deepEqual(
      whole.events.map((e) => e.id + e.text),
      c.tape.events.map((e) => e.id + e.text),
    );
    const plain = await x.liveEngine.result(setup);
    assert.notEqual(x.digest(plain), x.digest(c.report), `${mode}: the future did change`);
    c.close();
  }
});

test("a game the engine had already finished goes on differently", async () => {
  const x = await load();
  for (let seed = 1; seed < 10; seed++) {
    const c = await x.MatchController.open(x.liveEngine, x.labGame("league", seed), {
      mode: "Goals only",
      autoReplay: false,
      speed: 8,
    });
    c.play(true);
    // The report comes a moment after the last play, and by then the viewer can be at the end too.
    await until(c, () => c.tape.done);
    if (c.over || c.finished) {
      c.close();
      continue;
    }
    const seen = c.seen;
    const r = await c.send("away", shoot);
    assert.equal(r.status, "accepted");
    assert.ok(r.at <= seen + 0.1 + 1e-6);
    assert.equal(c.over, false);
    c.setMode("Instant");
    await until(c, () => c.over && c.report);
    c.close();
    return;
  }
  assert.fail("no such game");
});

test("quick changes keep their order and their moment", async () => {
  const x = await load(),
    setup = x.labGame("league", 3);
  const c = await x.MatchController.open(x.liveEngine, setup, { speed: 120, autoReplay: false });
  c.play(true);
  await until(c, () => c.time > 700);
  c.play(false);
  const pick = (v) => ({ type: "tactics", tactics: { shooting: v } });
  // Some without waiting, some after the engine has run ahead again.
  const first = [c.send("home", pick("Selective")), c.send("home", pick("Shoot more"))];
  await Promise.all(first);
  await until(c, () => c.ahead > c.seen + 5);
  await c.send("home", pick("Shoot on sight"));
  const both = await c.sendAll("home", [
    { type: "tactics", tactics: { forecheck: "2-1-2" } },
    { type: "instruction", playerId: setup.teams[0].lines.forwards[0][0], instruction: {} },
  ]);
  assert.equal(new Set(c.receipts.map((r) => r.at)).size, 1, "all at the paused moment");
  assert.equal(both.length, 2);
  assert.deepEqual(
    c.log.filter((r) => r.command.tactics?.shooting).map((r) => r.command.tactics.shooting),
    ["Selective", "Shoot more", "Shoot on sight"],
  );
  c.setMode("Instant");
  await until(c, () => c.over && c.report);
  assert.equal(x.digest(await x.liveEngine.result(setup, c.log)), x.digest(c.report));
  c.close();
});

test("changes during a replay, an intermission, a whistle, overtime and the last seconds", async () => {
  const x = await load();
  let setup;
  // A game that goes to overtime even with the changes below
  const at = async (c, when, command) => {
    await until(c, when);
    const seen = c.seen,
      before = past(c, seen);
    const r = await c.send("home", command);
    assert.equal(past(c, seen), before);
    if (r.status === "accepted") assert.ok(r.at >= seen - 1e-6 && r.at <= seen + 0.1 + 1e-6);
    return r;
  };
  let overtime = 0;
  for (let seed = 1; seed <= 60 && !overtime; seed++) {
    setup = x.labGame("league", seed);
    if ((await x.liveEngine.result(setup)).finish === "REG") continue;
    const c = await x.MatchController.open(x.liveEngine, setup, { speed: 60, autoReplay: false });
    c.play(true);
    // Overtime
    await until(c, () => c.shot().frame.period === 4 || c.over);
    const r = await at(c, () => true, shoot);
    assert.equal(r.status, "accepted");
    assert.equal(r.period, 4);
    overtime++;
    c.setMode("Instant");
    await until(c, () => c.over && c.report);
    assert.equal(x.digest(await x.liveEngine.result(setup, c.log)), x.digest(c.report));
    c.close();
  }
  assert.ok(overtime);

  setup = x.labGame("league", 7);
  const c = await x.MatchController.open(x.liveEngine, setup, { speed: 60, autoReplay: false });
  c.play(true);
  await until(c, () => c.time > 400);
  // While a play is shown again the change still belongs to the furthest moment seen.
  const play = c.events().find((e) => e.type === "shot");
  c.watch(play);
  const r = await c.send("home", shoot);
  assert.ok(r.at >= c.seen - 1e-6 && c.time < r.at);
  assert.ok(c.replay, "the replay goes on");
  await until(c, () => !c.replay);
  // Gone back by hand
  c.seek(100);
  assert.ok(c.behind);
  const b = await c.send("home", { type: "tactics", tactics: { coverage: "Collapse" } });
  assert.ok(b.at > 399);
  assert.equal(c.time, 100);
  c.seek(c.seen);
  assert.equal(c.behind, false);
  // A whistle
  c.play(true);
  c.setWhistles(true);
  await until(c, () => !c.playing && !c.intermission);
  assert.ok(["stoppage", "timeout"].includes(c.events().at(-1).type));
  const lines = structuredClone(setup.teams[0].lines);
  lines.forwards.reverse();
  const l = await c.send("home", { type: "lines", lines });
  c.setWhistles(false);
  c.play(true);
  await until(c, () => c.effect(l));
  assert.ok(c.effect(l).t >= l.at);
  const m = await c.send("home", {
    type: "matching",
    rules: [{ unit: "forwards", ours: 0, theirs: 0 }],
  });
  assert.equal(m.applies, "next change");
  assert.equal(c.effect(m), undefined, "not on the ice yet");
  await until(c, () => c.effect(m));
  assert.ok(c.effect(m).t > m.at);
  // The intermission
  c.play(true);
  for (let i = 0; i < 1e5 && !c.intermission; i++) {
    c.tick(0.1);
    if (!c.intermission && !c.playing) c.play(true);
    await new Promise((r) => setImmediate(r));
  }
  assert.ok(c.intermission);
  const i = await c.send("home", { type: "tactics", tactics: { forecheck: "1-3-1" } });
  assert.equal(i.status, "accepted");
  assert.ok(c.intermission, "the break goes on until the user does");
  // The last seconds
  c.play(true);
  await until(c, () => c.shot().frame.period === 3 && c.shot().clock < 3, 0.02);
  const e = await at(c, () => true, { type: "tactics", tactics: { shooting: "Selective" } });
  assert.equal(e.status, "accepted");
  c.setMode("Instant");
  await until(c, () => c.over && c.report);
  assert.equal((await c.send("home", shoot)).status, "rejected");
  assert.equal(x.digest(await x.liveEngine.result(setup, c.log)), x.digest(c.report));
  c.close();
});

test("a goalie change says when it reached the ice, and a newer change replaces an older one", async () => {
  const x = await load(),
    setup = x.labGame("league", 9);
  const c = await x.MatchController.open(x.liveEngine, setup, { speed: 16, autoReplay: false });
  c.play(true);
  await until(c, () => c.time > 60 && c.shot().frame.running);
  const g = await c.send("home", { type: "goalie", playerId: setup.teams[0].lines.goalies[1] });
  assert.equal(g.applies, "next whistle");
  assert.equal(c.effect(g), undefined);
  await until(c, () => c.effect(g));
  assert.ok(c.effect(g).t > g.at);
  await until(c, () => c.shot().frame.running);
  const send = (k) => {
    const lines = structuredClone(setup.teams[0].lines);
    lines.forwards.unshift(...lines.forwards.splice(k, 1));
    return c.send("home", { type: "lines", lines });
  };
  const [a, b] = await Promise.all([send(1), send(2)]);
  assert.equal(c.effect(a), "replaced");
  await until(c, () => c.effect(b));
  assert.ok(c.effect(b).t >= b.at);
  c.close();
});

test("a change late in the third period is quick and leaves the screen time to draw", async () => {
  const x = await load();
  const c = await x.MatchController.open(x.liveEngine, x.labGame("league", 11), {
    speed: 120,
    autoReplay: false,
  });
  c.play(true);
  await until(c, () => c.shot().frame.period === 3 && c.shot().clock < 200, 0.5);
  let last = performance.now(),
    gap = 0,
    on = true;
  const watch = () => {
    const now = performance.now();
    gap = Math.max(gap, now - last);
    last = now;
    if (on) setImmediate(watch);
  };
  watch();
  const from = performance.now();
  await c.send("home", shoot);
  on = false;
  // Generous, so a busy computer does not fail it. It takes about 0.3 s with gaps near 20 ms.
  assert.ok(performance.now() - from < 5000);
  assert.ok(gap < 500, `the longest gap was ${gap.toFixed(0)} ms`);
  c.close();
});

test("in the highlight modes a goal's replay comes before the next goal", async () => {
  const x = await load();
  const c = await x.MatchController.open(x.liveEngine, x.labGame("league", 5), {
    mode: "Goals only",
    speed: 8,
  });
  c.play(true);
  let shown = 0;
  await until(c, () => {
    if (c.replay) shown++;
    // Nothing of a later goal's scene has been seen when the replay starts.
    if (c.replay) assert.ok(c.seen <= c.replay.event.t + 7, `${c.seen} after ${c.replay.event.t}`);
    return c.over;
  });
  assert.ok(shown > 0);
  c.close();
});
