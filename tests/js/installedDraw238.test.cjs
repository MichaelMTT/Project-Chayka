const test = require("node:test");
const assert = require("node:assert/strict");
const { engine, engineFor, installPreview } = require("../../src/renderer/sim/engine/registry.mts");
const { createLeague, defaultConfig } = require("../../src/renderer/sim/franchise/create.mts");
const { setupFor } = require("../../src/renderer/sim/franchise/lines.mts");
const { archive } = require("../../src/renderer/sim/franchise/replay.mts");
const { digest } = require("../../src/renderer/sim/engine/digest.mts");

test("explicit draw preview is addressable without activating it or redirecting old recordings", async () => {
  const stock = engine();
  const selected = { id: stock.info.id, version: "0.36.0-lab.draw204-9c1b65ecd851b8d9" };
  assert.equal(stock.info.version, "0.35.0");
  assert.equal(engineFor(selected), undefined);
  const l = createLeague({
    ...defaultConfig(),
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    seed: 9354101,
  });
  const game = l.schedule[0],
    s = setupFor(l, game);
  const old = archive(l, game, s, [], await stock.result(s, []));
  const { route, reader, playback } = await import("../../candidates/draw204/transport238.mts");
  const { careerRoute } = await import("../../candidates/draw204/career.mjs");
  const { restore } = await import("../../candidates/draw204/transportCodec238.mjs");
  const { keys } = await import("../../scripts/sprintSkills238.mts");
  assert.equal(engineFor(selected), route);
  assert.equal(engine(), stock);
  assert.equal(await reader(old), stock);
  assert.throws(() => installPreview(route));
  assert.throws(() => installPreview(stock));
  assert.throws(() => careerRoute(() => l, undefined));
  assert.throws(() => careerRoute(() => l, stock.info));
  assert.throws(() => careerRoute(() => l, { ...selected, version: selected.version + "x" }));
  await assert.rejects(route.result(s, []), /envelope/);
  const { runner, save } = careerRoute(() => l, JSON.parse(JSON.stringify(selected)));
  const report = await runner.result(s, []);
  assert.equal("lab" in s, false);
  const copy = await restore(JSON.parse(JSON.stringify(await save(l, game, s, report))));
  const used = new Set(copy.setup.lab.vector.players.flatMap((p) => Object.keys(p.skills)));
  assert.deepEqual([...used].sort(), [...keys].sort());
  assert.equal(copy.digest, digest(report));
  assert.equal(await reader(copy), route);
  const replay = await playback(copy);
  assert.equal("lab" in replay.setup, false);
  const session = await replay.engine.open(replay.setup, replay.log);
  try {
    await assert.rejects(session.send("home", { type: "timeout" }), /Read-only/);
    await session.advance(Infinity);
    assert.equal(digest(session.report()), copy.digest);
  } finally {
    session.close();
  }
  copy.log.push({ side: "away", at: 0, command: { type: "timeout" } });
  await assert.rejects(reader(copy), /Incompatible/);
  assert.equal(engine(), stock);
});
