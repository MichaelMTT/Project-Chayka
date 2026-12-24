import { Worker, workerData, parentPort } from "node:worker_threads";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
const root = resolve(process.argv[2] ?? "../BlueLine-Frontend", "src/renderer/sim");
if (!parentPort) {
  const { createLeague, defaultConfig } = await import(
    pathToFileURL(resolve(root, "franchise/create.mts")).href
  );
  const { setupFor } = await import(pathToFileURL(resolve(root, "franchise/lines.mts")).href);
  const league = createLeague({ ...defaultConfig(), seed: Number(process.argv[3] ?? 777) });
  const buckets = Array.from({ length: 6 }, () => []);
  for (const [i, game] of league.schedule.entries())
    buckets[i % buckets.length].push(setupFor(league, game));
  const reports = (
    await Promise.all(
      buckets.map(
        (games) =>
          new Promise((ok, fail) => {
            const w = new Worker(new URL(import.meta.url), { workerData: games });
            w.once("message", ok);
            w.once("error", fail);
            w.once("exit", (code) => {
              if (code) fail(Error("Worker failed"));
            });
          }),
      ),
    )
  ).flat();
  assert.equal(new Set(reports.map((r) => r.id)).size, league.schedule.length);
  const finishes = { REG: 0, OT: 0, SO: 0 };
  const total = { goals: 0, shots: 0, ppg: 0, ppo: 0 };
  for (const r of reports) {
    finishes[r.finish]++;
    for (const k in total) total[k] += r[k];
  }
  const splits = {};
  for (const team of reports.flatMap((r) => r.splits)) {
    for (const key of [team.forecheck, team.powerPlay]) {
      const split = (splits[key] ??= { games: 0, shots: 0, goals: 0, opportunities: 0 });
      split.games++;
      split.shots += team.shots;
      split.goals += team.ppg;
      split.opportunities += team.ppo;
    }
  }
  console.table(
    Object.entries(splits).map(([name, v]) => ({
      name,
      games: v.games,
      shots: (v.shots / v.games).toFixed(2),
      ppPct: ((100 * v.goals) / v.opportunities).toFixed(2),
    })),
  );
  console.log({
    games: reports.length,
    finishes,
    goals: total.goals / reports.length,
    shots: total.shots / reports.length,
    ppPct: (100 * total.ppg) / total.ppo,
  });
} else {
  const reports = [];
  for (const setup of workerData) {
    const r = await liveEngine.result(setup),
      [a, b] = r.final.teams;
    assert.equal(r.matchId, setup.matchId);
    assert.equal(Object.keys(r.final.players).length, 40);
    assert.notEqual(a.score, b.score);
    const values = Object.values(r.final.players);
    const sum = (k) => values.reduce((s, v) => s + v[k], 0);
    assert.equal(sum("g"), a.score + b.score - Number(r.finish === "SO"));
    assert.equal(sum("sog"), a.shots + b.shots);
    assert.equal(sum("attempts"), a.attempts + b.attempts);
    assert.ok(Math.abs(sum("xg") - a.xg - b.xg) < 1e-6);
    assert.ok(Number.isFinite(r.final.t));
    reports.push({
      id: r.matchId,
      splits: setup.teams.map(({ tactics }, i) => ({
        forecheck: "FC " + tactics.forecheck,
        powerPlay: "PP " + tactics.powerPlay,
        shots: r.final.teams[i].shots,
        ppo: r.final.teams[i].ppChances,
        ppg: r.final.teams[i].ppGoals,
      })),
      finish: r.finish,
      goals: sum("g"),
      shots: sum("sog"),
      ppg: a.ppGoals + b.ppGoals,
      ppo: a.ppChances + b.ppChances,
    });
  }
  parentPort.postMessage(reports);
}
