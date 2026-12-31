// Run with node scripts/goal-frame-audit.mjs. Synthetic replay lineups only.
// Observe decisions in full games, including possessions without an event.
import { LiveMatch as Prior } from "../src/renderer/sim/engine/frozen/live-0.33.0/live.mts";
import { LiveMatch } from "../src/renderer/engine/live.mts";
import fixture from "../tests/js/replayLineup.cjs";
import { completeUnits } from "../src/renderer/sim/franchise/unitLines.mts";

function game(Match, i) {
  const setup = fixture(73500 + i);
  const entry = i % 2 ? "Carry in" : "Dump and chase";
  for (const t of setup.teams) {
    t.lines = completeUnits(t.lines);
    t.tactics.entry = entry;
  }
  const m = new Match(setup, false),
    stats = {},
    last = new Map();
  const add = (key, n = 1) => (stats[key] = (stats[key] ?? 0) + n);
  const { skate, choose, dump } = m;
  m.skate = function () {
    skate.call(this);
    if (this.phase !== "play") return;
    for (const t of this.teams) {
      if (t.ice.length !== t.count + Number(t.pulled)) add("unexpectedCount");
      for (const p of t.ice) {
        const x = Math.abs(p.x);
        if (x > 89 && x < 92.3 && Math.abs(p.y) < 3) {
          if (last.get(p) !== this.tick - 1) add("incursions");
          last.set(p, this.tick);
          add("insideTicks");
          if (this.holder === p) add("carrierTicks");
        }
        if (x > 94 && Math.abs(p.y) < 3) add("behindTicks");
      }
    }
    if (this.holder && !this.holder.goalie && !this.teams[this.holder.i].ice.includes(this.holder))
      add("absentCarrier");
  };
  let dumped = false;
  m.dump = function (...args) {
    dumped = true;
    return dump.apply(this, args);
  };
  m.choose = function (p, t, x) {
    const d = this.dir(t.i),
      three = this.strength() === "3v3";
    const press = Math.min(1, Math.max(0, (13 - this.nearest(1 - p.i, p)[1]) / 9));
    const eligible =
      x > 1 &&
      x <= 25 &&
      p.vx * d >= 12 &&
      !t.pulled &&
      !t.ice.some((q) => q !== p && q.x * d > 25.5);
    const zone = eligible ? (this.openEntry(p, t, x, press) ? "open" : "contested") : "other";
    dumped = false;
    const result = choose.call(this, p, t, x);
    const f = this.flight;
    const back = f?.kind === "pass" && f.from === p && (f.at.x - p.x) * d < -5;
    if (x > 1 && x <= 25) {
      const key = (three ? "three." : "otherStrength.") + zone;
      add(key);
      if (dumped) {
        add(key + ".dump");
        add(entry);
      }
      if (back) add(key + ".back");
    }
    if (three && back) {
      add("three.back");
      if (press > 0.22) add("three.back.pressure");
      if (
        x >= 69 &&
        x < 81 &&
        Math.abs(p.y) < 10 &&
        press === 0 &&
        this.alone(p, d, t, this.teams[1 - t.i])
      )
        add("three.back.clearSoloSlot");
    }
    return result;
  };
  m.run(Infinity, () => {});
  for (const t of m.teams)
    for (const key of ["shots", "attempts", "ppGoals", "ppChances", "xg"]) add(key, t.t[key]);
  for (const type of ["goal", "penalty"]) add(type, m.events.filter((e) => e.type === type).length);
  return stats;
}

const results = [Prior, LiveMatch].map((Match) =>
  Array.from({ length: 32 }, (_, i) => game(Match, i)),
);
for (const rows of results) {
  const total = {};
  for (const row of rows) for (const [k, n] of Object.entries(row)) total[k] = (total[k] ?? 0) + n;
  console.log(JSON.stringify(total));
}
for (const key of ["goal", "shots", "penalty"]) {
  const delta = results[1].map((r, i) => r[key] - results[0][i][key]);
  const mean = delta.reduce((a, b) => a + b, 0) / 32;
  const margin = 2.04 * Math.sqrt(delta.reduce((s, n) => s + (n - mean) ** 2, 0) / (32 * 31));
  console.log(key, mean, "+/-", margin);
}
