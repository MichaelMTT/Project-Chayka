const assert = require("node:assert/strict");
const test = require("node:test");
require("../../scripts/transportPin238.mjs");
const { setupOf, digest } = require("../../scripts/realism-moments-169.mjs");
const { startOf } = require("../../scripts/realism-situation-moments-169.mjs");
const { prepare, route, reader, seal, binding, job } = require("../../scripts/transport238.mts");
const { engineFor, engine } = require("../../src/renderer/sim/engine/registry.mts");
const original = engine();
const packet = (s) => ({
  version: 2,
  players: [
    {
      player: s.teams[0].lines.forwards[0][0],
      skills: { "skater.shotVolume": { kind: "fictional-prior", low: 35, value: 60, high: 85 } },
    },
  ],
});
test("private worker and archive fail closed on route, recipe, vector, player or tape changes", async () => {
  const s = setupOf("base", 2387103),
    v = packet(s),
    setup = prepare(s, v),
    log = [
      { at: 0, side: "home", command: { type: "tactics", tactics: { entry: "Dump and chase" } } },
    ];
  v.players[0].skills["skater.shotVolume"].value = 70;
  assert.equal(setup.lab.vector.players[0].skills["skater.shotVolume"].value, 60);
  assert.equal(engineFor(route.info), undefined);
  const { report } = await job({ engine: route.info, setup, log });
  const file = await seal(
    { id: "test", season: 2026 },
    { id: s.matchId, date: "2026-10-20" },
    setup,
    log,
    report,
  );
  assert.equal(await reader(JSON.parse(JSON.stringify(file))), route);
  for (const edit of [
    (a) => delete a.setup.lab,
    (a) => delete a.binding,
    (a) => (a.engine.version = "0.35.0"),
    (a) => (a.setup.lab.recipe = "other"),
    (a) => a.log.pop(),
    (a) => (a.setup.lab.vector.players[0].player = "other"),
    (a) => (a.setup.lab.vector.players[0].skills["skater.shotVolume"].value = 70),
  ]) {
    const f = structuredClone(file);
    edit(f);
    await assert.rejects(reader(f));
  }
  const { binding: stamp, ...f } = file;
  f.digest = "unknown:abc";
  await assert.rejects(reader({ ...f, binding: await binding(f) }));
  await assert.rejects(job({ engine: original.info, setup, log }));
  await assert.rejects(route.result(s));
  assert.equal(engine(), original);
});
for (const name of ["moments", "situations"])
  for (const m of require("../fixtures/realism/169-" + name + ".json").moments) {
    test("neutral routed " + name + " " + m.id, async () => {
      const s = name === "moments" ? setupOf(m.scenario, m.seed) : startOf(m);
      const log = (m.commands ?? []).map(({ at, side, command }) => ({ at, side, command }));
      const input = prepare(s, packet(s));
      const session = await route.open(input, log);
      const first = await session.advance(17.3),
        last = await session.advance(Infinity);
      const report = session.report();
      session.close();
      assert.equal(
        digest({
          frames: first.frames.concat(last.frames),
          events: first.events.concat(last.events),
          score: report.score,
        }),
        m.digest,
      );
      assert.deepEqual(await route.result(input, log), {
        ...report,
        events: report.events.filter((e) => e.type !== "pass"),
      });
    });
  }

test("the replay viewer receives no additional player priors and cannot probe altered inputs", async () => {
  const { playback } = require("../../scripts/transport238.mts");
  const raw = setupOf("base", 2387104),
    s = prepare(raw, packet(raw));
  const file = await seal(
    { id: "test", season: 2026 },
    { id: s.matchId, date: "2026-10-20" },
    s,
    [],
    await route.result(s),
  );
  const view = await playback(file);
  file.setup.seed++;
  assert.deepEqual(view.setup, raw);
  const session = await view.engine.open(view.setup, view.log);
  assert.deepEqual(session.setup, raw);
  await assert.rejects(session.send("home", { type: "timeout" }));
  session.close();
  await assert.rejects(view.engine.open({ ...raw, seed: raw.seed + 1 }, view.log));
  await assert.rejects(
    view.engine.result(view.setup, [{ at: 0, side: "home", command: { type: "timeout" } }]),
  );
});
test("the compact lab envelope restores the exact game, rejecting damage and wrong codecs", async () => {
  const { pack, restore } = require("../../scripts/transportCodec238.mjs");
  const s = setupOf("base", 2387105),
    input = prepare(s, packet(s));
  const file = await seal(
    { id: "test", season: 2026 },
    { id: s.matchId, date: "2026-10-20" },
    input,
    [],
    await route.result(input),
  );
  const copy = await pack(file);
  assert.equal(typeof copy.setup.lab, "string");
  assert.deepEqual(await restore(copy), file);
  assert.equal(await reader(await restore(JSON.parse(JSON.stringify(copy)))), route);
  await assert.rejects(restore(file));
  const bad = structuredClone(copy);
  bad.setup.seed++;
  await assert.rejects(restore(bad));
  copy.setup.lab = copy.setup.lab.slice(0, -8);
  await assert.rejects(restore(copy));
});
