const test = require("node:test");
const assert = require("node:assert/strict");

const sim = "../../src/renderer/sim/";
const load = () => import(sim + "analytics/attempts.mts");
const live = { id: "blue-line-live", version: "0.32.0" };
const goalies = new Set(["keeper"]);
const event = (id, fields = {}) => ({
  id,
  t: id,
  type: "shot",
  outcome: "saved",
  period: 1,
  clock: 600,
  side: "home",
  player: "shooter",
  other: "keeper",
  x: 55,
  y: -17,
  to: { x: 89, y: 0 },
  xg: 0.12,
  strength: "5v4",
  ...fields,
});

for (const version of ["0.32.0", "0.33.0", "0.34.0", "0.35.0"])
  test(
    version + " shot origins, outcomes, danger, and strength respect the recorded play",
    async () => {
      const { shotAttempts, shotTotals } = await load();
      const shots = shotAttempts(
        [
          event(1, { type: "goal" }),
          event(2, { side: "away", period: 2, xg: 0.119999 }),
          event(3, {
            period: 2,
            x: 4,
            y: -12,
            to: { x: -3, y: -12 },
            xg: null,
            outcome: "blocked",
          }),
          event(4, { outcome: "missed", xg: 0.4 }),
          event(5, { type: "goal", other: undefined }),
          event(6, { type: "goal", xg: undefined }), // Notification paired with a shot on old tapes.
          event(7, { x: undefined, strength: undefined }),
          event(8, { type: "shootout", period: 5 }),
          event(9, { period: 4 }),
          event(11),
        ],
        10,
        false,
        goalies,
        { ...live, version },
      );
      assert.deepEqual(
        shots.map((s) => s.event.id),
        [1, 2, 3, 4, 5, 7, 9],
      );
      assert.deepEqual(shots[1].spot, { x: -55, y: 17 });
      assert.deepEqual(shots[2].spot, { x: -4, y: 12 });
      assert.equal(shots[0].danger, "High danger");
      assert.equal(shots[1].danger, "Normal danger");
      assert.equal(shots[1].strength, "4 on 5");
      assert.equal(shots[2].xg, null);
      assert.equal(shots[3].danger, null);
      assert.equal(shots[4].danger, null);
      assert.equal(shots[5].spot, null);
      assert.equal(shots[5].strength, null);
      const totals = shotTotals(shots, "home");
      assert.deepEqual(
        { ...totals, xg: totals.xg.toFixed(2) },
        {
          attempts: 6,
          onGoal: 4,
          goals: 2,
          blocked: 1,
          unknownOutcome: 0,
          known: 5,
          xg: "0.88",
        },
      );
    },
  );

test("historical and unknown engine semantics stay distinct", async () => {
  const { shotAttempts } = await load();
  const historical = { id: "blue-line-live", version: "0.2.0" };
  const preview = { id: "blue-line-preview", version: "1" };
  const future = { id: "blue-line-live", version: "0.99.0" };
  const read = (engine, ...events) => shotAttempts(events, Infinity, true, goalies, engine);
  assert.equal(read(historical, event(1, { xg: 0.075 }))[0].danger, "Normal danger");
  assert.equal(read(historical, event(1, { xg: 0.0751 }))[0].danger, "High danger");
  assert.equal(read(preview, event(1, { xg: 0.14 }))[0].danger, "Normal danger");
  assert.equal(read(future, event(1))[0].danger, null);
  assert.equal(read(future, event(1, { outcome: "blocked" }))[0].spot, null);
  assert.equal(read(live, event(1, { period: 5 }))[0].event.period, 5);
});

test("Flow uses team totals, guards unseen states and never infers preview dump-ins", async () => {
  const { flowRows } = await load();
  const state = {
    t: 60,
    teams: [
      { possession: 20, zone: 8, entries: 5, entriesCarried: 3, giveaways: 2, takeaways: 1 },
      { possession: 19, entries: 0, entriesCarried: 0, giveaways: 3, takeaways: 4 },
    ],
  };
  assert.deepEqual(flowRows(state, 59, live), []);
  const entries = new Map(flowRows(state, 60, live).map((r) => [r.key, [r.home, r.away]]));
  assert.deepEqual(entries.get("zone"), [8, null]);
  assert.deepEqual(entries.get("dumpIns"), [2, 0]);
  assert.deepEqual(entries.get("giveaways"), [2, 3]);
  const preview = flowRows(state, 60, { id: "blue-line-preview", version: "1" });
  assert.equal(preview.find((r) => r.key === "entries").label, "Entry attempts");
  assert.ok(
    preview
      .filter((r) => ["dumpIns", "entriesCarried"].includes(r.key))
      .every((r) => r.home === null && r.away === null),
  );
});

test("seed 12 shot totals reconcile with the current game report and frozen legacy goals", async () => {
  const { shotAttempts, shotTotals } = await load();
  const { engine, engineFor } = await import(sim + "engine/registry.mts");
  const { createLeague, defaultConfig } = await import(sim + "franchise/create.mts");
  const { setupFor } = await import(sim + "franchise/lines.mts");
  const league = createLeague({
    ...defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 12,
  });
  const legacy = await require("./pre033Inputs.cjs")(12);
  for (const [matchEngine, setup] of [
    [engine(), setupFor(league, league.schedule[0])],
    [legacy.engine, legacy.setup],
    [engineFor({ id: "blue-line-live", version: "0.2.0" }), legacy.setup],
  ]) {
    const keepers = new Set(
      setup.teams.flatMap((t) => t.players.filter((p) => p.position === "G").map((p) => p.id)),
    );

    const report = await matchEngine.result(setup);
    const shots = shotAttempts(
      report.events,
      report.final.t,
      setup.rules.playoff,
      keepers,
      matchEngine.info,
    );
    for (const [i, side] of ["home", "away"].entries()) {
      const totals = shotTotals(shots, side);
      assert.equal(totals.attempts, report.final.teams[i].attempts);
      assert.equal(totals.onGoal, report.final.teams[i].shots);
      assert.equal(
        totals.goals,
        report.final.byPeriod[i].slice(0, 4).reduce((a, b) => a + b, 0),
      );
      if (matchEngine === engine() || matchEngine === legacy.engine) {
        assert.ok(Math.abs(totals.xg - report.final.teams[i].xg) < 0.0001);
        const highDanger = setup.teams[1 - i].players
          .filter((p) => keepers.has(p.id))
          .reduce((n, p) => n + report.final.players[p.id].hdsa, 0);
        assert.equal(
          shots.filter((s) => s.event.side === side && s.danger === "High danger").length,
          highDanger,
        );
      }
    }
  }
});
