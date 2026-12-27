// Scoring over a whole season, with the backups, tired goalies and injuries that the first games of
// a season do not have. The calendar runs on the stand-in engine, and the games of one day in each
// week are played on the live engine.
// node scripts/seasonlab.mjs [leagues] [--times=2] [--from=40] [--version=0.13.0] [--local]
// --local reads the lineups in Chayka Assets below the folder it is started from.
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { quickEngine } from "./quick.mjs";

const flag = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const f = "../src/renderer/sim/";
async function season(seed) {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["art", "core", "create", "season", "lines"].map((n) => import(f + `franchise/${n}.mts`)),
    )),
  );
  const { engine, engineFor } = await import(f + "engine/registry.mts");
  const version = flag("version"),
    live = version ? engineFor({ id: engine().info.id, version }) : engine();
  const config = { ...x.defaultConfig(), seed };
  let teams;
  if (process.argv.includes("--local")) {
    const read = (k) => [k, readFileSync(`Chayka Assets/data/${k}.csv`, "utf8")];
    const art = x.artFrom(Object.fromEntries(["clubs", "players", "ratings", "coaches"].map(read)));
    teams = x.localTeams(art, x.looksFor(art, config.clubs));
  }
  let l = x.createLeague(config, undefined, teams);
  const t = {};
  const add = (k, v) => (t[k] = (t[k] ?? 0) + v);
  for (let i = 0; i < 80 && l.phase !== "Playoffs"; i++) {
    if (x.blocker(l)) l = x.assistantRoster(l);
    const next = l.schedule.find((g) => !g.result)?.date;
    for (const g of l.schedule.filter((g) => !g.result && g.date === next)) {
      let setup;
      try {
        setup = x.setupFor(l, g);
      } catch {
        // A club that has not called anybody up yet. The calendar does that before the game.
        add("skipped", 1);
        continue;
      }
      for (const s of setup.teams) {
        add("nets", 1);
        const first = x.repairLines(l, x.clubOf(l, s.clubId)).lines.goalies[0];
        add("backups", Number(s.lines.goalies[0] !== first));
      }
      for (let k = 0; k < Number(flag("times", 2)); k++) {
        const r = await live.result({ ...setup, seed: setup.seed + k });
        const goals = r.score[0] + r.score[1] - Number(r.finish === "SO");
        add("games", 1);
        add("goals", goals);
        add("squares", goals * goals);
        add("hurt", r.injuries.length);
        for (const c of r.final.teams) {
          add("shots", c.shots);
          add("ppGoals", c.ppGoals);
          add("ppChances", c.ppChances);
        }
        for (const s of setup.teams)
          for (const p of s.players) {
            const q = r.final.players[p.id];
            if (!q) continue;
            if (p.position === "G") {
              add("sa", q.sa);
              add("ga", q.ga);
            } else add(p.position.endsWith("D") ? "back" : "front", q.g);
          }
      }
    }
    l = (await x.advance(l, quickEngine, "week")).league;
  }
  return t;
}
if (process.send)
  process.on("message", async (seed) => process.send(await season(seed), () => process.exit()));
else {
  const leagues = Number(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? 10);
  const seeds = Array.from({ length: leagues }, (_, i) => Number(flag("from", 40)) + i),
    t = {};
  await Promise.all(
    Array.from({ length: Math.min(10, availableParallelism() - 2) }, async () => {
      for (let seed = seeds.shift(); seed !== undefined; seed = seeds.shift())
        await new Promise((done, fail) => {
          const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2));
          c.on("message", (m) => {
            for (const [k, v] of Object.entries(m)) t[k] = (t[k] ?? 0) + v;
          });
          c.on("exit", (code) => (code ? fail(Error("A worker failed.")) : done()));
          c.send(seed);
        });
    }),
  );
  const n = t.games,
    mean = t.goals / n;
  console.log(
    `${n} games, goals ${mean.toFixed(2)} (error ${Math.sqrt((t.squares / n - mean * mean) / n).toFixed(2)}), shots ${(t.shots / n).toFixed(1)}, save ${(1 - t.ga / t.sa).toFixed(4)}, power play ${((100 * t.ppGoals) / t.ppChances).toFixed(1)}%, goals by defensemen ${((100 * t.back) / (t.back + t.front)).toFixed(1)}%, backups in ${((100 * t.backups) / t.nets).toFixed(0)}% of nets, ${((41 * t.hurt) / n).toFixed(1)} injuries a club in 82 games, ${t.skipped ?? 0} games skipped`,
  );
}
