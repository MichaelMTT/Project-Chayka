// Paired games: the same clubs and seeds with one thing changed for the home club.
// node scripts/effects.mjs [pairs] [workers<=12] [--only=text] [--out=file] [--pressure] [--from=0] [--version=0.8.0] [--at=20]
// The unchanged side is played six times with other seeds. All cases are compared with it, so its luck
// would otherwise show up as the same "effect" in every one of them.
// --at makes the change during the game, after so many minutes. Up to then both games are the same.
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
const at = Number(process.argv.find((arg) => arg.startsWith("--at="))?.slice(5) ?? 0);
if (!(at >= 0)) throw Error("Invalid time");
/** What a bench sends to get from one sheet to the other, or null when no command can do it */
function orders(was, now) {
  const list = [];
  const same = (k) => JSON.stringify(was[k]) === JSON.stringify(now[k]);
  if (!same("tactics")) list.push({ type: "tactics", tactics: now.tactics });
  if (!same("lines")) list.push({ type: "lines", lines: now.lines });
  if (!same("matching")) list.push({ type: "matching", rules: now.matching });
  for (const [playerId, instruction] of Object.entries(now.instructions))
    list.push({ type: "instruction", playerId, instruction });
  return ["staff", "chemistry", "players"].every(same)
    ? list.map((command) => ({ at: at * 60, side: "home", command }))
    : null;
}
const REPEATS = 6;
const pressure = process.argv.includes("--pressure");
const each = (t, f) => t.players.filter((p) => p.position !== "G").forEach(f);
export const cases = [];
for (const [k, list] of Object.entries(tacticChoices))
  for (const v of list)
    if (v !== defaultTactics[k]) cases.push([`${k}: ${v}`, (t) => (t.tactics[k] = v)]);
for (const [k, list] of Object.entries(instructionChoices))
  for (const v of list)
    if (v !== "Team default")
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
cases.push([
  "first line tired",
  (t) => t.lines.forwards[0].forEach((id) => (t.players.find((p) => p.id === id).freshness = 60)),
]);
// A weak and a strong line against their best one
for (const [name, ours] of [
  ["fourth", 3],
  ["first", 0],
])
  cases.push([
    `${name} line against their first line`,
    (t) => (t.matching = [{ unit: "forwards", ours, theirs: 0 }]),
  ]);
cases.push([
  "a defenseman at center and a center on defense",
  (t) => {
    const { forwards, defence } = t.lines;
    [forwards[0][1], defence[0][0]] = [defence[0][0], forwards[0][1]];
  },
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
/** Shots with one club a skater short, from the home club's side */
function special(events) {
  const n = {
    ppFar: 0,
    wonShort: 0,
    ppShots: 0,
    ppXg: 0,
    shotsShort: 0,
    xgShort: 0,
    blocksShort: 0,
  };
  for (const e of events) {
    if (e.type === "takeaway" && e.side === "home" && e.strength === "4v5") n.wonShort++;
    if (e.type !== "shot" && e.type !== "goal") continue;
    const [h, a] = (e.strength ?? "").split("v").map(Number);
    if (h === 5 && a === 4 && e.side === "home") {
      n.ppShots++;
      n.ppFar += Number(Math.abs(e.x) < 58);
      n.ppXg += e.xg ?? 0;
    } else if (h === 4 && a === 5 && e.side === "away") {
      n.shotsShort++;
      n.xgShort += e.xg ?? 0;
      n.blocksShort += Number(e.xg == null);
    }
  }
  return n;
}
function read(r, setup) {
  const line = (i) => r.final.players[setup.teams[i].lines.forwards[0][1]];
  const [h, a] = r.final.teams;
  // Home attacks toward positive x in odd periods. Count losses where the puck changed hands.
  const ownZone = r.events.filter((e) => e.x * (e.period % 2 ? 1 : -1) < -25);
  const pen = r.events.filter((e) => e.type === "penalty" && e.side === "home").length;
  return {
    ownZoneGiveaways: ownZone.filter((e) => e.type === "giveaway" && e.side === "home").length,
    ownZoneTakeawaysAgainst: ownZone.filter((e) => e.type === "takeaway" && e.side === "away")
      .length,
    // Good chances: at least one in five goes in
    chances: r.events.filter((e) => e.side === "home" && e.xg >= 0.2).length,
    chancesAgainst: r.events.filter((e) => e.side === "away" && e.xg >= 0.2).length,
    shotQuality: (100 * h.xg) / Math.max(1, h.shots),
    ...special(r.events),
    // Pucks won in the other club's end
    wonDeep: r.events.filter(
      (e) => e.type === "takeaway" && e.side === "home" && e.x * (e.period % 2 ? 1 : -1) > 25,
    ).length,
    // While each first line's center is on the ice, for and against that line
    ourFirstLine: line(0).onXgFor - line(0).onXgAgainst,
    theirFirstLine: line(1).onXgFor - line(1).onXgAgainst,
    hitsAgainst: a.hits,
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
    // A change during the game shares its start with one game only.
    const plain = [];
    for (let k = 0; k < (at ? 1 : REPEATS); k++) {
      const s = base(n);
      s.seed += k * 100003;
      plain.push(read(await engine.result(s), s));
    }
    const before = Object.fromEntries(
      Object.keys(plain[0]).map((m) => [m, plain.reduce((a, r) => a + r[m], 0) / plain.length]),
    );
    const rows = [];
    for (const k of workerData.effects) {
      const s = base(n);
      cases[k][1](s.teams[0]);
      const log = at ? orders(base(n).teams[0], s.teams[0]) : [];
      if (!log) {
        rows.push({});
        continue;
      }
      const after = read(await engine.result(at ? base(n) : s, log), base(n));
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
          const w = new Worker(new URL(import.meta.url), {
            argv: process.argv.slice(2),
            workerData: { effects: picked },
          });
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
    ...(at ? { changedAfterMinutes: at } : {}),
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
