// Gates A1 and A3 on the recorded situations. Build first: node scripts/keeper238/build.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as draw from "../../candidates/draw204/transport238.mts";
import { digest } from "../../src/renderer/sim/engine/digest.mts";
import { engine } from "../../src/renderer/sim/engine/registry.mts";
import { prepare, route } from "../../trials/keeper238-0.4/transport238.mts";
import { digest as whole, setupOf } from "../realism-moments-169.mjs";
import { startOf } from "../realism-situation-moments-169.mjs";
import { synthetic } from "../sprintSkills238.mts";

const keepers = (setup, rating) => {
  const s = structuredClone(setup);
  for (const t of s.teams)
    for (const p of t.players) if (p.position === "G") p.ratings.goaltending = rating;
  return s;
};
async function watch(e, s, log) {
  const session = await e.open(s, log);
  const a = await session.advance(17.3),
    b = await session.advance(Infinity);
  const report = session.report();
  session.close();
  const frames = a.frames.concat(b.frames),
    events = a.events.concat(b.events);
  return { report, hash: whole({ frames, events, score: report.score }) };
}

let moved = 0,
  total = 0;
for (const k of ["moments", "situations"]) {
  const { moments } = JSON.parse(readFileSync(`tests/fixtures/realism/169-${k}.json`));
  test(`A1, A3: ${moments.length} recorded ${k}, on 0.35.0 as recorded and on the candidate as draw204`, async () => {
    for (const m of moments) {
      const raw = k === "moments" ? setupOf(m.scenario, m.seed) : startOf(m);
      const log = (m.commands ?? []).map(({ at, side, command }) => ({ at, side, command }));
      assert.equal((await watch(engine(), raw, log)).hash, m.digest);
      const v = synthetic(raw, { seed: 23899001, arm: "cohort" });
      const play = async (s) => [
        await watch(route, prepare(s, v), log),
        await watch(draw.route, draw.prepare(s, v), log),
      ];
      const [a, b] = await play(keepers(raw, 88));
      assert.equal(a.hash, b.hash);
      const [c, d] = await play(raw);
      moved += c.hash !== d.hash;
      // Watched and instant are one game.
      const instant = await route.result(prepare(raw, v), log);
      assert.equal(digest(instant), digest(c.report));
    }
  });
  total += moments.length;
}
test("all 33, and keepers of other ratings do change them", () => {
  assert.equal(total, 33);
  assert.ok(moved > 0);
});
