import { newCareer } from "../src/renderer/career/standalone.mts";
import { defaultTactics } from "../src/renderer/sim/engine/contract.mts";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
import { pathToFileURL } from "node:url";
export function setup(seed = 1) {
  const c = newCareer("nor", seed);
  return {
    matchId: "lab-" + seed,
    seed,
    rules: { playoff: false },
    teams: c.clubs.slice(0, 2).map((club) => {
      const players = c.players
        .filter((p) => p.clubId === club.id)
        .map((p, i) => ({
          id: p.id,
          name: p.name,
          number: i + 1,
          position: p.position,
          shoots: "L",
          ratings: {
            skating: p.skating,
            shooting: p.offense,
            passing: p.offense,
            puck: p.offense,
            defence: p.defense,
            physical: p.defense,
            faceoffs: p.offense,
            goaltending: p.defense,
          },
        }));
      const ids = players.map((p) => p.id);
      return {
        clubId: club.id,
        name: club.name,
        short: club.short,
        colors: { field: club.color, trim: "#ffffff" },
        players,
        lines: {
          forwards: [0, 3, 6, 9].map((n) => [ids[n + 1], ids[n], ids[n + 2]]),
          defence: [12, 14, 16].map((n) => ids.slice(n, n + 2)),
          powerPlay: [0, 3].map((n, i) => [
            ...ids.slice(n, n + 3),
            ...ids.slice(12 + i * 2, 14 + i * 2),
          ]),
          penaltyKill: [0, 3].map((n, i) => [
            ...ids.slice(n, n + 2),
            ...ids.slice(12 + i * 2, 14 + i * 2),
          ]),
          goalies: ids.slice(18),
        },
        tactics: { ...defaultTactics },
        matching: [],
        instructions: {},
      };
    }),
  };
}

import { Worker, workerData, parentPort } from "node:worker_threads";
import { availableParallelism } from "node:os";
async function run(start, end) {
  const rows = [];
  for (let seed = start; seed < end; seed++) {
    const r = await liveEngine.result(setup(seed));
    if (r.score[0] === r.score[1]) throw Error("Tie " + seed);
    const [h, a] = r.final.teams;
    const whistles = (kind) =>
      r.events.filter((e) => e.type === "stoppage" && e.text === kind).length;
    rows.push({
      seed,
      finish: r.finish,
      goals: h.score + a.score - Number(r.finish === "SO"),
      shots: h.shots + a.shots,
      xg: h.xg + a.xg,
      attempts: h.attempts + a.attempts,
      penalties: (h.pim + a.pim) / 2,
      ppg: h.ppGoals + a.ppGoals,
      ppo: h.ppChances + a.ppChances,
      offside: whistles("Offside"),
      icing: whistles("Icing"),
    });
  }
  return rows;
}
if (workerData?.simlab) parentPort.postMessage(await run(workerData.start, workerData.end));
else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] ?? 100),
    count = Math.min(n, Number(process.argv[3] ?? Math.min(4, availableParallelism())));
  if (![n, count].every((v) => Number.isSafeInteger(v) && v >= 1) || count > 16)
    throw Error("Use a positive game count and 1 to 16 workers");
  const start = performance.now();
  const rows = (
    await Promise.all(
      Array.from(
        { length: count },
        (_, i) =>
          new Promise((resolve, reject) => {
            const worker = new Worker(new URL(import.meta.url), {
              workerData: {
                simlab: true,
                start: 1 + Math.floor((i * n) / count),
                end: 1 + Math.floor(((i + 1) * n) / count),
              },
            });
            worker.once("message", resolve);
            worker.once("error", reject);
            worker.once("exit", (code) => {
              if (code) reject(Error("SimLab worker stopped"));
            });
          }),
      ),
    )
  ).flat();
  const mean = (key) => rows.reduce((a, r) => a + r[key], 0) / n;
  const meanCombined = Object.fromEntries(
    Object.keys(rows[0])
      .slice(2)
      .map((k) => [k, +mean(k).toFixed(3)]),
  );
  const finishes = Object.fromEntries(
    ["REG", "OT", "SO"].map((k) => [k, rows.filter((r) => r.finish === k).length]),
  );
  console.log({
    games: n,
    workers: count,
    finishes,
    firstShootout: rows.find((r) => r.finish === "SO")?.seed,
    meanCombined,
    ppPct: +((100 * mean("ppg")) / mean("ppo")).toFixed(2),
    wallMsPerGame: Math.round((performance.now() - start) / n),
  });
}
