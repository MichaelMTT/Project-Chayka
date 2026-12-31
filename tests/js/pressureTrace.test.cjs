const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
function fixture(kind, forecheck) {
  const { setup } = structuredClone(
    require("../fixtures/engine/blue-line-live-0.29.0-" + kind + ".json"),
  );
  for (const sheet of setup.teams) sheet.adapts = false;
  const log = ["home", "away"].map((side) => ({
    at: 90,
    side,
    command: { type: "tactics", tactics: { forecheck } },
  }));
  return { setup, log };
}

test("late pressure records only extra carrier checks with unchanged 0.31 motion and draws", async (t) => {
  const { LiveMatch: Prior } = await import(sim + "engine/frozen/live-0.31.0/live.mts");
  // Compare the recorded trajectory before 0.33 changed zone entry decisions.
  const { LiveMatch } = await import("../../src/renderer/sim/engine/frozen/live-0.32.0/live.mts");
  const { engineFor } = await import(sim + "engine/registry.mts");
  const oldEngine = engineFor({ id: "blue-line-live", version: "0.31.0" });
  let frames = 0,
    drawCount = 0;
  for (const [kind, forecheck] of [
    ["receiver", "1-1-3"],
    ["coached", "1-1-3"],
    ["overtime", "2-1-2"],
    ["power-play", "2-3"],
  ]) {
    const { setup, log } = fixture(kind, forecheck);
    const [old, game] = [Prior, LiveMatch].map((E) => new E(structuredClone(setup), true));
    const draws = [],
      events = [],
      observed = [];
    const a = old.rng,
      b = game.rng;
    let index = 0;
    old.rng = () => {
      const n = a();
      draws.push(n);
      return n;
    };
    game.rng = () => {
      const n = b();
      assert.equal(n, draws[index++]);
      return n;
    };
    // Observe both actual skating targets after bench redirects on the prior engine.
    const push = old.push;
    old.push = function (p, ...args) {
      const team = this.teams[p.i];
      if (
        p === team.second &&
        this.holder &&
        this.holder.i !== p.i &&
        team.first &&
        team.plan === "press" &&
        this.puck.x * this.dir(p.i) > 25 &&
        this.teams.every((u) => u.count === 5 && !u.pulled) &&
        p.effort === 1 &&
        team.first.effort === 1 &&
        forecheck === "1-1-3" &&
        !observed.some((x) => x.side === team.side) &&
        this.routes.get(team)?.[0]?.off !== team.first
      ) {
        observed.push({
          side: team.side,
          t: this.time,
          period: this.period,
          clock: this.clock / 10,
          score: this.teams.map((u) => u.score),
          requested: forecheck,
          system: team.tactics.forecheck,
          reason: "trailing-late",
          checker: p.id,
          carrier: this.holder.id,
        });
      }
      return push.call(this, p, ...args);
    };
    for (let tick = 500; !old.done; tick += 500) {
      for (const m of [old, game])
        m.run(tick, (k) => {
          if (k === 900) for (const u of m.teams) m.setTactics(u.i, { ...u.own, forecheck });
        });
      assert.equal(index, draws.length);
      drawCount += index;
      index = draws.length = 0;
      const batch = old.take();
      frames += batch.frames.length;
      events.push(...batch.events);
      assert.deepEqual(game.take(), batch);
    }
    const prev = old.report(oldEngine.info, events),
      now = game.report(engineFor({ id: "blue-line-live", version: "0.32.0" }).info, events);
    const { pressureTrace, engine: info, ...rest } = now;
    assert.deepEqual({ ...rest, engine: prev.engine }, prev);
    assert.equal(info.version, "0.32.0");
    assert.equal(observed.length, forecheck === "1-1-3" ? 1 : 0);
    assert.deepEqual(pressureTrace, { version: 1, assignments: observed });
    const quick = await engineFor({ id: "blue-line-live", version: "0.32.0" }).result(setup, log);
    assert.deepEqual(quick.pressureTrace, pressureTrace);
    assert.deepEqual(quick.final, prev.final);
  }
  t.diagnostic(JSON.stringify({ frames, drawCount }));
});

test("recorded commands retain the snapshot on reopen and old reports stay absent", async () => {
  const { archive, verify } = await import(sim + "franchise/replay.mts");
  const { engineFor } = await import(sim + "engine/registry.mts");
  const { setup, log } = fixture("receiver", "1-1-3");
  const save = async (e) =>
    JSON.parse(
      JSON.stringify(
        archive(
          { id: "fixture", season: 2026 },
          { id: setup.matchId, date: "2026-01-01" },
          setup,
          log,
          await e.result(setup, log),
        ),
      ),
    );
  const old = await save(engineFor({ id: "blue-line-live", version: "0.31.0" })),
    now = await save(engineFor({ id: "blue-line-live", version: "0.32.0" }));
  assert.equal("pressureTrace" in old, false);
  assert.equal(old.digest, now.digest);
  const selected = await verify(now, engineFor);
  const session = await selected.open(now.setup, now.log);
  await session.advance(Infinity);
  const report = session.report();
  session.close();
  assert.deepEqual(report.pressureTrace, now.pressureTrace);
  assert.equal(now.pressureTrace.assignments[0].requested, "1-1-3");
  assert.equal((await verify(old, engineFor)).info.version, "0.31.0");
});
