// Measures what a usual game looks like, for the notes after a game, and how much the notes say.
// node scripts/feedbacklab.mjs [games]
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { engine } from "../src/renderer/sim/engine/registry.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { feedback, measures, usual } from "../src/renderer/sim/franchise/feedback.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";

if (!isMainThread)
  parentPort.on("message", async (seed) => {
    const l = createLeague({ ...defaultConfig(), seed: 700 + seed });
    const values = [],
      said = [];
    for (const g of l.schedule.slice(0, 20)) {
      const setup = setupFor(l, g),
        s = await engine().open(setup),
        states = [],
        events = [];
      for (let done = false, t = 0; !done;) {
        const b = await s.advance((t += 300));
        states.push(...b.states);
        events.push(...b.events);
        ({ done } = b);
      }
      s.close();
      for (const side of ["home", "away"]) {
        for (const m of measures(setup, states, events, side)) values.push([m.key, m.value]);
        const f = feedback(setup, states, events, side);
        said.push([f.good.map((n) => n.key), f.bad.map((n) => n.key)]);
      }
    }
    parentPort.postMessage({ values, said });
  });
else {
  const jobs = Array.from({ length: Math.ceil(+(process.argv[2] ?? 480) / 20) }, (_, i) => i),
    values = {},
    said = [];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      const w = new Worker(new URL(import.meta.url));
      for (let job = jobs.shift(); job !== undefined; job = jobs.shift()) {
        w.postMessage(job);
        const out = await new Promise((ok, no) => w.once("message", ok).once("error", no));
        for (const [k, v] of out.values) (values[k] ??= []).push(v);
        said.push(...out.said);
      }
      await w.terminate();
    }),
  );
  for (const [k, v] of Object.entries(values)) {
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
    console.log(
      `${k}: [${m.toFixed(2)}, ${sd.toFixed(2)}], now [${usual[k].join(", ")}], ${v.length} values`,
    );
  }
  for (const [i, name] of ["good", "bad"].entries()) {
    const n = said.map((s) => s[i].length),
      by = {};
    for (const k of said.flatMap((s) => s[i])) by[k] = (by[k] ?? 0) + 1;
    console.log(
      name,
      [0, 1, 2, 3].map((x) => `${x}: ${n.filter((y) => y === x).length}`).join(", "),
      by,
    );
  }
  console.log("nothing at all:", said.filter((s) => !s[0].length && !s[1].length).length);
}
