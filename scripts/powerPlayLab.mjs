// node scripts/powerPlayLab.mjs [games per formation] [workers] [--out=file] [--kill]
// Change only the home power play, or the away penalty kill with --kill. Report home chances.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { labGame } from "./simlab.mjs";
import { engine } from "../src/renderer/sim/engine/registry.mts";
import { tacticChoices } from "../src/renderer/sim/engine/contract.mts";

const kill = isMainThread ? process.argv.includes("--kill") : workerData?.kill;
const choices = kill ? tacticChoices.penaltyKill : tacticChoices.powerPlay;
export function counts(result) {
  const home = result.final.teams[0];
  const row = {
    opportunities: home.ppChances,
    goals: home.ppGoals,
    attempts: 0,
    point: 0,
    inside: 0,
    right: 0,
  };
  for (const e of result.events) {
    // Conversion uses the official totals. Spatial counts use only 5v4 events
    // with known coordinates, including misses and blocks. Home switches ends.
    if (e.side !== "home" || e.strength !== "5v4" || !["shot", "goal"].includes(e.type)) continue;
    if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
    const dir = e.period % 2 ? 1 : -1;
    const x = e.x * dir,
      y = e.y * dir;
    row.attempts++;
    if (x >= 25 && x < 50) row.point++;
    if (x >= 65 && Math.abs(y) < 15) row.inside++;
    if (y > 0) row.right++;
  }
  return row;
}

const ratio = (a, b) => (b ? a / b : null);
if (!isMainThread && workerData?.powerPlayLab) {
  const { start, n, workers } = workerData;
  const rows = [];
  for (let i = start; i < n; i += workers) {
    for (const style of choices) {
      const setup = labGame("league", 1 + i * 17);
      if (kill) setup.teams[1].tactics.penaltyKill = style;
      else setup.teams[0].tactics.powerPlay = style;
      rows.push({ style, ...counts(await engine().result(setup)) });
    }
  }
  parentPort.postMessage(rows);
} else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((v) => !v.startsWith("--"));
  const n = Number(args[0] ?? 600);
  const limit = Number(args[1] ?? Math.min(8, availableParallelism()));
  if (![n, limit].every((v) => Number.isSafeInteger(v) && v > 0))
    throw Error("Expected positive integers");
  const workers = Math.min(n, limit, 12);
  const groups = await Promise.all(
    Array.from(
      { length: workers },
      (_, start) =>
        new Promise((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: { powerPlayLab: true, kill, start, n, workers },
          });
          w.once("message", resolve);
          w.once("error", reject);
          w.once("exit", () => reject(Error("Worker exited without results")));
        }),
    ),
  );
  const results = {};
  for (const style of choices) {
    const rows = groups.flat().filter((row) => row.style === style);
    if (rows.length !== n) throw Error("Missing match results");
    const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
    const attempts = sum("attempts");
    results[style] = {
      opportunities: sum("opportunities"),
      goals: sum("goals"),
      conversion: ratio(sum("goals"), sum("opportunities")),
      attempts5v4: attempts,
      pointShare: ratio(sum("point"), attempts),
      insideShare: ratio(sum("inside"), attempts),
      rightShare: ratio(sum("right"), attempts),
    };
  }
  const json = JSON.stringify(
    {
      version: engine().info.version,
      gamesPerFormation: n,
      varying: kill ? "away penalty kill" : "home power play",
      results,
    },
    null,
    2,
  );
  const out = process.argv.find((v) => v.startsWith("--out="))?.slice(6);
  if (out) writeFileSync(out, json + "\n");
  console.log(json);
}
