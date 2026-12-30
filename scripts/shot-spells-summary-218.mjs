// Node 24. Read the paired output of shot-spells-218.mjs.
import fs from "node:fs";
import assert from "node:assert/strict";
const rows = fs.readFileSync(process.argv[2], "utf8").trim().split(/\r?\n/).map(JSON.parse);
// Optional third argument selects a matched control in the pass experiment.
const control = process.argv[3] ?? "opening";
if (rows[0].selection) {
  assert.ok(["selection", "accuracy", "reception", "attributes", "opening"].includes(control));
  for (const r of rows) r.opening = r[control];
  console.error(
    "paired games, changed ratings, unmatched players",
    rows.length,
    rows.reduce((s, r) => s + r.changed, 0),
    rows.reduce((s, r) => s + r.missing, 0),
  );
}
function aggregate(rs, key) {
  const a = {};
  for (const row of rs) {
    for (const [k, v] of Object.entries(row[key])) a[k] = (a[k] ?? 0) + v;
  }
  const n = rs.length;
  const m = { games: n };
  if (a.passes) {
    m.familiarity = a.familiarity / n;
    m.passes = a.passes / n;
    m.completed = a.completed / n;
    m.passPct = (100 * a.completed) / a.passes;
  }
  const v = (k) => a[k] ?? 0;
  if (a.eligible) {
    for (const k of [
      "eligible",
      "slotCatch",
      "instant",
      "instantS",
      "instantX",
      "slotInstant",
      "pressed",
      "pressedA",
    ])
      m[k] = v(k) / n;
    Object.assign(m, {
      crowdedPct: (100 * a.crowded) / a.passes,
      crowdedCompletePct: (100 * a.crowdedComplete) / a.crowded,
      otherCompletePct: (100 * (a.completed - a.crowdedComplete)) / (a.passes - a.crowded),
      offsetFeet: a.offset / a.passes,
      instantPct: (100 * a.instant) / a.eligible,
      pressedPct: (100 * a.pressedA) / a.pressed,
      spacePct: (100 * (a.instant - a.pressedA)) / (a.eligible - a.pressed),
      slotInstantPct: (100 * a.slotInstant) / a.slotCatch,
      instantQuality: a.instantX / a.instant,
      otherAttempts: (a.allA - a.instant) / n,
      otherQuality: (a.allX - a.instantX) / (a.allA - a.instant),
    });
    assert.ok(a.instant <= a.eligible && a.instant <= a.allA && a.crowdedComplete <= a.crowded);
  }

  for (const k of [
    "spells",
    "zone",
    "held",
    "5v5Spells",
    "allA",
    "allS",
    "allG",
    "allX",
    "blockedA",
    "missedA",
    "liveSave",
    "spellSave",
    "recover",
    "chances",
    "ppGoals",
    "sa",
    "ga",
  ])
    m[k] = v(k) / n;
  Object.assign(m, {
    per60: (36000 * v("allS")) / a.ticks,
    attemptGap: a.gap / a.gaps / 10,
    shotGap: a.onGap / a.onGaps / 10,
    duration: a.zone / a.spells / 10,
    heldSeconds: a.held / a.spells / 10,
    delay: a.firstDelay / a.firstA / 10,
    retrySeconds: a.retryGap / a.retryA / 10,
    recoverSeconds: a.recoverTicks / a.recover / 10,
    attempts100: (100 * (a.firstA + a.retryA)) / a.spells,
    shots100: (100 * (a.firstS + a.retryS)) / a.spells,
    evenAttempts100: (100 * a["5v5InA"]) / a["5v5Spells"],
    evenPerMinute: (600 * a["5v5InA"]) / a["5v5Zone"],
    onPct: (100 * a.allS) / a.allA,
    savePct: 100 * (1 - a.ga / a.sa),
    ppPct: (100 * a.ppGoals) / a.chances,
    xgPerAttempt: a.allX / a.allA,
  });
  for (const g of [
    "first",
    "retry",
    "unlinked",
    "fast",
    "fastSlot",
    "repeatSlot",
    "aftersaved",
    "aftermissed",
    "afterblocked",
    "rebound",
    "solo",
    "slot",
    "outside",
    "pressure",
    "space",
    "clear",
    "traffic",
    "tied",
    "ahead",
    "behind",
    "5v5",
    "PP",
    "SH",
    "EN",
    "other",
    "Work for the best chance",
    "Selective",
    "Balanced",
    "Shoot more",
    "Shoot on sight",
    "Cycle",
    "Overload",
    "Behind the net",
    "Net-front",
    "Point shots",
  ]) {
    for (const suffix of ["A", "S", "G", "X"]) m[g + suffix] = v(g + suffix) / n;
  }
  assert.ok(Math.abs(m.firstA + m.retryA + m.unlinkedA - m.allA) < 1e-6);
  return m;
}
const by = (rs) => ["opening", "season"].map((k) => aggregate(rs, k));
const pooled = by(rows);
// Integer seed keys sort generated first, then supplied.
assert.equal(new Set(rows.map((r) => r.seed)).size, 8);
const grouped = Object.groupBy(rows, (r) => r.seed);
const seasons = Object.values(grouped).map(by);
assert.equal(Object.keys(grouped).filter((s) => Number(s) < 5000).length, 4);
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
function estimate(xs) {
  const variance = (ys) => ys.reduce((s, y) => s + (y - mean(ys)) ** 2, 0) / (ys.length - 1);
  const w = 3.182 * Math.sqrt((variance(xs.slice(0, 4)) + variance(xs.slice(4))) / 16);
  return [mean(xs), mean(xs) - w, mean(xs) + w];
}
const round = (x) => +x.toFixed(4);
console.log("metric,control,progressed,delta,deltaLow,deltaHigh,seasonMean,seasonLow,seasonHigh");
for (const k of Object.keys(pooled[0])) {
  const line = pooled.map((m) => m[k]);
  if (k !== "games")
    line.push(
      ...estimate(seasons.map(([a, b]) => b[k] - a[k])),
      ...estimate(seasons.map(([, b]) => b[k])),
    );
  console.log([k, ...line.map(round), ...(k === "games" ? Array(6).fill("") : [])].join(","));
}
for (const [i, [a, b]] of seasons.entries())
  console.error(
    "seed",
    Object.keys(grouped)[i],
    a.games,
    ...[a.allS, b.allS, a.allG, b.allG].map(round),
  );
