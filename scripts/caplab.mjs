// The salary cap over many seasons, and whether the clubs run by the computer fit under it on
// opening night. Takes careers in which the cap falls at least once.
// node scripts/caplab.mjs [careers] [seasons] [--path=Steady]
import { fork } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { quickEngine } from "./quick.mjs";

const f = "../src/renderer/sim/franchise/";
const load = async (...names) =>
  Object.assign({}, ...(await Promise.all(names.map((n) => import(f + n + ".mts")))));
const path = process.argv.find((a) => a.startsWith("--path="))?.slice(7) ?? "Varied";
async function career({ seed, seasons }) {
  const x = await load("core", "create", "market", "season", "scouting");
  let l = x.createLeague({ ...x.defaultConfig(), seed, games: 20, capPath: path });
  const rows = [];
  for (let s = 0; s < seasons; s++) {
    const from = l.season,
      before = l.config.cap;
    // Stops on opening night itself, before anyone gets hurt.
    for (let i = 0; i < 200 && !(l.season > from && l.phase === "Regular season"); i++) {
      l.affiliate.schedule = [];
      const step = { "Training camp": "day", "Free agency": "week" }[l.phase] ?? "month";
      l = (await x.advance(l, quickEngine, step)).league;
      if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
      else if (x.blocker(l)) {
        l = x.assistantRoster(l);
        x.fitCap(l, l.user, (p) => x.waive(l, p));
      }
    }
    if (l.season === from) throw Error(`Season ${from} did not end: ${l.date}`);
    const over = [],
      short = [];
    for (const c of l.clubs) {
      if (c.id === l.user) continue;
      const { used, space } = x.payroll(l, c.id);
      if (space < 0) over.push(Math.round(-space / 1000));
      if (used < l.config.floor) short.push(Math.round((l.config.floor - used) / 1000));
    }
    const free = Object.values(l.players)
      .filter((p) => p.status === "free")
      .map(x.overall);
    rows.push({
      ...{ season: l.season, date: l.date, change: (l.config.cap / before - 1) * 100 },
      ...{ cap: l.config.cap / 1e6, over, short, best: Math.max(...free) },
      buyouts: l.dead.length,
    });
  }
  return { seed, rows };
}
if (process.send)
  process.on("message", async (job) => process.send(await career(job), () => process.exit()));
else {
  const [careers = 8, seasons = 6] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"))
    .map(Number);
  const { capChange } = await load("salaryCap");
  const falls = (seed) =>
    Array.from({ length: seasons }, (_, i) =>
      capChange({ seed, capGrowth: 4, capPath: "Varied" }, 2026 + i),
    ).some((v) => v < 0);
  const seeds = [];
  for (let s = 1; seeds.length < careers; s++) if (falls(s)) seeds.push(s);
  await Promise.all(
    Array.from({ length: Math.min(10, availableParallelism() - 2) }, async () => {
      for (let seed = seeds.shift(); seed !== undefined; seed = seeds.shift())
        await new Promise((done, fail) => {
          const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2));
          c.on("message", (r) => {
            for (const q of r.rows)
              console.log(
                `seed ${r.seed} ${q.date}: cap ${q.cap.toFixed(1)}M (${q.change.toFixed(1)}%), over by thousands [${q.over}], under the floor by thousands [${q.short}], best free player ${q.best}, buyouts running ${q.buyouts}`,
              );
          });
          c.on("exit", (code) => (code ? fail(Error("A career failed.")) : done()));
          c.send({ seed, seasons });
        });
    }),
  );
}
