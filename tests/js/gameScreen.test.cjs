const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all([
      import("../../src/renderer/sim/match/orders.mts"),
      import("../../src/renderer/sim/match/controller.mts"),
      import("../../src/renderer/sim/match/playback.mts"),
      import("../../src/renderer/sim/engine/liveEngine.mts"),
      import("../../src/renderer/sim/engine/contract.mts"),
      import("../../src/renderer/sim/engine/digest.mts"),
      import("../../scripts/simlab.mjs"),
    ])),
  );
const open = { empty: false, goalie: "" };
/** A whole game on tape */
async function played(x, seed) {
  const setup = x.labGame("league", seed);
  const session = await x.liveEngine.open(setup);
  const tape = new x.Tape();
  while (!tape.done) tape.add(await session.advance(session.time + 60));
  return { setup, tape };
}
const receipt = (at, command, side = "home", more = {}) => ({
  at,
  side,
  command,
  status: "accepted",
  applies: "next whistle",
  effect: "modelled",
  period: 1,
  clock: 1200 - at,
  ...more,
});

test("a quick change does what its text says, and goes back to the plan", async () => {
  const x = await load();
  const setup = x.labGame("league", 5),
    plan = setup.teams[0];
  plan.instructions[plan.lines.forwards[3][0]] = { risk: "Safe plays", evenStrength: "More" };
  const apply = (sheet, q) => q.commands.reduce(x.put, sheet);
  for (const q of x.quickChanges(setup, "home", plan, open)) {
    if (["net", "goalie"].includes(q.id)) continue;
    const after = apply(plan, q);
    for (const c of q.commands)
      if (c.type === "tactics")
        for (const [k, v] of Object.entries(c.tactics)) {
          assert.ok(x.tacticChoices[k].includes(v), `${k} ${v}`);
          assert.ok(q.detail.includes(`${x.tacticNames[k]}: ${v}`), q.detail);
          assert.equal(after.tactics[k], v);
        }
    const again = x.quickChanges(setup, "home", after, open).find((y) => y.id === q.id);
    assert.equal(again.on, true, q.title);
    const back = apply(after, again);
    assert.deepEqual(back.tactics, plan.tactics, q.title);
    const time = (s, id) => s.instructions[id]?.evenStrength ?? "Team default";
    for (const p of plan.players) assert.equal(time(back, p.id), time(plan, p.id), q.title);
  }
  // Resting a line keeps the rest of what a player was told.
  const rested = apply(plan, x.restLine(plan, plan, 3));
  assert.deepEqual(rested.instructions[plan.lines.forwards[3][0]], {
    risk: "Safe plays",
    evenStrength: "Less",
  });
  // A plan that is this already has nothing to go back to.
  const same = { ...plan, tactics: { ...plan.tactics, forecheck: "1-1-3", coverage: "Collapse" } };
  const twin = { ...setup, teams: [same, setup.teams[1]] };
  assert.equal(
    x.quickChanges(twin, "home", same, open).find((q) => q.id === "protect").fixed,
    true,
  );
});

test("a matchup takes the place of the one for that line only", async () => {
  const x = await load();
  const sheet = {
    ...x.labGame("league", 5).teams[0],
    matching: [
      { unit: "defence", theirs: 0, ours: 1 },
      { unit: "forwards", theirs: 0, ours: 2 },
      { unit: "forwards", theirs: 1, ours: 1 },
    ],
  };
  const { rules } = x.matchup(sheet, 0, 3).commands[0];
  assert.equal(rules.length, 3);
  assert.equal(rules.find((r) => r.unit === "forwards" && r.theirs === 0).ours, 3);
  assert.equal(x.matchup(sheet, 0, null).commands[0].rules.length, 2);
  assert.equal(x.matchup(sheet, 0, 2).on, true);
});

test("the engine takes every quick change", async () => {
  const x = await load();
  const setup = x.labGame("league", 6);
  const session = await x.liveEngine.open(setup);
  await session.advance(200);
  const sheet = setup.teams[0];
  const net = { empty: false, goalie: sheet.lines.goalies[0] };
  const list = [
    ...x.quickChanges(setup, "home", sheet, net),
    x.restLine(sheet, sheet, 2),
    x.matchup(sheet, 0, 1),
  ];
  assert.equal(list.length, 9);
  for (const q of list)
    for (const c of q.commands) {
      const r = await session.send("home", c);
      assert.equal(r.status, "accepted", `${q.title}: ${r.reason}`);
      assert.equal(r.effect, "modelled", q.title);
    }
});

test("the assistant only counts what has been seen, and every number is right", async () => {
  const x = await load();
  const kinds = new Set();
  for (let seed = 900; seed < 916; seed++) {
    const { setup, tape } = await played(x, seed);
    const sheet = setup.teams[0],
      quick = x.quickChanges(setup, "home", sheet, open);
    for (const state of tape.states.filter((_, i) => i % 40 === 20)) {
      const asked = [];
      const look = (events) =>
        x.tips({
          setup,
          side: "home",
          sheet,
          state,
          events,
          quick,
          onIce: (t) => {
            asked.push(t);
            return tape.frames[x.Tape.at(tape.frames, t)].onIce;
          },
        });
      const events = tape.eventsTo(state.t),
        list = look(events);
      assert.ok(
        asked.every((t) => t <= state.t),
        "nothing from later",
      );
      for (const tip of list) {
        kinds.add(tip.id.split("-")[0]);
        assert.equal(tip.change.on, false);
        const lead = state.teams[0].score - state.teams[1].score;
        if (tip.id === "trail") assert.ok(lead < 0 && tip.text.includes("trail"));
        if (tip.id === "lead") assert.ok(lead > 0 && tip.text.includes("lead"));
        if (tip.id.startsWith("line-")) {
          const k = +tip.id.slice(5);
          const all = events.filter(
            (e) => e.side === "away" && e.strength === "5v5" && x.isChance(e),
          );
          const with_ = all.filter((e) => {
            const on = tape.frames[x.Tape.at(tape.frames, e.t)].onIce;
            return setup.teams[1].lines.forwards[k].filter((id) => on.includes(id)).length >= 2;
          }).length;
          const word = (n) =>
            "none one two three four five six seven eight nine".split(" ")[n] ?? String(n);
          assert.ok(
            tip.text.includes(`for ${word(with_)} of their ${word(all.length)} chances`),
            tip.text,
          );
        }
        if (tip.id === "breakout") {
          // Counted from where the puck was, seen from our own net.
          const n = events.filter(
            (e) =>
              e.type === "takeaway" &&
              e.side === "away" &&
              e.period === state.period &&
              e.x * (e.period % 2 ? 1 : -1) < -25,
          ).length;
          assert.ok(n >= 3);
        }
      }
    }
  }
  for (const k of ["tired", "trail", "lead", "line"]) assert.ok(kinds.has(k), k);
});

test("nothing is suggested that is already so", async () => {
  const x = await load();
  const { setup, tape } = await played(x, 903);
  const state = structuredClone(tape.states.at(-20));
  Object.assign(state, { period: 3, clock: 400, netEmpty: [false, false] });
  state.teams[0].score = 1;
  state.teams[1].score = 2;
  const ask = (sheet) =>
    x
      .tips({
        setup,
        side: "home",
        sheet,
        state,
        events: [],
        quick: x.quickChanges(setup, "home", sheet, open),
        onIce: () => [],
      })
      .map((t) => t.id);
  const sheet = setup.teams[0];
  assert.ok(ask(sheet).includes("trail"));
  const push = x.quickChanges(setup, "home", sheet, open).find((q) => q.id === "push");
  assert.ok(!ask(push.commands.reduce(x.put, sheet)).includes("trail"));
});

test("before and since a change add up to the game so far", async () => {
  const x = await load();
  const { setup, tape } = await played(x, 907);
  const then = tape.states[Math.floor(tape.states.length / 3)],
    now = tape.states[Math.floor(tape.states.length / 1.5)];
  const events = tape.eventsTo(now.t);
  const before = x.stretch(setup, events, null, then),
    since = x.stretch(setup, events, then, now);
  for (const i of [0, 1]) {
    assert.equal(before.shots[i] + since.shots[i], now.teams[i].shots);
    assert.equal(before.faceoffs[i] + since.faceoffs[i], now.teams[i].fow);
    assert.ok(Math.abs(before.zone[i] + since.zone[i] - now.teams[i].zone) < 1e-6);
    assert.ok(Math.abs(before.xg[i] + since.xg[i] - now.teams[i].xg) < 1e-6);
    const all = events.filter((e) => e.side === (i ? "away" : "home") && x.isChance(e)).length;
    assert.equal(before.chances[i] + since.chances[i], all);
  }
  assert.ok(
    Math.abs(before.seconds + since.seconds - x.played(setup, now.period, now.clock)) < 1e-6,
  );
  assert.equal(x.played(setup, 1, 1200), 0);
  assert.equal(x.played(setup, 3, 0), 3600);
  assert.equal(x.played(setup, 4, 180), 3720);
});

test("changes sent together are one change, and the sheet follows them in order", async () => {
  const x = await load();
  const setup = x.labGame("league", 8);
  const forecheck = (v) => ({ type: "tactics", tactics: { forecheck: v } });
  const list = [
    receipt(50, forecheck("2-3"), "home", { status: "rejected" }),
    receipt(40, forecheck("2-1-2")),
    receipt(30, forecheck("1-3-1"), "away"),
    receipt(20, { type: "tactics", tactics: { shooting: "Shoot more" } }),
    receipt(20, forecheck("1-1-3")),
  ];
  const { tactics } = x.sheetNow(setup, "home", list);
  assert.equal(tactics.forecheck, "2-1-2");
  assert.equal(tactics.shooting, "Shoot more");
  const groups = x.changesOf(list.slice(1), "home");
  assert.deepEqual(
    groups.map((g) => [g.at, g.receipts.length]),
    [
      [40, 1],
      [20, 2],
    ],
  );
  assert.equal(
    x.say(
      groups[1].receipts.map((r) => r.command),
      setup,
    ),
    "Forecheck: 1-1-3. Shooting: Shoot more",
  );
  const rest = x.restLine(setup.teams[0], setup.teams[0], 1);
  assert.equal(x.say(rest.commands, setup), "Even-strength time: Less for 3 players");
});

test("a game coached with quick changes replays exactly", async () => {
  const x = await load();
  const setup = x.labGame("league", 11);
  const c = await x.MatchController.open(x.liveEngine, setup, { speed: 120, autoReplay: false });
  c.play(true);
  const press = async (id) => {
    const sheet = x.sheetNow(setup, "home", c.receipts);
    const net = x.netNow(c.receipts, "home", c.state());
    const q =
      id === "rest"
        ? x.restLine(setup.teams[0], sheet, 1)
        : x.quickChanges(setup, "home", sheet, net).find((y) => y.id === id);
    for (const r of await c.sendAll("home", q.commands)) assert.equal(r.status, "accepted");
  };
  const steps = [
    [300, "press"],
    [900, "rest"],
    [1500, "press"],
    [2500, "short"],
    [3300, "net"],
  ];
  for (let i = 0; i < 400000 && !c.over; i++) {
    c.tick(0.1);
    if (c.intermission) c.play(true);
    if (steps.length && c.time > steps[0][0]) await press(steps.shift()[1]);
    await new Promise((r) => setImmediate(r));
  }
  assert.equal(steps.length, 0);
  assert.ok(c.report);
  assert.equal(
    x.sheetNow(setup, "home", c.receipts).tactics.forecheck,
    setup.teams[0].tactics.forecheck,
  );
  const again = await x.liveEngine.result(setup, c.log);
  assert.deepEqual(again.score, c.report.score);
  assert.equal(await x.digest(again), await x.digest(c.report));
  c.close();
});

test("#200 only the third goal earns a hat trick, including after a seek", async () => {
  const { goalNumber, Tape } = await load();
  const goal = (id, side = "away", player = "a") => ({ type: "goal", id, side, player, t: id });
  const first = goal(1),
    second = goal(5),
    third = goal(6),
    fourth = goal(7);
  const tape = new Tape();
  tape.events.push(
    first,
    { ...goal(2), type: "shootout", outcome: "goal" },
    goal(3, "home"),
    goal(4, "away", "b"),
    second,
    third,
    fourth,
  );
  assert.equal(goalNumber(tape.eventsTo(5), third), 0);
  assert.equal(goalNumber(tape.eventsTo(6), third), 3);
  assert.equal(goalNumber(tape.eventsTo(7), fourth), 4);
  assert.equal(goalNumber(tape.eventsTo(7), second), 2);
  assert.equal(goalNumber(tape.eventsTo(1), first), 1);
  assert.equal(goalNumber([...tape.eventsTo(5), second, third], third), 3);
  assert.equal(goalNumber(tape.eventsTo(7), goal(3, "home")), 1);
  assert.equal(goalNumber(tape.eventsTo(7), { ...third, player: undefined }), 0);
});
