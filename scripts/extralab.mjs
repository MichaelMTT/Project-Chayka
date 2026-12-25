// Pulls the home goalie for two minutes, six times in the last half hour, and compares who comes on: the best six, no unit
// (the bench adds one skater to whoever is out) and the six weakest attackers.
// node scripts/extralab.mjs [games]
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { engine } from "../src/renderer/sim/engine/registry.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";

const kinds = ["best", "none", "weakest"];
const stints = [1800, 2100, 2400, 2700, 3000, 3300];
const log = stints.flatMap((at) =>
  [true, false].map((pulled) => ({
    at: pulled ? at : at + 120,
    side: "home",
    command: { type: "empty-net", pulled },
  })),
);
if (!isMainThread)
  parentPort.on("message", async (seed) => {
    const l = createLeague({ ...defaultConfig(), seed: 300 + seed });
    const out = {};
    for (const g of l.schedule.slice(0, 41))
      for (const kind of kinds) {
        const setup = setupFor(l, g),
          { lines, players } = setup.teams[0];
        if (kind === "none") delete lines.extra;
        if (kind === "weakest") {
          const by = new Map(players.map((p) => [p.id, p.ratings]));
          const worst = (ids) =>
            ids.sort((a, b) => by.get(a).shooting - by.get(b).shooting || (a < b ? -1 : 1));
          const f = worst(lines.forwards.flat()),
            d = worst(lines.defence.flat());
          lines.extra = [f[0], f[1], f[2], d[0], f[3], f[4]];
        }
        const r = await engine().result(setup, log);
        const o = (out[kind] ??= []);
        const late = r.events.filter(
          (e) => e.type === "goal" && stints.some((at) => e.t >= at && e.t < at + 120),
        );
        o.push([
          late.filter((e) => e.side === "home").length,
          late.filter((e) => e.side === "away").length,
        ]);
      }
    parentPort.postMessage(out);
  });
else {
  const jobs = Array.from({ length: Math.ceil(+(process.argv[2] ?? 820) / 41) }, (_, i) => i),
    all = {};
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      const w = new Worker(new URL(import.meta.url));
      for (let job = jobs.shift(); job !== undefined; job = jobs.shift()) {
        w.postMessage(job);
        const out = await new Promise((ok, no) => w.once("message", ok).once("error", no));
        for (const k of kinds) (all[k] ??= []).push(...out[k]);
      }
      await w.terminate();
    }),
  );
  for (const k of kinds) {
    const say = (i) => {
      const v = all[k].map((x) => x[i]),
        m = v.reduce((a, b) => a + b, 0) / v.length;
      const se = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length / v.length);
      // Per hour with the net empty
      return `${(m * 5).toFixed(2)} ± ${(se * 5).toFixed(2)}`;
    };
    console.log(
      k.padEnd(8),
      `scored ${say(0)}, allowed ${say(1)}, ${all[k].length} games, goals per 60 minutes`,
    );
  }
}
