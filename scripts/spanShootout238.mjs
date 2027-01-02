import assert from "node:assert/strict";
import { games } from "./close238/play.mjs";
import { route, prepare, seal, playback } from "../trials/sprint238/transport238.mts";
import { synthetic } from "./sprintSkills238.mts";
import { pack, restore } from "../trials/sprint238/transportCodec238.mjs";

assert.equal(route.info.version, "0.36.0-lab.span8-533291db50f32d0c");
// Preserve the existing shootout implementation. This tests replay parity only.
let found = 0;
for (let seed = 9286001; seed < 9286065 && !found; seed++) {
  for (const { l, setup } of games(seed)) {
    const input = prepare(setup, synthetic(setup, { seed, arm: "unknown" }));
    const r = await route.result(input, []);
    if (r.finish !== "SO") continue;
    const g = l.schedule.find((game) => game.id === setup.matchId);
    const a = await pack(await seal(l, g, input, [], r));
    const view = await playback(await restore(JSON.parse(JSON.stringify(a))));
    for (const [engine, s] of [
      [route, input],
      [view.engine, view.setup],
    ]) {
      const session = await engine.open(s, []);
      await session.advance(Infinity);
      const watched = session.report();
      session.close();
      assert.deepEqual(r, { ...watched, events: watched.events.filter((e) => e.type !== "pass") });
    }
    const attempts = r.events.filter((e) => e.type === "shootout").length;
    assert.ok(attempts >= 4);
    assert.equal(Math.abs(r.score[0] - r.score[1]), 1);
    console.log(seed, g.id, attempts, r.score);
    found++;
    break;
  }
}
assert.equal(found, 1);
