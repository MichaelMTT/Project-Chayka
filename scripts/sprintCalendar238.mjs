import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { advance, blocker } from "../src/renderer/sim/franchise/season.mts";
import { careerRoute } from "./sprintCareer238.mjs";
import { reader, route, playback } from "../trials/sprint238/transport238.mts";
import { restore } from "../trials/sprint238/transportCodec238.mjs";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
import { digest } from "../src/renderer/sim/engine/digest.mts";
import { once } from "node:events";
const worker = new Worker(
  "const {parentPort}=require('node:worker_threads');global.self={postMessage:d=>parentPort.postMessage(d)};import('./trials/sprint238/transportWorker238.mjs').then(()=>parentPort.on('message',data=>self.onmessage({data})))",
  { eval: true },
);
let tail = Promise.resolve();
function send(data) {
  return (tail = tail.then(() => dispatch(data)));
}
async function dispatch(data) {
  const done = once(worker, "message");
  worker.postMessage(data);
  return (await done)[0];
}
try {
  const longer = process.argv.includes("--profile");
  for (const arm of longer ? ["profile"] : ["unknown", "cohort"]) {
    const counts = [0, 0, 0, 0, 0, 0];
    const seed = longer ? 2389193 : 2389167;
    let l = createLeague({
      ...defaultConfig(),
      seed,
      clubs: 8,
      playoffClubs: 4,
      games: longer ? 56 : 28,
    });
    const { runner, save } = careerRoute(() => l, arm, send);
    let games = 0,
      bytes = 0,
      seeks = 0,
      paired = 0;
    const keys = new Set();
    const engine = {
      ...runner,
      async result(s, t) {
        const r = await runner.result(s, t);
        if (arm === "unknown") {
          assert.equal(digest(r), digest(await liveEngine.result(s, t)));
          paired++;
        }
        if (longer) {
          const stock = await liveEngine.result(s, t);
          for (const [i, f] of [stock, r].entries()) {
            counts[i] += f.score[0] + f.score[1] - Number(f.finish === "SO");
            counts[i + 2] += f.final.teams.reduce((n, z) => n + z.shots, 0);
            counts[i + 4] += f.final.teams.reduce((n, z) => n + z.pim, 0);
          }
          paired++;
        }
        games++;
        return r;
      },
    };
    for (let w = 0; w < 90 && l.phase !== "Draft"; w++) {
      const files = [];
      assert.ok(!blocker(l), l.date + " " + blocker(l));
      const x = await advance(l, engine, "week", undefined, undefined, (ll, g, s, r) =>
        files.push(save(ll, g, s, r)),
      );
      assert.ok(x.league.date !== l.date || x.league.phase !== l.phase, x.note);
      l = JSON.parse(JSON.stringify(x.league));
      for (const p of files) {
        const text = JSON.stringify(await p);
        bytes += Buffer.byteLength(text);
        const file = await restore(JSON.parse(text));
        assert.ok(!keys.has(file.key));
        keys.add(file.key);
        const entries = file.setup.lab.vector.players.flatMap((p) => Object.values(p.skills));
        assert.equal(
          entries.some((x) => x.kind === "fictional-prior"),
          arm !== "unknown",
        );
        if (keys.size % 10 === 1) {
          assert.equal(await reader(file), route);
          const view = await playback(file);
          assert.ok(!("lab" in view.setup));
          seeks++;
        }
      }
    }
    console.log({
      version: route.info.version,
      seed,
      arm,
      games,
      paired,
      counts,
      bytes,
      archives: keys.size,
      verified: seeks,
      phase: l.phase,
      date: l.date,
    });
    assert.equal(l.phase, "Draft");
    assert.ok(keys.size > 0);
  }
} finally {
  await worker.terminate();
}
