// Run from the repo root with Node 24. One worker. Send stdout to a private JSONL file.
// Pass the directory holding the four supplied CSVs as the first argument.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { quickEngine } from "./quick.mjs";
import { engineFor } from "../src/renderer/sim/engine/registry.mts";
import { LiveMatch as Old } from "../src/renderer/sim/engine/frozen/live-0.25.0/live.mts";
import { LiveMatch as Current } from "../src/renderer/engine/live.mts";
const x = Object.assign(
  {},
  ...(await Promise.all(
    ["art", "core", "create", "season", "lines"].map(
      (n) => import("../src/renderer/sim/franchise/" + n + ".mts"),
    ),
  )),
);
const engines = ["0.25.0", "0.26.0"].map((version) => engineFor({ id: "blue-line-live", version }));
assert.equal(engines[1].info.version, "0.26.0");
const art = x.artFrom(
  Object.fromEntries(
    ["clubs", "players", "ratings", "coaches"].map((k) => [
      k,
      readFileSync(join(process.argv[2], k + ".csv"), "utf8"),
    ]),
  ),
);
let row;
function observe(Engine) {
  const { play, think, flyShot } = Engine.prototype;
  Engine.prototype.play = function () {
    const [home, away] = this.teams;
    const tied = home.score === away.score;
    const pp = home.box.short !== away.box.short;
    row.ticks++;
    if (tied) row.tiedTicks++;
    if (pp) row.ppTicks++;
    if (this.period > 3) row.otTicks++;
    if (home.pulled || away.pulled) row.emptyTicks++;
    play.call(this);
  };
  Engine.prototype.flyShot = function (a) {
    if (this.tick >= a.end && (a.outcome === "goal" || a.outcome === "saved")) {
      const t = this.teams[a.by.i],
        f = this.teams[1 - a.by.i];
      if (t.score === f.score) row.tied++;
      else if (t.score > f.score) row.leading++;
      else row.trailing++;
      if (t.box.short < f.box.short) row.ppShots++;
      if (t.box.short > f.box.short) row.shShots++;
      if (this.period > 3) row.otShots++;
      if (t.pulled || f.pulled) row.pulledShots++;
      if (a.keeper) row.sogXg += a.xg;
      if (a.from.x * this.dir(t.i) > 66 && a.from.x * this.dir(t.i) < 88 && Math.abs(a.from.y) < 14)
        row.slotShots++;
    }
    flyShot.call(this, a);
  };
  Engine.prototype.think = function () {
    think.call(this);
    const h = this.holder;
    if (!h) return;
    const t = this.teams[1 - h.i],
      foe = this.teams[h.i],
      d = this.dir(t.i);
    if (
      t.attacking ||
      t.count !== 5 ||
      foe.count !== 5 ||
      t.pulled ||
      foe.pulled ||
      this.puck.x * d >= -60 ||
      Math.abs(this.puck.y) <= 20 ||
      !t.first ||
      !t.second
    )
      return;
    const k = t.tactics.coverage;
    const a = (row.cover[k] ??= [0, 0, 0, 0]);
    a[0]++;
    if (
      foe.ice.some(
        (q) =>
          q !== h &&
          q.x * d < -66 &&
          q.x * d > -88 &&
          Math.abs(q.y) < 14 &&
          !t.ice.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 9),
      )
    )
      a[1]++;
    if (t.ice.some((p) => Math.hypot(p.x * d + 83, p.y) < 10)) a[2]++;
    if (t.ice.some((p) => Math.hypot(p.x - this.puck.x, p.y - this.puck.y) < 9)) a[3]++;
  };
}
async function run(engine, setup) {
  row = {
    ticks: 0,
    tiedTicks: 0,
    ppTicks: 0,
    otTicks: 0,
    emptyTicks: 0,
    tied: 0,
    leading: 0,
    trailing: 0,
    ppShots: 0,
    shShots: 0,
    otShots: 0,
    pulledShots: 0,
    sogXg: 0,
    slotShots: 0,
    cover: {},
  };
  const report = await engine.result(structuredClone(setup));
  const total = (k) => report.final.teams.reduce((s, t) => s + t[k], 0);
  const goalies = setup.teams.map((t) =>
    t.players
      .filter((p) => p.position === "G")
      .map((p) => report.final.players[p.id])
      .filter(Boolean),
  );
  const sum = (k) => goalies.flat().reduce((s, g) => s + g[k], 0);
  assert.equal(row.tied + row.leading + row.trailing, total("shots"));
  // Count actual calls to play, including rare extra ticks at the horn.
  assert.ok(row.ticks - row.otTicks >= 36000);
  return {
    ...row,
    score: report.score[0] + report.score[1],
    so: +(report.finish === "SO"),
    shots: total("shots"),
    attempts: total("attempts"),
    xg: total("xg"),
    pp: total("ppGoals"),
    chances: total("ppChances"),
    sa: sum("sa"),
    ga: sum("ga"),
    hd: sum("hdsa"),
    heavy: goalies.filter((gs) => gs.some((g) => g.sa >= 35)).length,
  };
}
for (const E of [Old, Current]) observe(E);
// Optional completed prefix for an interrupted batch. The quick calendar does
// not depend on live results. Always direct new output to a separate file.
const prefix = process.argv[3]
  ? readFileSync(process.argv[3], "utf8")
      .trim()
      .split(/\r?\n/)
      .map((s) => JSON.parse(s))
  : [];
let index = 0;
for (const seed of [4201, 4202, 4203, 4204, 5201, 5202, 5203, 5204]) {
  const local = seed > 5000;
  const config = { ...x.defaultConfig(), seed };
  const teams = local ? x.localTeams(art, x.looksFor(art, config.clubs)) : undefined;
  if (local) assert.ok(teams);
  let l = x.createLeague(config, undefined, teams),
    skipped = 0,
    n = 0;
  for (let week = 0; week < 80 && l.phase !== "Playoffs"; week++) {
    if (x.blocker(l)) l = x.assistantRoster(l);
    const date = l.schedule.find((g) => !g.result)?.date;
    for (const g of l.schedule.filter((g) => !g.result && g.date === date)) {
      let setup;
      try {
        setup = x.setupFor(l, g);
      } catch {
        skipped++;
        continue;
      }
      const saved = prefix[index++];
      if (saved) {
        assert.equal(saved.seed, seed);
        assert.equal(saved.week, week);
        assert.equal(saved.pair.length, 2);
        console.log(JSON.stringify(saved));
        n++;
        continue;
      }
      const backup = setup.teams.filter(
        (t) => x.repairLines(l, x.clubOf(l, t.clubId)).lines.goalies[0] !== t.lines.goalies[0],
      ).length;
      const pair = [];
      for (const j of n % 2 ? [1, 0] : [0, 1]) pair[j] = await run(engines[j], setup);
      console.log(JSON.stringify({ seed, week, backup, pair }));
      n++;
    }
    l = (await x.advance(l, quickEngine, "week")).league;
  }
  console.error(JSON.stringify({ seed, n, skipped, phase: l.phase }));
}
