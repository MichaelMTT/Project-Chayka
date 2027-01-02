// Private, offline only. Same four-worker linked route as linkedSeason238.
// Predeclared GM policy: use weekly advance (normal injury assistance),
// no waiver or spending consent; halt on a roster/cap stop. Auto-draft
// all picks. No discretionary offers. Stay at the current club and advance
// one day at the final camp deadline, surrendering any still-unsigned rights.
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import assert from "node:assert/strict";
import { supplied } from "./linkedRoster238.mjs";
import { careerRoute } from "./sprintCareer238.mjs";
import { reader, route } from "../trials/sprint238/transport238.mts";
import { restore } from "../trials/sprint238/transportCodec238.mjs";
import { advance, blocker } from "../src/renderer/sim/franchise/season.mts";
import { startPreseason } from "../src/renderer/sim/franchise/preseason.mts";
import { onClock, runDraft } from "../src/renderer/sim/franchise/scouting.mts";
import { createLeague, defaultConfig, seasonDates } from "../src/renderer/sim/franchise/create.mts";
import { rosterPlan } from "../src/renderer/sim/franchise/assistant.mts";
import { needsWaivers, sendDown, payroll } from "../src/renderer/sim/franchise/market.mts";
import { promisesNow } from "../src/renderer/sim/franchise/promises.mts";
import { repairLines } from "../src/renderer/sim/franchise/lines.mts";
import { addDays, roster, clubOf } from "../src/renderer/sim/franchise/core.mts";
const generated = process.argv[2] === "--generated";
const { l: opening, records } = generated
  ? {
      l: createLeague({ ...defaultConfig(), seed: 23844, clubs: 32, games: 84, playoffClubs: 16 }),
      records: new Map(),
    }
  : supplied(...process.argv.slice(2));
let l = startPreseason(opening);
const year = l.season,
  end = seasonDates(year).camp;
assert.equal(l.config.seed, 23844);
assert.equal(l.clubs.length, 32);
const scheduled = (l.clubs.length * l.config.games) / 2;
assert.equal(l.schedule.length, scheduled);
assert.equal(l.preseason.games.length, 64);
const log = (...args) =>
  console.log(generated ? "Generated" : "MoneyPuck.com", l.date, l.phase, ...args);
log(route.info.version, "seed", l.config.seed, "clubs", l.clubs.length, "target", end);
const slots = Array.from({ length: 4 }, () => ({
  tail: Promise.resolve(),
  w: new Worker(
    "const {parentPort}=require('node:worker_threads');global.self={postMessage:d=>parentPort.postMessage(d)};import('./trials/sprint238/transportWorker238.mjs').then(()=>parentPort.on('message',data=>self.onmessage({data})))",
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
const { runner, save } = careerRoute(() => l, "linked", send, records);
// Explicit GM decision for this synthetic regression only. The ordinary
// calendar must still stop. Never opt the user into automatic demotions.
const decide = generated && process.argv.includes("--approve-march-rd");
let decisions = 0;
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
    if (stop) {
      if (process.argv[4] === "--checkpoint") {
        const { mkdtempSync, writeFileSync } = await import("node:fs");
        const { tmpdir } = await import("node:os");
        const { join } = await import("node:path");
        const file = join(mkdtempSync(join(tmpdir(), "linked-camp-")), "checkpoint.json");
        writeFileSync(file, JSON.stringify(l), { flag: "wx", mode: 0o600 });
        log("Private local checkpoint", file);
      }
      const proposal = rosterPlan(l);
      const lines = clubOf(l, l.user).lines;
      const dressed = new Set(
        lines ? [...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies] : [],
      );
      const keep = new Set([...(l.assistant?.keep ?? []), ...promisesNow(l).map((p) => p.id)]);
      const exempt = roster(l, l.user).filter((p) => !needsWaivers(l, p));
      const trials = exempt.map((p) => {
        const info = {
          position: p.position,
          dressed: dressed.has(p.id),
          protected: keep.has(p.id),
        };
        let after;
        try {
          after = sendDown(l, p.id);
        } catch {
          return { ...info, permitted: false };
        }
        const cap = payroll(after, after.user);
        return {
          ...info,
          permitted: true,
          count: cap.count,
          space: cap.space,
          floorShortfall: cap.floorShortfall,
          legalLines: !!repairLines(after, clubOf(after, after.user)).lines,
          remaining: blocker(after)?.page ?? null,
        };
      });
      if (decide && !decisions && l.date === "2027-03-04" && stop.page === "Roster") {
        const id = "p16";
        const i = exempt.findIndex((p) => p.id === id);
        assert.ok(i >= 0 && dressed.has(id) && !keep.has(id));
        assert.equal(exempt[i].position, "RD");
        assert.equal(trials.filter((t) => t.permitted && t.legalLines && !t.remaining).length, 1);
        assert.ok(
          trials[i].legalLines &&
            !trials[i].remaining &&
            trials[i].space >= 0 &&
            !trials[i].floorShortfall,
        );
        assert.equal(trials[i].count, 23);
        assert.ok(trials.some((t) => t.position === "G" && !t.legalLines));
        const after = sendDown(l, id);
        assert.deepEqual(after.waivers, l.waivers);
        assert.deepEqual(after.players[id].contract, l.players[id].contract);
        assert.equal(after.players[id].status, "minors");
        assert.equal(blocker(after), null);
        log("Explicit QA assignment", id, trials[i]);
        l = after;
        decisions++;
        continue;
      }
      log(
        "Stopped without applying plan",
        stop.page,
        proposal.steps.map((s) => s.kind),
        "exempt alternatives",
        trials,
      );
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
      if (archives++ % 20 === 0) {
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
  assert.equal(decisions, Number(decide));
  log("passed", { decisions, jobs, completed, archives, verified, picks });
} finally {
  await Promise.all(slots.map((s) => s.w.terminate()));
}
