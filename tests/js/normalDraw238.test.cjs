const test = require("node:test");
const assert = require("node:assert/strict");
const { Worker } = require("node:worker_threads");
const { once } = require("node:events");
const { engine } = require("../../src/renderer/sim/engine/registry.mts");
const { createLeague, defaultConfig } = require("../../src/renderer/sim/franchise/create.mts");
const { setupFor } = require("../../src/renderer/sim/franchise/lines.mts");
const { archive } = require("../../src/renderer/sim/franchise/replay.mts");
const { shotAttempts, flowRows } = require("../../src/renderer/sim/analytics/attempts.mts");

test("normal worker routes only exact draw packets and preserves stock responses", async (t) => {
  const w = new Worker(
    `const {parentPort}=require('node:worker_threads');
 global.self={postMessage:d=>parentPort.postMessage(d)};
 import('./src/renderer/sim/engine/worker.mts').then(()=>parentPort.on("message",data=>self.onmessage({data})));`,
    { eval: true },
  );
  t.after(() => w.terminate());
  async function send(data) {
    const out = once(w, "message");
    w.postMessage(data);
    return (await out)[0];
  }
  const stock = engine();
  const league = createLeague({
    ...defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 9354142,
  });
  assert.equal(league.previewEngine, undefined);
  const game = league.schedule[0],
    setup = setupFor(league, game);
  const report = await stock.result(setup, []);
  assert.deepEqual(await send({ engine: stock.info, setup, log: [] }), { report });
  const ordinary = archive(league, game, setup, [], report);
  assert.equal("binding" in ordinary, false);
  assert.equal("lab" in ordinary.setup, false);
  const { route } = await import("../../candidates/draw204/transport238.mts");
  const { careerRoute } = await import("../../candidates/draw204/career.mjs");
  const { previewRecording } = await import("../../src/renderer/sim/engine/previewCareer.mts");
  const other = { ...route.info, version: route.info.version + "x" };
  assert.match((await send({ engine: other, setup })).error, /not in this build/);
  assert.match((await send({ engine: route.info, setup })).error, /envelope/);
  const { runner, save } = careerRoute(() => league, route.info, send);
  const headless = await runner.result(setup, []);
  const f = await save(league, game, setup, headless);
  assert.ok(f.binding && f.setup.lab.startsWith("lab-gzip1:"));
  const restored = await previewRecording(JSON.parse(JSON.stringify(f)));
  assert.ok(!("lab" in restored.setup));
  const session = await restored.engine.open(restored.setup, restored.log);
  try {
    await session.advance(Infinity);
    const r = session.report();
    assert.deepEqual({ ...r, events: r.events.filter((e) => e.type !== "pass") }, headless);
    const ids = new Set(Object.keys(r.final.players).filter((id) => r.final.players[id].sa > 0));
    const shots = (info) => shotAttempts(r.events, Infinity, false, ids, info);
    assert.deepEqual(shots(route.info), shots(stock.info));
    assert.ok(shots(route.info).some((s) => s.danger));
    assert.ok(shots(route.info).every((s) => s.spot));
    assert.ok(shots(other).every((s) => s.danger === null));
    assert.deepEqual(
      flowRows(r.final, Infinity, route.info),
      flowRows(r.final, Infinity, stock.info),
    );
    assert.ok(
      flowRows(r.final, Infinity, other)
        .filter((x) => x.key === "entriesCarried" || x.key === "dumpIns")
        .every((x) => x.home === null && x.away === null),
    );
  } finally {
    session.close();
  }
  await assert.rejects(previewRecording({ ...f, binding: "bad" }));
  await assert.rejects(previewRecording({ ...f, setup }));
  assert.equal(engine(), stock);
});
