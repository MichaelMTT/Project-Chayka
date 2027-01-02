import { Worker } from "node:worker_threads";
import { once } from "node:events";
import assert from "node:assert/strict";
import { supplied } from "./linkedRoster238.mjs";
import { careerRoute } from "./sprintCareer238.mjs";
import { reader, route } from "../trials/sprint238/transport238.mts";
import { restore } from "../trials/sprint238/transportCodec238.mjs";
import { advance, blocker, assistantRoster } from "../src/renderer/sim/franchise/season.mts";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
let { l, records } = supplied(...process.argv.slice(2));
const slots = Array.from({ length: 4 }, () => ({
  tail: Promise.resolve(),
  w: new Worker(
    "const {parentPort}=require('node:worker_threads');global.self={postMessage:d=>parentPort.postMessage(d)};import('./trials/sprint238/transportWorker238.mjs').then(()=>parentPort.on('message',data=>self.onmessage({data})))",
    { eval: true },
  ),
}));
let jobs = 0,
  games = 0,
  paired = 0,
  archives = 0,
  verified = 0,
  repairs = 0;
const send = (data) => {
  const slot = slots[jobs++ % slots.length];
  return (slot.tail = slot.tail.then(async () => {
    const done = once(slot.w, "message");
    slot.w.postMessage(data);
    return (await done)[0];
  }));
};
const { runner, save } = careerRoute(() => l, "linked", send, records);
const all = [0, 0, 0],
  stock = [0, 0, 0],
  candidate = [0, 0, 0],
  byClub = new Map();
function count(sum, r) {
  sum[0] += r.score[0] + r.score[1] - Number(r.finish === "SO");
  for (const team of r.final.teams) {
    sum[1] += team.shots;
    sum[2] += team.pim;
  }
}
const engine = {
  ...runner,
  async result(s, t) {
    const control = games++ % 10 === 0;
    const r = await runner.result(s, t);
    count(all, r);
    if (control) {
      count(stock, await liveEngine.result(s, t));
      count(candidate, r);
      paired++;
    }
    for (const [i, team] of s.teams.entries()) {
      const id = team.clubId;
      if (!l.clubs.some((c) => c.id === id)) continue;
      const b = byClub.get(id) ?? [0, 0, 0];
      b[0]++;
      b[1] += r.final.teams[i].shots;
      b[2] += r.final.teams[i].pim;
      byClub.set(id, b);
    }
    return r;
  },
};
try {
  for (let w = 0; w < 90 && l.phase !== "Draft"; w++) {
    if (blocker(l)) {
      l = assistantRoster(l);
      repairs++;
    }
    assert.ok(!blocker(l), l.date + " " + blocker(l));
    const files = [];
    const x = await advance(l, engine, "week", undefined, undefined, (ll, g, s, r) =>
      files.push(save(ll, g, s, r)),
    );
    if (x.league.date === l.date && x.league.phase === l.phase)
      throw Error(l.date + " no progress");
    l = JSON.parse(JSON.stringify(x.league));
    for (const file of files) {
      const f = await restore(JSON.parse(JSON.stringify(await file)));
      if (archives++ % 20 === 0) {
        assert.equal(await reader(f), route);
        verified++;
      }
    }
    if (w % 4 === 0)
      console.log("MoneyPuck.com", l.date, l.phase, games, paired, all, stock, candidate);
  }
  const ranges = [1, 2].map((i) => {
    const rates = [...byClub.values()].map((x) => x[i] / x[0]);
    return [Math.min(...rates), Math.max(...rates)];
  });
  console.log(
    "MoneyPuck.com",
    JSON.stringify({
      version: route.info.version,
      phase: l.phase,
      games,
      paired,
      archives,
      verified,
      repairs,
      all,
      stock,
      candidate,
      teams: byClub.size,
      ranges,
    }),
  );
  assert.equal(l.phase, "Draft");
} finally {
  await Promise.all(slots.map((x) => x.w.terminate()));
}
