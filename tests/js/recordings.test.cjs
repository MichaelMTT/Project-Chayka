const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const dir = path.join(__dirname, "../fixtures/engine");

// These games were recorded before the engine changed. Each must play the same on its own version.
for (const file of fs.readdirSync(dir))
  test("recorded game: " + file.replace(".json", ""), async () => {
    const { record } = await import("../../scripts/engine-fixtures.mjs");
    const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
    const saved = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    const engine = engineFor(saved.engine);
    assert.ok(engine, "the registry has lost " + saved.engine.id + " " + saved.engine.version);
    const before = structuredClone(saved.setup);
    const game = JSON.parse(JSON.stringify(await record(engine, saved.setup, saved.log)));
    assert.deepEqual(saved.setup, before);
    for (const part of ["report", "events", "frames", "states"])
      assert.deepEqual(game[part], saved[part], part);
    const { events, ...quick } = await engine.result(saved.setup, saved.log);
    assert.deepEqual(JSON.parse(JSON.stringify(quick)), saved.report);
  });
