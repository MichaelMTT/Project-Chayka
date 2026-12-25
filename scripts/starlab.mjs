// Follows players through the growth rules without playing games, to see how many stars draft
// classes produce and what holds them back. Changes no rule: each trial nudges the players instead.
// node scripts/starlab.mjs [--classes=200] [--seed=1] [--only=asItIs] [--out=file]
//   Growth from ice time, form and morale is left out, and nobody retires. leaguelab has all of it.
import { writeFileSync } from "node:fs";

const f = "../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...(await Promise.all(["core", "create", "growth", "season"].map((n) => import(f + n + ".mts")))),
);
const flag = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const classes = +flag("classes", 200),
  seed = +flag("seed", 1),
  FROM = 2026;
const round = (v) => Math.round(v * 100) / 100;
const count = (list, test) => list.filter(test).length;

/** Runs the players through the calendar's growth dates and yearly review. Calls `seen` each autumn. */
function live(l, years, trial, seen) {
  for (let y = FROM; y <= FROM + years; y++) {
    l.season = y;
    l.date = x.seasonDates(y).open;
    seen(y - FROM);
    for (const [date, share] of Object.entries(x.growthDays(y))) {
      l.date = date;
      const held = trial.noFade && new Map(all(l).map((p) => [p.id, { ...p.ratings }]));
      x.develop(l, share * 12);
      if (held)
        for (const p of all(l))
          for (const k in p.ratings) p.ratings[k] = Math.max(p.ratings[k], held.get(p.id)[k]);
    }
    // The review lowers every ceiling by 0.55 a year on average until 24.
    if (trial.noDrift)
      for (const p of all(l))
        if (x.ageOf(l, p) <= 24) p.potential = Math.min(97, p.potential + 0.55);
    x.reconsider(l);
  }
}
const all = (l) => Object.values(l.players);
const league = (s) => x.createLeague({ ...x.defaultConfig(), seed: s });
const settle = (l) => {
  const clubs = l.clubs.filter((c) => c.id !== l.user);
  all(l).forEach((p, i) => Object.assign(p, { status: "minors", clubId: clubs[i % 31].id }));
};

function drafted(trial) {
  // Several leagues, because one would hold too many players for a quick pass.
  const sum = { ceiling18: 0, ceiling25: 0, ever: 0, seasons: 0, ever85: 0, ever80: 0, ever76: 0 },
    byAge = {};
  const per = 25;
  for (let i = 0; i < classes / per; i++) {
    const l = league(seed + i);
    l.players = {};
    for (let c = 0; c < per; c++) x.makeClass(l, FROM);
    settle(l);
    if (trial.lift) for (const p of all(l)) p.potential = Math.min(97, p.potential + trial.lift);
    const ever = new Set(),
      top = new Map();
    sum.ceiling18 += count(all(l), (p) => p.potential >= 90);
    live(l, 20, trial, (year) => {
      if (year === 7) sum.ceiling25 += count(all(l), (p) => p.potential >= 90);
      for (const p of all(l)) {
        const o = x.overall(p);
        top.set(p.id, Math.max(top.get(p.id) ?? 0, o));
        if (o < 90) continue;
        ever.add(p.id);
        sum.seasons++;
        byAge[18 + year] = (byAge[18 + year] ?? 0) + 1;
      }
    });
    sum.ever += ever.size;
    for (const o of top.values()) {
      if (o >= 85) sum.ever85++;
      if (o >= 80) sum.ever80++;
      if (o >= 76) sum.ever76++;
    }
  }
  return {
    // For one draft class
    ceiling90at18: round(sum.ceiling18 / classes),
    ceiling90at25: round(sum.ceiling25 / classes),
    everRated90: round(sum.ever / classes),
    everRated85: round(sum.ever85 / classes),
    everRated80: round(sum.ever80 / classes),
    everRated76: round(sum.ever76 / classes),
    yearsAt90: round(sum.seasons / Math.max(1, sum.ever)),
    // One class a year, so the seasons a class spends at 90 are the stars a league holds in the end
    starsInTheLongRun: round(sum.seasons / classes),
    byAge: Object.fromEntries(Object.entries(byAge).map(([a, n]) => [a, round(n / classes)])),
  };
}
function firstLeague() {
  const n = 8,
    left = Array(21).fill(0);
  let ceiling = 0,
    young = 0;
  for (let i = 0; i < n; i++) {
    const l = league(seed + i);
    l.players = Object.fromEntries(all(l).flatMap((p) => (p.status === "pool" ? [] : [[p.id, p]])));
    settle(l);
    ceiling += count(all(l), (p) => p.potential >= 90) / n;
    young += count(all(l), (p) => p.potential >= 90 && x.ageOf(l, p) <= 22) / n;
    live(l, 20, {}, (year) => (left[year] += count(all(l), (p) => x.overall(p) >= 90) / n));
  }
  return { ceiling90: round(ceiling), ceiling90under23: round(young), leftByYear: left.map(round) };
}
const trials = {
  asItIs: {},
  noCeilingDrift: { noDrift: true },
  noAgeing: { noFade: true },
  ceilingPlus1: { lift: 1 },
  ceilingPlus2: { lift: 2 },
  ceilingPlus3: { lift: 3 },
  noDriftAndPlus1: { noDrift: true, lift: 1 },
};
const t0 = performance.now();
const out = {
  classes,
  seed,
  firstLeague: firstLeague(),
  drafted: Object.fromEntries(
    Object.entries(trials)
      .filter(([k]) => !flag("only") || flag("only") === k)
      .map(([k, t]) => [k, drafted(t)]),
  ),
};
console.log(JSON.stringify(out, null, 1));
console.error(Math.round((performance.now() - t0) / 1000) + "s");
if (flag("out")) writeFileSync(flag("out"), JSON.stringify(out, null, 1) + "\n");
