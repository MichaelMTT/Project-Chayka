import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
const root = resolve(process.argv[2] ?? "../BlueLine-Frontend", "src/renderer/sim");
const load = (file) => import(pathToFileURL(resolve(root, file)).href);
const { defaultConfig, createLeague } = await load("franchise/create.mts");
const { setupFor } = await load("franchise/lines.mts");
const { registerEngine, engine } = await load("engine/registry.mts");
registerEngine(liveEngine);
const l = createLeague({ ...defaultConfig(), seed: 777 });
const played = new Set();
for (const f of l.schedule) {
  if (played.has(f.home) && played.has(f.away)) continue;
  const setup = setupFor(l, f);
  const r = await engine().result(setup);
  assert.equal(r.matchId, f.id);
  assert.notEqual(...r.score);
  assert.equal(Object.keys(r.final.players).length, 40);
  if (!played.size) {
    const g = await engine().open(setup);
    while (!(await g.advance(g.time + 60)).done) {}
    assert.deepEqual(g.report(), r);
    g.close();
  }
  played.add(f.home);
  played.add(f.away);
  if (played.size === l.clubs.length) break;
}
assert.equal(played.size, l.clubs.length);
console.log(
  "Frontend registry and all",
  played.size,
  "clubs verified across",
  l.schedule.length,
  "scheduled fixtures (one or more games per club).",
);
