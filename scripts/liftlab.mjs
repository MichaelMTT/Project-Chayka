// What one point of quality is worth on the ice, by place in the lineup (franchise/lift.mts).
// The same games are played with the same seeds, with one unit of the home club made weaker.
// node scripts/liftlab.mjs [games] [--down=5] [--from=21] [--workers=11] [--out=file]
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { writeFileSync } from "node:fs";
import { engine as current } from "../src/renderer/sim/engine/registry.mts";

const engine = current();
if (!isMainThread) {
  parentPort.on("message", async ({ id, setup }) => {
    const r = await engine.result(setup);
    const time = {};
    for (const p of setup.teams[0].players) time[p.id] = (r.final.players[p.id]?.toi ?? 0) / 60;
    parentPort.postMessage({ id, r: { d: r.score[0] - r.score[1], time } });
  });
} else {
  const flag = (n, d) =>
    process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
  const f = "../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(["core", "create", "lines"].map((n) => import(f + n + ".mts")))),
  );
  const { qualityOf } = await import("../src/renderer/engine/curve.mts");
  const waiting = new Map(),
    queue = [];
  let serial = 0;
  const pool = Array.from({ length: +flag("workers", 11) }, () => {
    const w = new Worker(new URL(import.meta.url));
    w.idle = true;
    w.on("message", ({ id, r }) => {
      waiting.get(id)(r);
      waiting.delete(id);
      w.idle = true;
      pump();
    });
    w.on("error", (e) => {
      throw e;
    });
    return w;
  });
  function pump() {
    for (const w of pool)
      if (w.idle && queue.length) {
        w.idle = false;
        w.postMessage(queue.shift());
      }
  }
  const result = (setup) =>
    new Promise((ok) => {
      waiting.set(++serial, ok);
      queue.push({ id: serial, setup });
      pump();
    });
  const games = +(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? 1200),
    down = +flag("down", 5),
    from = +flag("from", 21);
  const units = {
    line1: (s) => s.forwards[0],
    line2: (s) => s.forwards[1],
    line3: (s) => s.forwards[2],
    line4: (s) => s.forwards[3],
    pair1: (s) => s.defence[0],
    pair2: (s) => s.defence[1],
    pair3: (s) => s.defence[2],
    goalie: (s) => [s.goalies[0]],
  };
  const q = (p) => qualityOf(x.overallAs(p.ratings, p.position));
  const tally = Object.fromEntries(
    Object.keys(units).map((k) => [k, { d: [], points: 0, minutes: 0 }]),
  );
  const jobs = [];
  let l;
  for (let i = 0; i < games; i++) {
    // Another league every 160 games, and always two clubs that have not met before
    if (i % 160 === 0) l = x.createLeague({ ...x.defaultConfig(), seed: from + i / 160 });
    const setup = { ...x.setupFor(l, l.schedule[i % 160]), seed: 31000 + i };
    const base = result(setup);
    for (const [name, choose] of Object.entries(units)) {
      const s = structuredClone(setup),
        ids = choose(s.teams[0].lines);
      let lost = 0;
      for (const p of s.teams[0].players) {
        if (!ids.includes(p.id)) continue;
        const was = q(p);
        for (const k of Object.keys(p.ratings)) p.ratings[k] = Math.max(20, p.ratings[k] - down);
        lost += (was - q(p)) / ids.length;
      }
      jobs.push(
        Promise.all([base, result(s)]).then(([a, b]) => {
          const t = tally[name];
          t.d.push(a.d - b.d);
          t.points += lost;
          t.minutes += ids.reduce((n, id) => n + a.time[id], 0) / ids.length;
        }),
      );
    }
  }
  await Promise.all(jobs);
  const out = { engine: engine.info.version, games, down, from };
  for (const [name, t] of Object.entries(tally)) {
    const n = t.d.length,
      m = t.d.reduce((a, b) => a + b, 0) / n,
      sd = Math.sqrt(t.d.reduce((a, b) => a + (b - m) ** 2, 0) / n),
      size = name === "goalie" ? 1 : name.startsWith("line") ? 3 : 2,
      points = t.points / n;
    out[name] = {
      minutes: +(t.minutes / n).toFixed(1),
      points: +points.toFixed(2),
      goals: +m.toFixed(3),
      error: +(sd / Math.sqrt(n)).toFixed(3),
      // Goals over 82 games for one point of quality in one player of the unit
      perPoint: +((m * 82) / points / size).toFixed(2),
      perPointError: +(((sd / Math.sqrt(n)) * 82) / points / size).toFixed(2),
    };
  }
  out.seconds = Math.round(process.uptime());
  console.log(JSON.stringify(out, null, 1));
  if (flag("out")) writeFileSync(flag("out"), JSON.stringify(out, null, 1) + "\n");
  process.exit(0);
}
