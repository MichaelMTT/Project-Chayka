const test = require("node:test");
const assert = require("node:assert/strict");
const fixture = require("./replayLineup.cjs");
const root = "../../src/renderer/sim/";

// Exact timestamps and the three-stage overtime sequence were recorded on 0.34.
const recorded = async () =>
  (await import(root + "engine/registry.mts")).engineFor({
    id: "blue-line-live",
    version: "0.34.0",
  });
async function setup(seed) {
  const { completeUnits } = await import(root + "franchise/unitLines.mts");
  const input = fixture(seed);
  for (const team of input.teams) team.lines = completeUnits(team.lines);
  return input;
}

test("active engine announces the correct units when a penalty starts", async () => {
  const { engine } = await import(root + "engine/registry.mts");
  const session = await engine().open(await setup(7001));
  try {
    const { states } = await session.advance(Infinity);
    const changes = states.filter(
      (s, i) => ["5v4", "4v5"].includes(s.strength) && states[i - 1]?.strength === "5v5",
    );
    assert.ok(changes.length);
    for (const s of changes)
      assert.deepEqual(
        s.units.map((u) => u.special),
        s.strength === "5v4" ? ["pp", "pk"] : ["pk", "pp"],
      );
  } finally {
    session.close();
  }
});
test("both benches report the power play immediately on a box return or a new penalty", async () => {
  const engine = await recorded();
  for (const [seed, at, previous, strength, special] of [
    [7006, 3164.4, "4v4", "5v4", ["pp", "pk"]],
    [7001, 1912.6, "5v5", "4v5", ["pk", "pp"]],
  ]) {
    const session = await engine.open(await setup(seed));
    try {
      const { states } = await session.advance(Infinity);
      const after = states.find(
        (s, i) => s.t === at && s.strength === strength && states[i - 1]?.strength === previous,
      );
      assert.ok(after, String(seed));
      assert.deepEqual(
        after.units.map((u) => u.special),
        special,
      );
      assert.ok(after.units.every((u) => !u.reduced));
    } finally {
      session.close();
    }
  }
});

test("7025 waits through OT 4v3 and live 4v4 for the queued away trio, including on reopen", async () => {
  const { engineFor } = await import(root + "engine/registry.mts");
  const { MatchController } = await import(root + "match/controller.mts");
  const { archive, verify } = await import(root + "franchise/replay.mts");
  const input = await setup(7025);
  const c = await MatchController.open(await recorded(), input);
  try {
    const request = { unit: "threeOnThree", index: 1 };
    const receipt = await c.send("away", { type: "next-unit", request });
    assert.equal(receipt.status, "accepted");
    await c.advanceTo("end");
    const ot = c.tape.states.filter((s) => s.period === 4);
    assert.deepEqual([...new Set(ot.map((s) => s.strength))], ["4v3", "4v4", "3v3"]);
    for (const s of ot) {
      const expected = {
        "4v3": ["powerPlayFour", "penaltyKillThree"],
        "4v4": ["fourOnFour", "fourOnFour"],
        "3v3": ["threeOnThree", "threeOnThree"],
      }[s.strength];
      assert.deepEqual(
        s.units.map((u) => u.reduced),
        expected,
        String(s.t),
      );
      assert.deepEqual(
        s.units.map((u) => u.special),
        s.strength === "4v3" ? ["pp", "pk"] : [null, null],
      );
    }
    const when = ot.find((s) => s.strength === "3v3").t;
    assert.equal(c.effect(receipt).t, when);
    assert.deepEqual(
      c
        .events()
        .filter((e) => e.deployed)
        .map((e) => [e.t, e.side, e.deployed]),
      [[when, "away", request]],
    );
    const frame = c.tape.frames.find((f) => f.t === when);
    const active = frame.onIce.slice(0, frame.activeCount);
    assert.ok(input.teams[1].lines.threeOnThree[1].every((id) => active.includes(id)));
    for (const f of c.tape.frames) {
      if (f.t < ot[0].t) continue;
      assert.equal(new Set(f.onIce).size, f.onIce.length);
      if (f.carrier) assert.ok(f.onIce.slice(0, f.activeCount).includes(f.carrier));
    }
    const saved = JSON.parse(
      JSON.stringify(
        archive(
          { id: "test", season: 2026 },
          { id: input.matchId, date: "2026-01-01" },
          input,
          c.log,
          c.report,
        ),
      ),
    );
    const played = await verify(saved, engineFor);
    const reopened = await played.open(saved.setup, saved.log);
    try {
      const batch = await reopened.advance(Infinity);
      assert.deepEqual(
        batch.states.filter((s) => s.period === 4),
        ot,
      );
      assert.deepEqual(
        batch.frames.filter((f) => f.t >= ot[0].t),
        c.tape.frames.filter((f) => f.t >= ot[0].t),
      );
      assert.deepEqual(reopened.report(), c.report);
    } finally {
      reopened.close();
    }
  } finally {
    c.close();
  }
});
