const test = require("node:test");
const assert = require("node:assert/strict");
const { setupOf, digest } = require("../../scripts/realism-moments-169.mjs");
const stock = require("../../src/renderer/sim/engine/liveEngine.mts").liveEngine;
const lab = require("../../scripts/vectorLab238.mjs");
const d = require("../../scripts/deviationReplay238.mjs");
const setup = () => setupOf("base", 23812);
const tape = [
  { at: 0, side: "home", command: { type: "tactics", tactics: { entry: "Dump and chase" } } },
];
const probes = (s) =>
  s.teams[0].players
    .filter((p) => p.position !== "G")
    .map((p) => ({
      player: p.id,
      axis:
        p.id === s.teams[0].lines.forwards[0][0]
          ? "endurance"
          : p.id === s.teams[0].lines.defence[0][0]
            ? "stickChecking"
            : "combined",
      delta: 1,
    }));
test("private replay rejects missing metadata, invalid probes and malformed command times", () => {
  const s = setup(),
    [row] = probes(s),
    save = JSON.parse(d.record(s, tape, [row]));
  for (const patch of [
    { changes: undefined },
    { base: "old" },
    { engine: "0.35.0" },
    { revision: "old" },
    { extra: true },
    { tape: null },
    { setup: null },
  ]) {
    assert.throws(() => d.replay(JSON.stringify({ ...save, ...patch })));
  }
  for (const patch of [
    { axis: "grade" },
    { delta: 2 },
    { delta: NaN },
    { delta: null },
    { delta: "1" },
    { player: "not-on-roster" },
    { player: s.teams[0].lines.goalies[0] },
    { bonus: 1 },
  ])
    assert.throws(() => d.record(s, tape, [{ ...row, ...patch }]));
  assert.throws(() => d.record(s, tape, [row, row]));
  for (const patch of [
    { side: "bad" },
    { at: 0.01 },
    { at: Infinity },
    { at: -1 },
    { command: { type: "timeout", extra: true } },
  ])
    assert.throws(() => d.record(s, [{ ...tape[0], ...patch }]));
  assert.throws(() => d.record(s, [{ ...tape[0], at: 1 }, ...tape]));
  assert.throws(() => lab.replay(JSON.stringify(save)));
  assert.throws(() => d.replay(lab.record(s, tape)));
});

test("one tape reproduces player-specific movement, checking and legal-clock workload without patching stock", async () => {
  const s = setup(),
    initial = structuredClone(s),
    changes = probes(s);
  const recording = d.record(s, tape, changes);
  await lab.engine();
  const basePush = lab.LiveMatch.prototype.push;
  const a = await d.play(s, tape, changes);
  assert.deepEqual(s, initial);
  assert.deepEqual(JSON.parse(recording).tape, tape);
  assert.equal(a.report.engine.version, d.version);
  assert.equal(a.exposure.differences, 0);
  for (const k of ["speed", "acceleration", "agility"]) assert.ok(a.changed[k] > 0);
  assert.ok(a.reads["skater.stickChecking"] > 0);
  const id = changes.find((c) => c.axis === "endurance").player;
  assert.deepEqual([...a.loadTicks.keys()], [id]);
  assert.ok(a.loadTicks.get(id) > 0);
  assert.equal(
    a.loadTicks.get(id),
    a.shifts.reduce(
      (n, s) => n + (!s.postHorn && s.groups[0].includes(id) ? s.endTick - s.startTick : 0),
      0,
    ),
  );
  assert.equal(d.LiveMatch.prototype.read.call({ clock: -1 }, { id }, "stickChecking"), undefined);
  const b = await d.replay(recording);
  assert.equal(digest(a), digest(b));
  assert.deepEqual(a.loadTicks, b.loadTicks);
  assert.deepEqual(a.changed, b.changed);
  assert.deepEqual(a.report, b.report);
  assert.equal(lab.LiveMatch.prototype.push, basePush);
  assert.equal(stock.info.version, "0.35.0");
});

test("zero changes retain previous vector lab motion and preserve the old recording", async () => {
  const s = setup();
  const prior = lab.record(s, tape);
  const a = await lab.replay(prior);
  const b = await d.play(
    s,
    tape,
    probes(s).map((c) => ({ ...c, delta: 0 })),
  );
  assert.equal(digest(a), digest(b));
  assert.deepEqual(b.changed, { speed: 0, acceleration: 0, agility: 0 });
  assert.equal(b.loadTicks, undefined);
  assert.deepEqual(b.reads, {});
  assert.equal(lab.record(s, tape), prior);
});
