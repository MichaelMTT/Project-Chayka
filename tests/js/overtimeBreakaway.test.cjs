const test = require("node:test");
const assert = require("node:assert/strict");
const fixture = require("./replayLineup.cjs");
const sim = "../../src/renderer/sim/";
async function input(seed) {
  const { completeUnits } = await import(sim + "franchise/unitLines.mts");
  const s = fixture(seed);
  for (const team of s.teams) team.lines = completeUnits(team.lines);
  return s;
}

async function overtime(seed, tick) {
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  // Recreate the approach before new net routing changes possession.
  const { LiveMatch: Prior } = await import(sim + "engine/frozen/live-0.33.0/live.mts");
  const game = new Prior(await input(seed), false);
  game.period = 3;
  game.openPeriod();
  game.run(tick - 1, () => {});
  Object.setPrototypeOf(game, LiveMatch.prototype);
  game.run(tick, () => {});
  return game;
}

test("a clear OT breakaway in the slot beats a lower-value trailing outlet in either direction", async () => {
  const { netView, goalChance } = await import("../../src/renderer/engine/rules.mts");
  for (const [seed, tick, id, outlet, dir] of [
    [91312, 1936, "p880", "p876", 1],
    [91311, 521, "p703", "p705", -1],
  ]) {
    const game = await overtime(seed, tick);
    const shot = game.flight;
    assert.equal(shot?.kind, "shot", String(seed));
    assert.equal(shot.by.id, id);
    assert.equal(shot.breakaway, true);
    const p = shot.by,
      team = game.teams[p.i],
      foe = game.teams[1 - p.i];
    assert.equal(game.dir(p.i), dir);
    assert.equal(game.state().strength, "3v3");
    assert.ok(game.alone(p, dir, team, foe));
    assert.ok(foe.ice.every((q) => (p.x - q.x) * dir > 13));
    // Compare the previously selected receiver at the projected catch, before pass error.
    const q = team.byId.get(outlet);
    const dt = Math.hypot(p.x - q.x, p.y - q.y) / 62;
    const catchAt = { x: q.x + q.vx * dt, y: q.y + q.vy * dt };
    const solo = goalChance({ ...netView(p, dir), breakaway: true });
    assert.ok(solo > 0.12 && solo > 2 * goalChance(netView(catchAt, dir)));
  }
});

test("pressure, a wide approach or arriving help keeps the OT pass available", async () => {
  for (const [seed, tick, id] of [
    [91301, 3071, "p882"],
    [91304, 854, "p882"],
    [91309, 519, "p876"],
  ]) {
    const game = await overtime(seed, tick);
    assert.equal(game.flight?.kind, "pass", String(seed));
    assert.equal(game.flight.to.id, id);
  }
  for (const change of ["support", "pursuit", "wide"]) {
    const game = await overtime(91312, 1935);
    const p = game.holder,
      team = game.teams[p.i],
      foe = game.teams[1 - p.i];
    assert.equal(p.id, "p880");
    if (change === "wide") Object.assign(p, { y: -14, vy: 0 });
    else {
      const q = change === "support" ? team.byId.get("p876") : foe.ice[0];
      Object.assign(q, { x: p.x - 6, y: p.y + 14, vx: p.vx + 7, vy: -10 });
      assert.equal(game.alone(p, 1, team, foe), false);
    }
    game.pass(p, team, 0);
    assert.equal(game.flight?.kind, "pass", change);
  }
});

test("frozen 0.33 seed 91602 takes the shot in natural overtime and reopens at the same release", async () => {
  const { engineFor } = await import(sim + "engine/registry.mts");
  const { MatchController } = await import(sim + "match/controller.mts");
  const { archive, verify } = await import(sim + "franchise/replay.mts");
  const setup = await input(91602);
  const recorded = engineFor({ id: "blue-line-live", version: "0.33.0" });
  const live = await MatchController.open(recorded, setup, { mode: "Instant" });
  try {
    await live.advanceTo("end");
    const shot = live.events().find((e) => e.t >= 4294.3 && e.player === "p703");
    assert.equal(shot?.period, 4);
    assert.equal(shot.type === "shot" || shot.type === "goal", true);
    assert.equal(shot.strength, "3v3");
    assert.ok(shot.xg > 0.12);
    const saved = JSON.parse(
      JSON.stringify(
        archive(
          { id: "ot", season: 2026 },
          { id: setup.matchId, date: "2026-01-01" },
          setup,
          live.log,
          live.report,
        ),
      ),
    );
    const replay = await MatchController.open(await verify(saved, engineFor), saved.setup, {
      mode: "Instant",
      log: saved.log,
    });
    try {
      assert.ok(replay.recorded);
      await replay.advanceTo("end");
      replay.seek(shot.t - 0.1);
      assert.ok(!replay.events().some((e) => e.id === shot.id));
      replay.seek(shot.t);
      assert.deepEqual(replay.report, live.report);
      const window = (tape) => tape.frames.filter((f) => f.t >= 4294 && f.t <= shot.t + 1);
      const frames = window(live.tape);
      assert.ok(frames.some((f) => f.carrier === "p703"));
      assert.deepEqual(window(replay.tape), frames);
      assert.deepEqual(
        replay.events().find((e) => e.id === shot.id),
        shot,
      );
    } finally {
      replay.close();
    }
  } finally {
    live.close();
  }
});
