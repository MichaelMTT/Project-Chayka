// Paired games: the same clubs and seeds with one thing changed for the home club.
// node scripts/effects.mjs [pairs] [workers<=12] [--only=text] [--out=file] [--pressure] [--from=0] [--version=0.8.0]
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  defaultTactics,
  instructionChoices,
  tacticChoices,
} from "../src/renderer/sim/engine/contract.mts";
import { labGame } from "./simlab.mjs";
import { engine as current, engineFor } from "../src/renderer/sim/engine/registry.mts";

const version = process.argv.find((arg) => arg.startsWith("--version="))?.slice(10);
const engine = version ? engineFor({ id: current().info.id, version }) : current();
if (!engine) throw Error("Unknown engine " + version);
const first = Number(process.argv.find((arg) => arg.startsWith("--from="))?.slice(7) ?? 0);
if (!Number.isSafeInteger(first) || first < 0) throw Error("Invalid first pair");
const pressure = process.argv.includes("--pressure");
const each = (t, f) => t.players.filter((p) => p.position !== "G").forEach(f);
export const cases = [];
for (const [k, list] of Object.entries(tacticChoices))
  for (const v of list)
    if (v !== defaultTactics[k]) cases.push([`${k}: ${v}`, (t) => (t.tactics[k] = v)]);
for (const [k, list] of Object.entries(instructionChoices))
  for (const v of list)
    if (!/^(Normal|Balanced|Default|Standard)/.test(v))
      cases.push([
        `everyone, ${k}: ${v}`,
        (t) => each(t, (p) => (t.instructions[p.id] = { ...t.instructions[p.id], [k]: v })),
      ]);
const staff = (k, v) => (t) =>
  (t.staff = { coach: 60, assistants: 60, goalies: 60, trainer: 60, [k]: v });
for (const k of ["coach", "assistants", "goalies", "trainer"])
  cases.push([`staff ${k} 95`, staff(k, 95)]);
cases.push(["played yesterday", (t) => t.players.forEach((p) => (p.freshness = 91))]);
cases.push([
  "strangers",
  (t) => (t.chemistry = { forwards: [36, 36, 36, 36], defence: [36, 36, 36] }),
]);
cases.push([
  "familiar lines",
  (t) => (t.chemistry = { forwards: [64, 64, 64, 64], defence: [64, 64, 64] }),
]);
cases.push([
  "first line plays fourth",
  (t) => (t.lines.forwards = [3, 1, 2, 0].map((i) => t.lines.forwards[i])),
]);
cases.push(["backup in goal", (t) => t.lines.goalies.reverse()]);
cases.push([
  "everyone 3 better",
  (t) =>
    t.players.forEach((p) =>
      Object.keys(p.ratings).forEach((k) => (p.ratings[k] = Math.min(99, p.ratings[k] + 3))),
    ),
]);

function base(n) {
  const s = labGame("league", 1 + (first + n) * 17);
  for (const t of s.teams) {
    t.tactics = { ...defaultTactics };
    t.matching = [];
    t.instructions = {};
    delete t.staff;
    delete t.chemistry;
    t.players.forEach((p) => delete p.freshness);
  }
  if (pressure) s.teams[1].tactics.forecheck = "2-1-2";
  return s;
}
function read(r) {
  const [h, a] = r.final.teams;
  // Home attacks toward positive x in odd periods. Count losses where the puck changed hands.
  const ownZone = r.events.filter((e) => e.x * (e.period % 2 ? 1 : -1) < -25);
  const pen = r.events.filter((e) => e.type === "penalty" && e.side === "home").length;
  return {
    ownZoneGiveaways: ownZone.filter(
      (e) => e.type === "giveaway" && e.side === "home",
    ).length,
    ownZoneTakeawaysAgainst: ownZone.filter(
      (e) => e.type === "takeaway" && e.side === "away",
    ).length,
    goals: h.score,
    against: a.score,
    xg: h.xg,
    xgPer100Attempts: (100 * h.xg) / Math.max(1, h.attempts),
    xgAgainst: a.xg,
    shots: h.shots,
    shotsAgainst: a.shots,
    attempts: h.attempts,
    hits: h.hits,
    blocks: h.blocks,
    giveaways: h.giveaways,
    takeaways: h.takeaways,
    carriedAgainst: a.entriesCarried,
    dumpedAgainst: a.entries - a.entriesCarried,
    neutralTakeaways: r.events.filter(
      (e) => e.type === "takeaway" && e.side === "home" && Math.abs(e.x) <= 25,
    ).length,
    carried: h.entriesCarried,
    dumped: h.entries - h.entriesCarried,
    zone: h.zone / 60,
    penalties: pen,
    ppGoals: h.ppGoals,
    passPct: (100 * h.passesCompleted) / h.passes,
    passPctAgainst: (100 * a.passesCompleted) / a.passes,
    ppAgainst: a.ppGoals,
    win: Number(h.score > a.score),
  };
}
if (!isMainThread && workerData?.effects) {
  parentPort.on("message", async (n) => {
    if (n === null) return parentPort.close();
    const before = read(await engine.result(base(n)));
    const rows = [];
    for (const k of workerData.effects) {
      const s = base(n);
      cases[k][1](s.teams[0]);
      const after = read(await engine.result(s));
      rows.push(Object.fromEntries(Object.keys(before).map((m) => [m, after[m] - before[m]])));
    }
    parentPort.postMessage(rows);
  });
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const flag = (n, d) =>
    process.argv
      .find((a) => a.startsWith(`--${n}=`))
      ?.split("=")
      .slice(1)
      .join("=") ?? d;
  const [pairs = 60, workers = 10] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"))
    .map(Number);
  const picked = cases
    .map((_, i) => i)
    .filter((i) => new RegExp(flag("only", "")).test(cases[i][0]));
  const sums = picked.map(() => ({}));
  let sent = 0;
  const t0 = performance.now();
  await Promise.all(
    Array.from(
      { length: Math.min(12, workers) },
      () =>
        new Promise((ok, no) => {
          const w = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: { effects: picked } });
          const next = () => w.postMessage(sent < pairs ? sent++ : null);
          w.on("message", (rows) => {
            rows.forEach((r, i) => {
              for (const [k, v] of Object.entries(r)) {
                const s = (sums[i][k] ??= [0, 0]);
                s[0] += v;
                s[1] += v * v;
              }
            });
            next();
          });
          w.on("error", no);
          w.on("exit", ok);
          next();
        }),
    ),
  );
  const out = {};
  picked.forEach((k, i) => {
    const row = {};
    for (const [m, [a, b]] of Object.entries(sums[i])) {
      const mean = a / pairs,
        se = Math.sqrt(Math.max(1e-9, b / pairs - mean ** 2) / pairs);
      if (Math.abs(mean / se) > 2.5) row[m] = +mean.toFixed(2);
      if (flag("raw")) console.log(cases[k][0], m, mean.toFixed(3), "+-", se.toFixed(3));
    }
    out[cases[k][0]] = row;
  });
  const doc = {
    first,
    ...(pressure ? { opponentForecheck: "2-1-2" } : {}),
    engine: engine.info.id + " " + engine.info.version,
    pairs,
    note: "Change per game for the home club. Only differences larger than 2.5 standard errors are listed.",
    effects: out,
  };
  if (flag("out")) {
    mkdirSync(dirname(flag("out")), { recursive: true });
    writeFileSync(flag("out"), JSON.stringify(doc, null, 1) + "\n");
  }
  for (const [k, v] of Object.entries(out))
    console.log(k.padEnd(44), JSON.stringify(v).replace(/"/g, ""));
  console.log(Math.round((performance.now() - t0) / 1000) + "s");
}
