// The generated #404 graph is the comparison oracle only. Import it first.
// The installed career/worker/replay path never needs trials or a code generator.
import "./transportPin238.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { engine, engineFor } from "../src/renderer/sim/engine/registry.mts";
import { digest, setupOf } from "./realism-moments-169.mjs";
import { startOf } from "./realism-situation-moments-169.mjs";
import { synthetic } from "./sprintSkills238.mts";
import * as original from "../trials/sprint238/transport238.mts";
const stock = engine();
assert.equal(engineFor(original.route.info), undefined);
const { route, prepare, reader } = await import("../candidates/draw204/transport238.mts");
assert.equal(engineFor(original.route.info), route);
assert.equal(engine(), stock);
const source = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n").replace(/^ +$/gm, "");
for (const name of ["live.mts", "wrapper.mts"])
  assert.equal(source("candidates/draw204/" + name), source("trials/sprint238/" + name));
async function watch(e, s, t) {
  const session = await e.open(s, t);
  try {
    const a = await session.advance(17.3),
      b = await session.advance(Infinity);
    const report = session.report();
    return {
      hash: digest({
        frames: a.frames.concat(b.frames),
        events: a.events.concat(b.events),
        score: report.score,
      }),
      report,
    };
  } finally {
    session.close();
  }
}
let verified = 0;
for (const k of ["moments", "situations"])
  for (const m of JSON.parse(readFileSync("tests/fixtures/realism/169-" + k + ".json")).moments) {
    const raw = k === "moments" ? setupOf(m.scenario, m.seed) : startOf(m);
    const t = (m.commands ?? []).map(({ at, side, command }) => ({ at, side, command }));
    assert.equal((await watch(stock, raw, t)).hash, m.digest);
    const vector = synthetic(raw, { seed: 23899001, arm: "cohort" });
    const archived = original.prepare(raw, vector);
    const current = prepare(raw, vector);
    assert.deepEqual(current, archived);
    const first = await watch(original.route, archived, t);
    const fresh = await watch(route, current, t);
    assert.equal(fresh.hash, first.hash);
    assert.deepEqual(fresh.report, first.report);
    const file = await original.seal(
      { id: "fixture", season: 2026 },
      { id: String(verified), date: "2026-12-31" },
      archived,
      t,
      first.report,
    );
    assert.equal(await reader(JSON.parse(JSON.stringify(file))), route);
    verified++;
  }
assert.equal(verified, 33);
console.log({ verified, unchangedDefault: engine() === stock });
