// Run after sprintBuild238.mjs --draw204. Historical and lab expectations are independent.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { engine, engineFor } from "../src/renderer/sim/engine/registry.mts";
import { synthetic } from "./sprintSkills238.mts";
import { digest, setupOf } from "./realism-moments-169.mjs";
import { startOf } from "./realism-situation-moments-169.mjs";
import { registry, route, prepare } from "../trials/sprint238/transport238.mts";
import { drawAnalytics, registerDraw } from "./registerDraw238.mts";
const stock = engine();
assert.equal(stock.info.version, "0.35.0");
assert.equal(engineFor(route.info), undefined);
assert.equal(registry.resolve(stock.info), stock);
assert.equal(registry.resolve(route.info), route);
const other = { ...route.info, version: route.info.version + "x" };
assert.equal(registry.resolve(other), undefined);
assert.throws(() => registerDraw({ ...route, info: other }));
let code = readFileSync("src/renderer/sim/analytics/attempts.mts", "utf8");
for (const [from, to] of drawAnalytics) {
  assert.equal(code.split(from).length, 2);
  code = code.replace(from, to);
}
writeFileSync(
  "trials/sprint238/analytics.mts",
  code
    .replace("./derive.mts", "../../src/renderer/sim/analytics/derive.mts")
    .replace("../engine/contract.mts", "../../src/renderer/sim/engine/contract.mts"),
);
const { shotAttempts, flowRows } = await import("../trials/sprint238/analytics.mts");
let n = 0,
  changed = 0,
  attempts = 0,
  classified = 0,
  located = 0;
async function run(e, s, t) {
  const session = await e.open(s, t);
  try {
    const a = await session.advance(17.3),
      b = await session.advance(Infinity);
    const r = session.report();
    return {
      hash: digest({
        frames: a.frames.concat(b.frames),
        events: a.events.concat(b.events),
        score: r.score,
      }),
      r,
    };
  } finally {
    session.close();
  }
}
for (const k of ["moments", "situations"])
  for (const m of JSON.parse(readFileSync("tests/fixtures/realism/169-" + k + ".json")).moments) {
    const s = k === "moments" ? setupOf(m.scenario, m.seed) : startOf(m);
    const t = (m.commands ?? []).map(({ at, side, command }) => ({ at, side, command }));
    assert.equal((await run(stock, s, t)).hash, m.digest);
    const input = (arm) => prepare(s, synthetic(s, { seed: 23899001, arm }));
    const { hash, r } = await run(route, input("unknown"), t);
    assert.equal((await run(route, input("neutral"), t)).hash, hash);
    assert.deepEqual(await route.result(input("unknown"), t), {
      ...r,
      events: r.events.filter((e) => e.type !== "pass"),
    });
    if (hash !== m.digest) changed++;
    const keepers = new Set(
      Object.keys(r.final.players).filter((id) => r.final.players[id].sa > 0),
    );
    const rows = (info) => shotAttempts(r.events, Infinity, s.rules.playoff, keepers, info);
    const shots = rows(route.info);
    assert.deepEqual(shots, rows(stock.info));
    assert.equal(rows(other).filter((x) => x.danger).length, 0);
    assert.deepEqual(
      flowRows(r.final, Infinity, route.info),
      flowRows(r.final, Infinity, stock.info),
    );
    assert.equal(
      shots.filter((x) => x.danger === "High danger").length,
      [...keepers].reduce((sum, id) => sum + r.final.players[id].hdsa, 0),
    );
    attempts += shots.length;
    classified += shots.filter((x) => x.danger).length;
    located += shots.filter((x) => x.spot).length;
    n++;
  }
assert.equal(n, 33);
assert.ok(classified > 0 && located > 0);
assert.equal(engine(), stock);
console.log({ n, changed, attempts, classified, located });
