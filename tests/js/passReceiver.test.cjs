const assert = require("node:assert/strict");
const test = require("node:test");
const { setup } = require("../fixtures/engine/blue-line-live-0.29.0-receiver.json");

// Observe the control call independently of the receiver chosen for the event.
// Walk in short batches so even long overtimes need only a few seconds of tape.
async function compare(input, fresh = false) {
  const { LiveMatch: Prior } =
    await import("../../src/renderer/sim/engine/frozen/live-0.25.0/live.mts");
  // Compare the recorded trajectory before 0.33 changed zone entry decisions.
  const { LiveMatch } = fresh
    ? await import("../../src/renderer/engine/live.mts")
    : await import("../../src/renderer/sim/engine/frozen/live-0.32.0/live.mts");
  const liveEngine = fresh
    ? (await import("../../src/renderer/sim/engine/liveEngine.mts")).liveEngine
    : (await import("../../src/renderer/sim/engine/frozen/live-0.32.0/index.mts")).live0320;
  const { passLinks } = await import("../../src/renderer/sim/analytics/derive.mts");
  // A current run is compared with a second, uninstrumented run on the same
  // engine. The historical comparison retains the original 0.25 control.
  const [old, game] = [fresh ? LiveMatch : Prior, LiveMatch].map(
    (E) => new E(structuredClone(input), true),
  );
  const { control, passed, fire } = game;
  const draws = [],
    changes = new Map();
  const counts = {
    complete: 0,
    alternate: 0,
    failed: 0,
    intercepted: 0,
    tips: 0,
    frames: 0,
    random: 0,
  };
  let next = 0;
  const original = old.rng,
    current = game.rng;
  old.rng = () => {
    const n = original();
    draws.push(n);
    return n;
  };
  game.rng = () => {
    const n = current();
    assert.equal(n, draws[next++]);
    return n;
  };
  game.passed = function (f, receiver, at) {
    const before = this.events.length;
    passed.call(this, f, receiver, at);
    if (f.free) {
      assert.equal(this.events.length, before);
      return;
    }
    if (receiver) return;
    counts.failed++;
    const e = this.events.at(-1);
    assert.equal(e.outcome, "failed");
    assert.equal(e.other, f.to.id);
    assert.equal(e.text, f.from.name + " to " + f.to.name + ".");
  };
  game.fire = function (p, t, type, ...rest) {
    if (type === "Tip") counts.tips++;
    return fire.call(this, p, t, type, ...rest);
  };
  game.control = function (p, ...args) {
    const f = this.flight;
    if (args[0] === "interception") counts.intercepted++;
    if (f?.kind === "pass" && !f.free) {
      counts.complete++;
      const e = this.events.at(-1);
      assert.equal(e.type, "pass");
      assert.equal(e.outcome, "complete");
      assert.equal(e.player, f.from.id);
      assert.equal(e.other, p.id);
      assert.equal(e.text, f.from.name + " to " + p.name + ".");
      if (p !== f.to) {
        counts.alternate++;
        changes.set(e.id, { other: f.to.id, text: f.from.name + " to " + f.to.name + "." });
        assert.deepEqual(passLinks([e], e.side), [
          { from: f.from.id, to: p.id, made: 1, tried: 1 },
        ]);
      }
    }
    return control.call(this, p, ...args);
  };
  const log = [];
  for (let tick = 500; !old.done; tick += 500) {
    for (const m of [old, game]) m.run(tick, () => {});
    assert.equal(next, draws.length);
    counts.random += next;
    draws.length = next = 0;
    const a = old.take(),
      b = game.take();
    counts.frames += a.frames.length;
    log.push(...b.events);
    const normalized = b.events.map((e) =>
      changes.has(e.id) ? { ...e, ...changes.get(e.id) } : e,
    );
    assert.deepEqual(fresh ? b : { ...b, events: normalized }, a);
    assert.deepEqual(
      game.teams.map((t) => t.tactics),
      old.teams.map((t) => t.tactics),
    );
  }
  assert.equal(
    counts.complete,
    log.filter((e) => e.type === "pass" && e.outcome === "complete").length,
  );
  assert.equal(
    counts.failed,
    log.filter((e) => e.type === "pass" && e.outcome === "failed").length,
  );
  // The entire event stream was compared above. Use identical report metadata.
  const report = game.report(liveEngine.info, []);
  const { pressureTrace, slotTime, ...legacy } = report;
  assert.equal(pressureTrace.version, 1);
  assert.equal(slotTime.version, 1);
  assert.deepEqual(fresh ? report : legacy, old.report(liveEngine.info, []));
  return {
    log,
    changes,
    counts,
    score: report.score,
    shots: report.final.teams.map((t) => t.shots),
  };
}

test("#218 alternate catches identify the receiver without changing any play", async () => {
  const { log, changes, counts } = await compare(setup);
  assert.equal(counts.complete, 859);
  assert.equal(counts.alternate, 16);
  assert.ok(counts.failed > 0 && counts.intercepted > 0);
  const pass = log.find((e) => e.id === 397);
  assert.equal(pass.t, 1024.7);
  assert.equal(changes.get(pass.id).other, "p879");
  assert.equal(pass.other, "p892");
  assert.equal(pass.text, "Nathan Fontaine to Hunter Whitaker.");
  const shot = log.find((e) => e.id === 398);
  assert.equal(shot.player, pass.other);
  assert.equal(shot.shotType, "One-timer");
  assert.equal(shot.outcome, "saved");
});

test("#218 tips and failed passes keep their original outcomes", async () => {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { setupFor } = await import("../../src/renderer/sim/franchise/lines.mts");
  const l = createLeague({ ...defaultConfig(), seed: 100 });
  const end = process.env.CHAYKA_PASS_SAMPLE === "12" ? 12 : 2;
  for (let i = 1; i < end; i++) {
    const input =
      i === 1 ? (await require("./pre033Inputs.cjs")(100)).setup : setupFor(l, l.schedule[i]);
    input.seed = 7001 + i;
    const { counts, log } = await compare(input);
    if (i === 1) assert.equal(counts.tips, 2);
    assert.equal(log.filter((e) => e.shotType === "Tip").length, counts.tips);
  }
});

test("current entry decisions keep completed receivers, tips and failures tied to the actual play", async () => {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { setupFor } = await import("../../src/renderer/sim/franchise/lines.mts");
  const l = createLeague({ ...defaultConfig(), seed: 100 });
  const input = setupFor(l, l.schedule[1]);
  input.seed = 7005; // Includes a tip and an alternate catch on 0.34.
  const { counts, log } = await compare(input, true);
  assert.ok(counts.tips > 0 && counts.failed > 0 && counts.alternate > 0 && counts.intercepted > 0);
  assert.equal(log.filter((e) => e.shotType === "Tip").length, counts.tips);
});
