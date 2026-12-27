// Who gets hurt, by role and by cause, over many separate games of the live engine.
// node scripts/injurylab.mjs [games] [--version=0.15.0]
import { fork } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { engine, engineFor } from "../src/renderer/sim/engine/registry.mts";
import { labGame } from "./simlab.mjs";

const version = process.argv.find((a) => a.startsWith("--version="))?.slice(10);
const live = version ? engineFor({ id: "blue-line-live", version }) : engine();
async function play({ from, count }) {
  const t = {};
  const add = (k, hurt, hours, days = 0) => {
    t[k] ??= [0, 0, 0, 0];
    t[k][0] += hurt;
    t[k][1] += hours;
    t[k][2]++;
    t[k][3] += days;
  };
  for (let i = from; i < from + count; i++) {
    const s = labGame("league", i);
    const r = await live.result(s);
    const out = new Map(r.injuries.map((x) => [x.player, x.days]));
    for (const c of s.teams)
      for (const p of c.players) {
        const q = r.final.players[p.id];
        if (!q?.toi) continue;
        const hurt = Number(out.has(p.id)),
          hours = q.toi / 3600,
          days = out.get(p.id) ?? 0;
        const line = c.lines.forwards.findIndex((u) => u.includes(p.id));
        const kind =
          p.position === "G" ? "goalie" : p.position.endsWith("D") ? "defenseman" : "forward";
        add(kind, hurt, hours, days);
        add("all", hurt, hours, days);
        if (line < 0) continue;
        add(`line ${line + 1}`, hurt, hours);
        // Physical or skilled next to his own level: stars rate high in everything.
        const z = p.ratings,
          style = z.physical - (z.shooting + z.passing + z.puck) / 3;
        if (line === 3 && style > 0) add("physical fourth line", hurt, hours);
        if (line === 0 && style < -5) add("skilled first line", hurt, hours);
      }
  }
  return t;
}
if (process.send)
  process.on("message", async (job) => process.send(await play(job), () => process.exit()));
else {
  const games = Number(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? 5000),
    workers = Math.min(11, availableParallelism() - 2),
    t = {};
  const each = Math.ceil(games / workers);
  await Promise.all(
    Array.from(
      { length: workers },
      (_, i) =>
        new Promise((done, fail) => {
          const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2));
          c.on("message", (m) => {
            for (const [k, v] of Object.entries(m)) t[k] = v.map((n, j) => n + (t[k]?.[j] ?? 0));
          });
          c.on("exit", (code) => (code ? fail(Error("A worker failed.")) : done()));
          c.send({ from: i * each, count: each });
        }),
    ),
  );
  const total = each * workers;
  for (const k of Object.keys(t).sort()) {
    const [hurt, hours, gp, days] = t[k];
    console.log(
      `${k.padEnd(22)} ${String(hurt).padStart(5)} hurt, ${((1000 * hurt) / hours).toFixed(1)} ± ${((1000 * Math.sqrt(hurt)) / hours).toFixed(1)} per 1,000 hours, ${((1000 * hurt) / gp).toFixed(1)} per 1,000 games${days ? `, ${(days / hurt).toFixed(0)} days` : ""}`,
    );
  }
  console.log(`A club has ${((t.all[0] / total / 2) * 82).toFixed(1)} injuries in 82 games.`);
}
