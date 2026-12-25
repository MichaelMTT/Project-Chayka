// Each case is staged on the real match object, so a credit can be traced to one thing that happened.
const test = require("node:test"),
  assert = require("node:assert/strict");
const ready = Promise.all([
  import("../../scripts/simlab.mjs"),
  import("../../src/renderer/engine/live.mts"),
  import("../../src/renderer/engine/rules.mts"),
]);
/** A match in open play with everyone parked away from the puck. */
async function stage(n = 1) {
  const [{ setup }, { LiveMatch }] = await ready;
  const m = new LiveMatch(setup(n), false);
  while (m.phase !== "play") m.run(m.tick + 1, () => {});
  m.rng = () => 0.5;
  m.flight = null;
  m.holder = null;
  m.loss = null;
  m.release = null;
  m.events = [];
  for (const t of m.teams) {
    t.ice.forEach((p, i) => Object.assign(p, { x: -20 + i * 8, y: t.i ? 38 : -38, vx: 0, vy: 0 }));
    for (const p of t.roster) for (const k of Object.keys(p.stat)) p.stat[k] = 0;
    for (const k of Object.keys(t.t)) t.t[k] = 0;
  }
  return m;
}
const credits = (m) => m.teams.map((t) => [t.t.giveaways, t.t.takeaways]);

test("a clean strip is one takeaway and no giveaway", async () => {
  const m = await stage();
  const [a, b] = [m.teams[0].ice[0], m.teams[1].ice[0]];
  m.control(a);
  Object.assign(b, { x: a.x + 3, y: a.y, busy: 0 });
  m.puck.x = a.x;
  m.puck.y = a.y;
  m.rng = () => 0.001;
  assert.equal(m.challenge(a), true);
  assert.equal(m.holder, b);
  assert.deepEqual(credits(m), [
    [0, 0],
    [0, 1],
  ]);
});
test("an unforced error is a giveaway only once the other club has the puck", async () => {
  let m = await stage();
  const [a, b] = [m.teams[0].ice[0], m.teams[1].ice[0]];
  m.control(a);
  m.fumble(a);
  assert.deepEqual(credits(m), [
    [0, 0],
    [0, 0],
  ]);
  m.control(b);
  assert.deepEqual(credits(m), [
    [1, 0],
    [0, 0],
  ]);
  // A teammate who tidies it up costs nobody anything.
  m = await stage();
  m.control(m.teams[0].ice[0]);
  m.fumble(m.teams[0].ice[0]);
  m.control(m.teams[0].ice[1]);
  m.loose(0, 0, "loose puck");
  m.control(m.teams[1].ice[0]);
  assert.deepEqual(credits(m), [
    [0, 0],
    [0, 0],
  ]);
});
test("rebounds, dumps, clears and loose pucks change hands without a credit", async () => {
  for (const cause of ["rebound", "dump", "clear", "loose puck"]) {
    const m = await stage();
    m.control(m.teams[0].ice[0]);
    m.changes[cause] = 0;
    m.loose(0, 0, cause);
    m.control(m.teams[1].ice[0]);
    assert.deepEqual(
      credits(m),
      [
        [0, 0],
        [0, 0],
      ],
      cause,
    );
    assert.equal(m.changes[cause], 1);
  }
});
test("a hit needs contact and speed, and one collision counts once", async () => {
  const m = await stage();
  const [a, b] = [m.teams[0].ice[0], m.teams[1].ice[0]];
  m.control(a);
  m.rng = () => 0.001;
  Object.assign(b, { x: a.x + 3, y: a.y, vx: 0, vy: 0, busy: m.tick + 99 });
  m.challenge(a);
  assert.equal(m.teams[1].t.hits, 0);
  Object.assign(b, { x: a.x + 9, vx: -25, busy: 0 });
  m.challenge(a);
  assert.equal(m.teams[1].t.hits, 0);
  b.x = a.x + 3;
  m.setup.rules.injuries = false;
  m.rng = () => 0.02;
  m.challenge(a);
  assert.equal(m.teams[1].t.hits, 1);
  m.release = { by: a, at: m.tick };
  m.holder = null;
  for (let i = 0; i < 5; i++) m.finishCheck();
  assert.equal(m.teams[1].t.hits, 1);
  assert.equal(m.events.filter((e) => e.type === "hit").length, 1);
});
/** Runs a shot by p to its end with a fixed outcome. */
function shot(m, p, outcome) {
  const d = m.dir(p.i),
    keeper = m.teams[1 - p.i].goalie;
  Object.assign(p, { x: 70 * d, y: 0 });
  Object.assign(m.puck, { x: 70 * d, y: 0 });
  m.fire(p, m.teams[p.i], "Wrist shot", 0, { distance: 19, angle: 0 }, false);
  Object.assign(m.flight, { outcome, blocker: undefined, keeper, end: m.tick });
  m.flyShot(m.flight);
  return m.events.at(-1);
}
test("the last two different teammates get the assists", async () => {
  const names = async (moves, first = []) => {
    const m = await stage();
    const [h, a] = m.teams.map((t) => t.ice);
    m.touches = [];
    m.with = "home";
    for (const [club, i, held = 0] of moves) {
      m.control((club ? a : h)[i]);
      m.tick += held;
    }
    for (const f of first) shot(m, h[f], "saved");
    const e = shot(m, h[0], "goal");
    assert.equal(e.type, "goal");
    assert.equal(
      h.reduce((n, p) => n + p.stat.a, 0),
      e.assists.length,
    );
    return e.assists.map((id) => h.findIndex((p) => p.id === id));
  };
  assert.deepEqual(
    await names([
      [0, 1],
      [0, 2],
      [0, 0],
    ]),
    [2, 1],
  );
  assert.deepEqual(
    await names([
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 0],
    ]),
    [3, 2],
  );
  // The same man touching it twice is one assist, and the scorer never assists himself.
  assert.deepEqual(
    await names([
      [0, 1],
      [0, 0],
      [0, 1],
      [0, 0],
    ]),
    [1],
  );
  assert.deepEqual(await names([[0, 0]]), []);
  // The other club having it wipes out what came before. A touch of less than a second does not.
  for (const [held, helpers] of [
    [15, [3]],
    [5, [3, 2]],
  ])
    assert.deepEqual(
      await names([
        [0, 1],
        [0, 2],
        [1, 0, held],
        [0, 3],
        [0, 0],
      ]),
      helpers,
    );
  // A saved shot sets up the rebound.
  assert.deepEqual(
    await names(
      [
        [0, 1],
        [0, 2],
      ],
      [2],
    ),
    [2, 1],
  );
});
test("a stoppage clears the touches", async () => {
  const m = await stage();
  m.control(m.teams[0].ice[1]);
  m.whistle("Test.", null, { x: 0, y: 0 });
  assert.equal(m.touches.length, 0);
});
test("one attempt is one shot and one chance", async () => {
  const m = await stage();
  const p = m.teams[0].ice[0];
  m.control(p);
  const e = shot(m, p, "saved");
  assert.equal(p.stat.attempts, 1);
  assert.equal(p.stat.sog, 1);
  assert.equal(p.stat.xg, e.xg);
  assert.equal(m.teams[1].goalie.stat.sa, 1);
  assert.equal(m.teams[1].goalie.stat.xga, e.xg);
  assert.equal(e.shotType, "Wrist shot");
});
test("the centre takes the draw, and the best man for it without one", async () => {
  const m = await stage();
  const t = m.teams[0];
  const c = t.ice.find((p) => p.sheet.position === "C") ?? t.ice[0];
  assert.equal(m.taker(t).sheet.position, "C");
  t.ice = t.ice.filter((p) => p.sheet.position !== "C");
  const best = m.taker(t);
  assert.notEqual(best, c);
  assert.ok(!best.back);
});
test("penalties overlap, end on goals, and majors do not", async () => {
  const [, , { Box }] = await ready;
  const add = (b, player, minutes, short = true) =>
    b.add({ player, infraction: "x", minutes, short });
  const b = new Box();
  add(b, "a", 2);
  add(b, "b", 2);
  add(b, "c", 2);
  assert.equal(b.short, 2);
  assert.equal(b.run(60).length, 0);
  // The third waits for a place.
  assert.deepEqual(
    b.list.map((p) => p.left),
    [60, 60, 120],
  );
  assert.equal(b.goal().player, "a");
  assert.equal(b.short, 2);
  assert.deepEqual(
    b.run(60).map((p) => p.player),
    ["b"],
  );
  assert.equal(b.short, 1);
  const major = new Box();
  add(major, "a", 5);
  assert.equal(major.goal(), undefined);
  assert.equal(major.short, 1);
  assert.equal(major.run(300).length, 1);
  // Both halves of a double minor cost one skater, one after the other.
  const double = new Box();
  add(double, "a", 2);
  add(double, "a", 2);
  assert.equal(double.short, 1);
  assert.equal(double.goal().player, "a");
  assert.equal(double.short, 1);
  double.run(119);
  assert.equal(double.run(1).length, 1);
  // Fighters sit without leaving anyone short.
  const fight = new Box();
  add(fight, "a", 5, false);
  assert.equal(fight.short, 0);
  assert.ok(fight.has("a"));
});
test("a power-play goal frees the skater, and the box carries over a period", async () => {
  const m = await stage();
  const [t, foe] = m.teams;
  const out = foe.ice[0];
  m.penalise(out, undefined, "Tripping", 2, false);
  m.stop({ x: 0, y: 0 }, 1);
  assert.equal(foe.ice.length, 4);
  assert.equal(foe.t.pim, 2);
  while (m.phase !== "play") m.run(m.tick + 1, () => {});
  m.run(m.tick + 1, () => {});
  assert.equal(t.t.ppChances, 1);
  m.clock = 1;
  m.holder = m.flight = null;
  while (m.period === 1) m.run(m.tick + 1, () => {});
  assert.equal(m.period, 2);
  assert.ok(foe.box.list[0].left > 100);
  assert.equal(foe.ice.length, 4);
  while (m.phase !== "play") m.run(m.tick + 1, () => {});
  m.touches = [];
  assert.equal(shot(m, t.ice[0], "goal").type, "goal");
  assert.equal(t.t.ppGoals, 1);
  assert.equal(t.t.ppChances, 1);
  assert.equal(foe.box.list.length, 0);
  assert.equal(foe.ice.length, 5);
});
test("a goal in a double minor starts a second chance, and offsetting minors start none", async () => {
  const next = (m) => {
    while (m.phase !== "play") m.run(m.tick + 1, () => {});
    m.run(m.tick + 1, () => {});
  };
  let m = await stage();
  m.penalise(m.teams[1].ice[0], undefined, "High-sticking", 4, false);
  m.stop({ x: 0, y: 0 }, 1);
  next(m);
  assert.equal(m.teams[0].t.ppChances, 1);
  m.touches = [];
  shot(m, m.teams[0].ice[0], "goal");
  next(m);
  assert.equal(m.teams[0].t.ppChances, 2);
  assert.equal(m.teams[1].ice.length, 4);
  m = await stage();
  m.penalise(m.teams[0].ice[0], undefined, "Roughing", 2, false);
  m.penalise(m.teams[1].ice[0], undefined, "Roughing", 2, false);
  m.stop({ x: 0, y: 0 }, 1);
  next(m);
  assert.deepEqual(
    m.teams.map((t) => [t.t.ppChances, t.ice.length]),
    [
      [0, 4],
      [0, 4],
    ],
  );
});
test("a goal wipes out a minor that was about to be called, not a major", async () => {
  for (const [minutes, left] of [
    [2, 0],
    [5, 1],
  ]) {
    const m = await stage();
    m.control(m.teams[0].ice[0]);
    m.foul(m.teams[1].ice[0], m.teams[0].ice[0], "Hooking", minutes);
    assert.equal(m.phase, "play");
    shot(m, m.teams[0].ice[0], "goal");
    assert.equal(m.teams[1].box.list.length, left);
  }
});
test("injuries follow the rule, replace the player, and a hurt goalie is relieved", async () => {
  const m = await stage();
  const t = m.teams[0];
  m.setup.rules.injuries = false;
  m.rng = () => 0;
  m.maybeHurt(t.ice[0], 1);
  assert.equal(m.injuries.length, 0);
  m.setup.rules.injuries = true;
  const hurt = t.ice[0];
  m.maybeHurt(hurt, 1);
  const starter = t.goalie;
  m.maybeHurt(starter, 1);
  assert.equal(m.injuries.length, 2);
  assert.ok(m.injuries.every((v) => v.days > 0 && v.description));
  m.whistle("Test.", null, { x: 0, y: 0 });
  assert.ok(!t.ice.includes(hurt));
  assert.equal(t.ice.length, 5);
  assert.notEqual(t.goalie, starter);
  // The last goalie cannot leave.
  m.maybeHurt(t.goalie, 1);
  assert.equal(m.injuries.length, 2);
});
test("a bench with hardly anyone left still finishes the game", async () => {
  const [{ setup }, { LiveMatch }] = await ready;
  const m = new LiveMatch(setup(4), false);
  for (const p of m.teams[0].roster.filter((q) => !q.goalie).slice(2)) p.hurt = true;
  m.run(Infinity, () => {});
  assert.ok(m.done);
});
