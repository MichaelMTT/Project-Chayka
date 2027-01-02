// Generated-only calendar validation using the normal application worker via a Node message bridge.
// Predeclared GM policy: use weekly advance (normal injury assistance),
// halt on roster/cap stops. Optional synthetic GM fixture approves only
// the dated named waiver below, never a signing or a trade. Auto-draft
// all picks. No discretionary offers. Stay at the current club and advance
// one day at the final camp deadline, surrendering any still-unsigned rights.
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import assert from "node:assert/strict";

import { careerRoute } from "../candidates/draw204/career.mjs";
import { reader, route } from "../candidates/draw204/transport238.mts";
import { restore } from "../candidates/draw204/transportCodec238.mjs";
import { advance, blocker } from "../src/renderer/sim/franchise/season.mts";
import { startPreseason } from "../src/renderer/sim/franchise/preseason.mts";
import { onClock, runDraft } from "../src/renderer/sim/franchise/scouting.mts";
import { createLeague, defaultConfig, seasonDates } from "../src/renderer/sim/franchise/create.mts";
import { addDays } from "../src/renderer/sim/franchise/core.mts";
import { rosterPlan, applyRosterPlan } from "../src/renderer/sim/franchise/assistant.mts";
const gmFixture = process.argv[3] === "--with-gm";
assert.deepEqual(process.argv.slice(2), gmFixture ? ["--generated", "--with-gm"] : ["--generated"]);
const opening = createLeague({
  ...defaultConfig(),
  seed: 23844,
  clubs: 32,
  games: 84,
  playoffClubs: 16,
});
opening.previewEngine = { id: route.info.id, version: route.info.version };
let l = startPreseason(opening);
const year = l.season,
  end = seasonDates(year).camp;
assert.equal(l.config.seed, 23844);
assert.equal(l.clubs.length, 32);
const scheduled = (l.clubs.length * l.config.games) / 2;
assert.equal(l.schedule.length, scheduled);
assert.equal(l.preseason.games.length, 64);
const log = (...args) => console.log("Generated", l.date, l.phase, ...args);
log(route.info.version, "seed", l.config.seed, "clubs", l.clubs.length, "target", end);
const slots = Array.from({ length: 4 }, () => ({
  tail: Promise.resolve(),
  w: new Worker(
    "const {parentPort}=require('node:worker_threads');global.self={postMessage:d=>parentPort.postMessage(d)};import('./src/renderer/sim/engine/worker.mts').then(()=>parentPort.on('message',data=>self.onmessage({data})))",
    { eval: true },
  ),
}));
let jobs = 0,
  archives = 0,
  verified = 0,
  picks = 0,
  completed = 0;
const send = (data) => {
  const slot = slots[jobs++ % slots.length];
  return (slot.tail = slot.tail.then(async () => {
    const done = once(slot.w, "message");
    slot.w.postMessage(data);
    return (await done)[0];
  }));
};
const { runner, save } = careerRoute(() => l, opening.previewEngine, send);
const phases = new Set();
try {
  while (l.date < end) {
    phases.add(l.phase);
    if (l.draft && onClock(l)) {
      l = runDraft(l, true);
      picks = l.draft?.made.length ?? 0;
      log("auto-draft", picks);
    }
    const stop = blocker(l);
    if (stop && gmFixture && stop.page === "Roster" && l.date === "2026-11-01") {
      const plan = rosterPlan(l);
      const [step] = plan.steps;
      log(
        "review",
        plan.steps.map((s) => [s.kind, l.players[s.playerId]?.name]),
      );
      assert.equal(plan.steps.length, 1);
      assert.equal(step.kind, "waivers");
      assert.equal(l.players[step.playerId].name, "Caleb Strand");
      l = applyRosterPlan(l, [], plan, [step.playerId]);
      assert.equal(blocker(l)?.text, undefined);
    } else if (stop) {
      throw Error(l.date + " " + stop.page + " " + stop.text);
    }
    const files = [];
    const target = addDays(l.date, 7) > end ? "day" : "week";
    const x = await advance(l, runner, target, undefined, undefined, (ll, g, s, r) =>
      files.push(save(ll, g, s, r)),
    );
    if (x.league.date <= l.date) throw Error(l.date + " no progress " + x.note);
    if (l.phase === "Training camp" && x.league.phase === "Regular season") {
      const n = x.league.preseason.games.filter((g) => g.result).length;
      assert.equal(n, 64);
      log("exhibitions complete", n);
    }
    if (l.phase === "Regular season" && x.league.phase !== "Regular season") {
      completed = x.league.schedule.filter((g) => !g.series && g.result).length;
      assert.equal(completed, scheduled);
    }
    l = JSON.parse(JSON.stringify(x.league));
    for (const file of files) {
      const f = await restore(JSON.parse(JSON.stringify(await file)));
      assert.equal(f.engine.version, route.info.version);
      archives++;
      {
        assert.equal(await reader(f), route);
        verified++;
      }
    }
    log({ jobs, archives, verified });
  }
  assert.equal(l.date, end);
  assert.equal(l.phase, "Training camp");
  assert.equal(l.season, year + 1);
  assert.equal(l.user, opening.user);
  assert.equal(completed, scheduled);
  assert.ok(picks > 0);
  for (const phase of ["Training camp", "Regular season", "Playoffs", "Draft", "Free agency"])
    assert.ok(phases.has(phase), phase);
  assert.equal(archives, verified);
  log("passed", { jobs, completed, archives, verified, picks });
} finally {
  await Promise.all(slots.map((s) => s.w.terminate()));
}
