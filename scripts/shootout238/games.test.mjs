// Exact gates on whole games, workers and archives. Build first: node scripts/shootout238/build.mjs
import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { Worker } from "node:worker_threads";
import { LiveMatch as Draw } from "../../candidates/draw204/live.mts";
import { route as draw, prepare as prepareDraw } from "../../candidates/draw204/transport238.mts";
import { previewRecording } from "../../src/renderer/sim/engine/previewCareer.mts";
import { digest } from "../../src/renderer/sim/engine/digest.mts";
import { engine, engineFor } from "../../src/renderer/sim/engine/registry.mts";
import {
  playback,
  prepare,
  reader,
  route,
  seal,
} from "../../trials/shootout238-3.5/transport238.mts";
import { pack, restore } from "../../trials/shootout238-3.5/transportCodec238.mjs";
import * as drawFile from "../../candidates/draw204/transportCodec238.mjs";
import { seal as sealDraw } from "../../candidates/draw204/transport238.mts";
import { synthetic } from "../sprintSkills238.mts";
import { load, setups, shootout } from "./lab.mjs";

const cases = [...setups(9510001, 9510002)];
const league = { id: "synthetic", season: 2026 };
const game = (s) => ({ id: s.matchId, date: "2026-10-08" });
const vector = (c, arm = "cohort") => synthetic(c.setup, { seed: c.seed, arm });
// The app's worker, or the trial's own, in a real thread
function worker(file) {
  const w = new Worker(
    `const {parentPort}=require("node:worker_threads");
     global.self={postMessage:d=>parentPort.postMessage(d)};
     import(${JSON.stringify(new URL(file, import.meta.url).href)})
       .then(()=>parentPort.on("message",data=>self.onmessage({data})));`,
    { eval: true },
  );
  return {
    async send(data) {
      const out = once(w, "message");
      w.postMessage(data);
      return (await out)[0];
    },
    stop: () => w.terminate(),
  };
}
/** Ordinary games that reach a shootout by themselves, found once by playing 9511001 onwards */
const tied = (async () => {
  const list = [];
  for (const [seed, id] of [
    [9511003, "2026-1-ash-nor"],
    [9511009, "2026-1-nor-ash"],
    [9511011, "2026-1-pts-lak"],
  ]) {
    const c = [...setups(seed, seed)].find((x) => x.setup.matchId === id);
    const report = await route.result(prepare(c.setup, vector(c)), []);
    assert.equal(report.finish, "SO");
    list.push({ ...c, report });
  }
  return list;
})();

test("ordinary games match draw204, and a shootout changes no player's statistics", async () => {
  const shots = (r) => r.events.filter((e) => e.type !== "shootout" && e.type !== "final");
  const people = (r) => Object.fromEntries(Object.entries(r.final.players).map(([k, v]) => [k, v]));
  let plain = 0;
  for (const c of cases.slice(0, 8))
    for (const arm of ["unknown", "cohort"]) {
      const a = await route.result(prepare(c.setup, vector(c, arm)), []),
        b = await draw.result(prepareDraw(c.setup, vector(c, arm)), []);
      if (a.finish !== "SO") (plain++, assert.equal(digest(a), digest(b)));
    }
  assert.ok(plain > 8);
  const games = await tied;
  assert.equal(games.length, 3);
  for (const c of games) {
    const b = await draw.result(prepareDraw(c.setup, vector(c)), []);
    assert.equal(b.finish, "SO");
    assert.deepEqual(shots(c.report), shots(b));
    assert.deepEqual(people(c.report), people(b));
    const goals = c.report.events.filter((e) => e.type === "goal").length;
    assert.equal(c.report.score[0] + c.report.score[1], goals + 1);
    assert.equal(
      Object.values(c.report.final.players).reduce((n, p) => n + p.g, 0),
      goals,
    );
  }
});
test("instant, watched, worker and archived games agree, in either order", async (t) => {
  const w = worker("../../trials/shootout238-3.5/transportWorker238.mjs");
  t.after(w.stop);
  for (const c of await tied)
    for (const first of ["home", "away"]) {
      const setup = structuredClone(c.setup);
      setup.rules.shootoutFirst = first;
      const input = prepare(setup, vector(c));
      const r = await route.result(input, []);
      assert.equal(r.events.find((e) => e.type === "shootout").side, first);
      const { report, error } = await w.send({ engine: route.info, setup: input, log: [] });
      assert.equal(error, undefined);
      assert.deepEqual(report, r);
      const file = JSON.parse(
        JSON.stringify(await pack(await seal(league, game(setup), input, [], r))),
      );
      const open = await restore(file);
      assert.equal(await reader(open), route);
      const view = await playback(open);
      assert.equal(view.setup.rules.shootoutFirst, first);
      const s = await view.engine.open(view.setup, view.log);
      let frames = 0;
      for (let done = false; !done;) {
        const batch = await s.advance(s.time + 30);
        frames += batch.frames.length;
        for (const f of batch.frames) assert.ok(f.motion.every(Number.isFinite));
        done = batch.done;
      }
      assert.ok(frames > 38000);
      assert.equal(digest(s.report()), open.digest);
      s.close();
      open.setup.rules.shootoutFirst = first === "home" ? "away" : "home";
      await assert.rejects(reader(open), /Incompatible/);
    }
  const bad = structuredClone((await tied)[0].setup);
  bad.rules.shootoutFirst = "both";
  await assert.rejects(route.result(prepare(bad, vector((await tied)[0])), []), /shootout order/);
});
test("the game still has only draw204: its worker and archive replay it, and refuse the trial", async (t) => {
  const w = worker("../../src/renderer/sim/engine/worker.mts");
  t.after(w.stop);
  assert.equal(engine().info.version, "0.35.0");
  assert.equal(engineFor(route.info), undefined);
  const [c] = await tied;
  const input = prepareDraw(c.setup, vector(c));
  const { report } = await w.send({ engine: draw.info, setup: input, log: [] });
  assert.equal(report.finish, "SO");
  assert.ok(report.events.every((e) => e.type !== "shootout" || e.outcome !== "missed"));
  const file = await drawFile.pack(await sealDraw(league, game(c.setup), input, [], report));
  const view = await previewRecording(JSON.parse(JSON.stringify(file)));
  const s = await view.engine.open(view.setup, view.log);
  await s.advance(Infinity);
  assert.equal(digest(s.report()), file.digest);
  s.close();
  const refused = await w.send({ engine: route.info, setup: input, log: [] });
  assert.match(refused.error, /not in this build/);
  // Two runs of the frozen shootout, still the same
  const again = (M) => JSON.stringify(shootout(M, load(c.setup, c.seed)).tries);
  assert.equal(again(Draw), again(Draw));
});
