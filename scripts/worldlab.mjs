// What the prospect leagues look like after a season: scoring, leaders, ties to quality, time and size.
// node scripts/worldlab.mjs [clubs]
import { addDays, group, quality } from "../src/renderer/sim/franchise/core.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { playWorld, teamOf, worldTable } from "../src/renderer/sim/franchise/world.mts";
import { worldLeagues } from "../src/renderer/sim/franchise/worldClubs.mts";

const clubs = +(process.argv[2] ?? 32);
const l = createLeague({ ...defaultConfig(), seed: 3, clubs, playoffClubs: clubs / 2 });
const t = performance.now();
let days = 0;
for (; l.date < `${l.season + 1}-05-01`; days++) {
  l.date = addDays(l.date, 1);
  playWorld(l);
}
console.log(
  `${((performance.now() - t) / days).toFixed(2)} ms a day, ${(JSON.stringify(l.world).length / 1024).toFixed(0)} KB`,
);
for (const w of worldLeagues) {
  const rows = worldTable(l, w),
    sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  const list = Object.entries(l.world.stats)
    .filter(([, s]) => w.clubs.includes(s.team))
    .map(([id, s]) => ({ p: l.players[id], s }));
  const f = list.filter((x) => group(x.p.position) !== "D" && x.p.position !== "G");
  const per = (x) => (x.s.g + x.s.a) / x.s.gp;
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  const q = f.map((x) => quality(x.p)),
    v = f.map(per);
  const cov = mean(q.map((x, i) => (x - mean(q)) * (v[i] - mean(v))));
  const r =
    cov /
    Math.sqrt(mean(q.map((x) => (x - mean(q)) ** 2)) * mean(v.map((x) => (x - mean(v)) ** 2)));
  const lead = list
    .filter((x) => x.p.position !== "G")
    .sort((a, b) => b.s.g + b.s.a - a.s.g - a.s.a);
  const keep = list
    .filter((x) => x.p.position === "G" && x.s.gp > 10)
    .map((x) => 1 - x.s.ga / x.s.sa);
  console.log(
    `\n${w.name}: ${(sum("gf") / (sum("gp") / 2)).toFixed(2)} goals a game, points ${rows[0].pts} to ${rows.at(-1).pts}, ${list.length} prospects, quality and points per game r ${r.toFixed(2)}`,
  );
  console.log(
    "  leaders",
    lead
      .slice(0, 4)
      .map((x) => `${x.p.position} ${quality(x.p).toFixed(0)}: ${x.s.gp} ${x.s.g}+${x.s.a}`)
      .join(", "),
    "| median",
    lead[lead.length >> 1].s.g + lead[lead.length >> 1].s.a,
  );
  console.log(
    "  save",
    keep
      .map((x) => x.toFixed(3))
      .sort()
      .join(" "),
  );
  console.log(
    "  a club has up to",
    Math.max(...w.clubs.map((c) => list.filter((x) => teamOf(x.p) === c).length)),
  );
}
