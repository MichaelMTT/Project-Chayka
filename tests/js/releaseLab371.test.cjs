const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  LiveMatch,
  observeGame,
  neutral,
  skillInput,
  totals,
  labVersion,
} = require("../../scripts/releaseLab371.mjs");
const { setupOf, digest } = require("../../scripts/realism-moments-169.mjs");
const { startOf } = require("../../scripts/realism-situation-moments-169.mjs");
const { netView } = require("../../src/renderer/engine/rules.mts");
const { liveEngine } = require("../../src/renderer/sim/engine/liveEngine.mts");
const change = (player, id, delta) => ({
  player,
  version: 1,
  change: { id, origin: "synthetic", delta },
});
test("release observations preserve all 33 historical games including the command tapes", async (t) => {
  for (const [fixture, setup] of [
    [require("../fixtures/realism/169-moments.json"), (m) => setupOf(m.scenario, m.seed)],
    [require("../fixtures/realism/169-situations.json"), startOf],
  ]) {
    const sum = {};
    let absent = 0,
      changed = 0;
    for (const m of fixture.moments) {
      const g = await observeGame(setup(m), m.commands);
      assert.equal(digest(g), m.digest);
      assert.equal(g.report.engine.version, labVersion);
      assert.equal(g.opportunities, 0);
      assert.deepEqual(
        g.rows.map((r) => r.id),
        g.events.filter((e) => ["shot", "goal"].includes(e.type)).map((e) => e.id),
      );
      const frames = new Map(g.frames.map((f) => [f.t, f]));
      for (const r of g.rows) {
        const f = frames.get(r.resolvedAt),
          ids = f.onIce.slice(0, f.activeCount);
        if (!ids.includes(r.release.shooter)) absent++;
        if (r.release.groups.flat().some((p) => !ids.includes(p))) changed++;
        assert.ok(Object.isFrozen(r.release.groups[0]) && Object.isFrozen(r.release));
        assert.ok(r.release.at < r.resolvedAt);
        assert.equal(r.neutralXg === null, !r.release.keeper || r.outcome === "blocked");
        assert.equal(r.tapeXg === null, r.outcome === "blocked");
      }
      for (const c of Object.values(g.looks)) {
        assert.equal(c.chosen, c.feeds + c.late + c.immediate);
        assert.ok(c.chosen <= c.looks);
      }
      const counts = { ...totals(g.rows), ...g.exposure };
      assert.equal(counts.differences, 0);
      assert.equal(counts.empty + counts.pp + counts.pk + counts.even, counts.ticks);
      assert.ok(counts.zero > 0 && counts.zero < counts.stints);
      assert.deepEqual(
        g.shifts.flatMap((s) => s.attempts),
        g.rows.map((r) => r.id),
      );
      const seconds = new Map();
      for (const s of g.shifts) {
        const n = s.startClock - s.endClock;
        assert.ok(s.carries <= n && n > 0);
        for (let i = 0; i < 2; i++) {
          assert.equal(s.groups[i].length, s.counts[i] + Number(s.goalies[i] === null));
          for (const id of s.groups[i]) {
            const a = seconds.get(id) ?? { even: 0, pp: 0, pk: 0 };
            a[s.states[i]] += n - 1;
            const m =
              i === 1 && s.returnCounts
                ? s.counts[1] - s.returnCounts[0]
                : s.counts[i] - s.counts[1 - i];
            a[m > 0 ? "pp" : m < 0 ? "pk" : "even"]++;
            seconds.set(id, a);
          }
        }
      }
      for (const [id, v] of seconds) {
        const p = g.report.final.players[id];
        assert.deepEqual(
          [v.pp, v.pk, v.even + v.pp + v.pk],
          [p.ppToi, p.pkToi, p.toi].map((x) => Math.round(x * 10)),
        );
      }
      assert.equal(
        counts.attempts,
        counts.guardedUnblocked + counts.emptyUnblocked + counts.blocked,
      );
      assert.equal(counts.guardedUnblocked, counts.missed + counts.saved + counts.goals);
      for (const [k, v] of Object.entries(counts)) sum[k] = (sum[k] ?? 0) + v;
    }
    if (fixture.moments.length === 19)
      assert.deepEqual(
        [sum.attempts, sum.blocked, sum.emptyUnblocked, sum.guardedUnblocked, absent, changed],
        [2141, 469, 15, 1657, 425, 621],
      );
    t.diagnostic(JSON.stringify({ games: fixture.moments.length, absent, changed, ...sum }));
  }
  assert.equal(liveEngine.info.version, "0.35.0");
});

function drill({
  coach = 60,
  power = 0,
  block = false,
  selection = false,
  delta = 0,
  u = 0.99,
  type = "Wrist shot",
} = {}) {
  const setup = setupOf("base", 37199),
    lab = { attempts: 0, rows: [], opportunities: 0, input: null };
  const game = new LiveMatch(setup, false, lab),
    [t, f] = game.teams,
    p = t.ice[0],
    q = f.ice[0];
  f.staff = { ...f.staff, goalies: coach };
  p.gifts = { power };
  p.energy = q.energy = 100;
  const x = 60 * game.dir(0),
    y = 0;
  Object.assign(p, { x, y });
  Object.assign(game.puck, { x, y });
  game.holder = p;
  game.rebound = 0;
  game.clock = 8000;
  game.phase = "play";
  for (const d of f.ice) Object.assign(d, { x: 0, y: 30 });
  if (block) Object.assign(q, { x: 75 * game.dir(0), y: 0 });
  if (delta)
    lab.input = skillInput(
      setup,
      change(block ? q.id : p.id, block ? "skater.blocking" : "skater.shotVolume", delta),
    );
  const before = [p.r("shooting"), q.r("defence")];
  let n = 0;
  game.rng = () => (n++ === 0 ? u : 0.66);
  if (selection) game.look(p, t, 0.8);
  else game.fire(p, t, type, 0.8, netView(p, game.dir(0)), false);
  assert.deepEqual([p.r("shooting"), q.r("defence")], before);
  const a = game.flight;
  if (a?.kind === "shot") {
    game.tick = a.end;
    game.flyShot(a);
  }
  return lab;
}
test("neutral reference excludes coach and Power while tape still changes", () => {
  const first = drill().rows[0];
  for (const c of [{ coach: 80 }, { power: 3 }]) {
    const r = drill(c).rows[0];
    assert.deepEqual(r.release, first.release);
    assert.equal(r.neutralXg, first.neutralXg);
    assert.notEqual(r.tapeXg, first.tapeXg);
  }
  assert.equal(neutral({ ...first.release, keeper: null }), null);
  assert.equal(drill({ block: true, u: 0 }).rows[0].neutralXg, null);
});

test("one matched uniform per decision isolates shot selection and lane blocking", (t) => {
  for (const block of [false, true]) {
    const counts = [];
    for (const delta of [-10, 0, 10]) {
      let yes = 0;
      for (let i = 0; i < 100; i++) {
        const lab = drill({ selection: !block, block, delta, u: (i + 0.5) / 100 });
        assert.equal(lab.opportunities, delta ? 1 : 0);
        if (block ? lab.rows[0].outcome === "blocked" : lab.attempts > 0) yes++;
      }
      counts.push(yes);
    }
    t.diagnostic(JSON.stringify({ block, counts }));
    assert.ok(counts[0] < counts[1] && counts[1] < counts[2]);
  }
  assert.deepEqual(drill({ delta: 10 }).rows, drill().rows);
  assert.deepEqual(
    drill({ block: true, delta: 10, type: "Tip" }).rows,
    drill({ block: true, type: "Tip" }).rows,
  );
});

test("skill interface rejects scope, source, scale and version mismatches", () => {
  const setup = setupOf("base", 37199),
    team = setup.teams[0],
    valid = change(team.lines.forwards[0][0], "skater.shotVolume", 5);
  assert.deepEqual(skillInput(setup, JSON.parse(JSON.stringify(valid))), {
    player: valid.player,
    id: "skater.shotVolume",
    delta: 5,
  });
  for (const wrong of [
    { version: 2 },
    { player: "missing" },
    { player: team.lines.goalies[0] },
    { overall: 99 },
    ...[
      { origin: "measured" },
      { delta: Infinity },
      { delta: 11 },
      { id: "goalie.stopping" },
      { id: "skater.wristPower" },
      { bonus: 2 },
    ].map((x) => ({ change: { ...valid.change, ...x } })),
  ])
    assert.throws(() => skillInput(setup, { ...valid, ...wrong }));
});

test("equal decision branches preserve downstream shot evidence", () => {
  for (const options of [
    { selection: true, u: 0 },
    { block: true, u: 0.99 },
  ]) {
    const a = drill({ ...options, delta: -10 }),
      b = drill({ ...options, delta: 10 });
    assert.equal(a.attempts, 1);
    assert.deepEqual(a.rows, b.rows);
  }
  assert.equal(drill().rows[0].neutralXg, drill().rows[0].tapeXg);
});

test("synthetic interventions replay from JSON and leave the baseline reusable", async (t) => {
  const setup = setupOf("base", 37101);
  const base = digest(await observeGame(setup));
  for (const [player, id] of [
    [setup.teams[0].lines.forwards[0][0], "skater.shotVolume"],
    [setup.teams[1].lines.defence[0][0], "skater.blocking"],
  ]) {
    const args = [setup, [], change(player, id, 10)];
    const saved = JSON.stringify(args);
    const a = await observeGame(...args);
    const b = await observeGame(...JSON.parse(saved));
    assert.equal(JSON.stringify(args), saved);
    assert.equal(digest(a), digest(b));
    assert.deepEqual(a.rows, b.rows);
    assert.ok(a.opportunities > 0);
    t.diagnostic(
      JSON.stringify({ id, opportunities: a.opportunities, diverged: digest(a) !== base }),
    );
  }
  assert.equal(digest(await observeGame(setup)), base);
});

test("controlled synthetic evidence shrinks, abstains, and applies only at the selected decision", async () => {
  const { infer } = require("../../scripts/shotPrior371.mjs");
  const setup = setupOf("base", 37166),
    player = setup.teams[0].lines.forwards[0][0];
  const estimate = (looks, shots) =>
    infer(player, { protocol: "synthetic-neutral-look-v1", looks, shots });
  for (const prior of [estimate(0, 0), estimate(25, 3), estimate(4000, 400)])
    assert.equal(prior.input, null);
  for (const bad of [
    [1, 2],
    [100, -1],
    [0.5, 0],
    [10, null],
  ])
    assert.throws(() => estimate(...bad));
  assert.throws(() => infer(player, { protocol: "box-score", looks: 4000, shots: 480 }));
  const high = estimate(4000, 480),
    low = estimate(4000, 320);
  assert.ok(high.low > 0 && high.delta < 8 && low.high < 0 && low.delta > -8);
  const g = await observeGame(setup, [], high.input);
  assert.ok(g.opportunities > 0);
  assert.equal(g.opportunities, g.looks[player].looks);
  assert.equal(g.exposure.differences, 0);
});
