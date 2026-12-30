// #199: pair each live game with its postseason counterpart, changing only overtime rules.
import assert from "node:assert/strict";
import { Worker, workerData, parentPort } from "node:worker_threads";
import { engine } from "../src/renderer/sim/engine/registry.mts";
import { labGame, measure } from "./simlab.mjs";

const live = engine();
async function sample(n, playoff) {
  const setup = labGame(playoff ? "playoffs" : "league", n);
  const r = await live.result(setup);
  const { row, bad, kinds } = measure(setup, r);
  assert.deepEqual(bad, []);
  if (n === 0) assert.deepEqual(await live.result(setup), r);
  const seconds =
    r.finish === "REG"
      ? 3600
      : r.finish === "SO"
        ? 3900
        : 3600 + (playoff ? (r.final.period - 3) * 1200 : 300) - r.final.clock;
  assert.ok(seconds >= 3600 && (!playoff || r.finish !== "SO"));
  const calls = r.events.filter((e) => e.type === "penalty");
  const data = {
    games: 1,
    ticks: Math.round(seconds * 10),
    ot: Number(r.finish !== "REG"),
    multiOT: Number(playoff && r.final.period > 4),
    calls: calls.length,
    otCalls: calls.filter((e) => e.period > 3).length,
    minor: 0,
    double: 0,
    major: 0,
    fighting: 0,
  };
  for (const key of ["goals", "shots", "hits", "pim", "ppGoals", "ppChances"]) data[key] = row[key];
  calls.forEach((e, i) => {
    assert.ok([2, 4, 5].includes(e.minutes));
    data[{ 2: "minor", 4: "double", 5: "major" }[e.minutes]]++;
    if (kinds[i] === "Fighting") data.fighting++;
    const key = "call_" + kinds[i];
    data[key] = (data[key] ?? 0) + 1;
  });
  data.ejections = calls.filter((e) => e.games > 0).length;
  assert.equal(data.pim, 2 * data.minor + 4 * data.double + 5 * data.major + 10 * data.ejections);
  return { seed: setup.seed, data, regulation: calls.filter((e) => e.period <= 3) };
}
function add(total, data) {
  for (const [k, v] of Object.entries(data)) total[k] = (total[k] ?? 0) + v;
}
if (parentPort) {
  const rows = [{}, {}];
  for (let i = workerData.start; i < workerData.end; i++) {
    const a = await sample(i, false),
      b = await sample(i, true);
    assert.equal(a.seed, b.seed);
    assert.deepEqual(a.regulation, b.regulation);
    add(rows[0], a.data);
    add(rows[1], b.data);
  }
  parentPort.postMessage(rows);
} else {
  const games = Number(process.argv[2] ?? 1312),
    workers = Number(process.argv[3] ?? 6);
  assert.ok(
    Number.isSafeInteger(games) &&
      games > 0 &&
      Number.isSafeInteger(workers) &&
      workers > 0 &&
      workers <= 16,
  );
  const totals = [{}, {}];
  const parts = await Promise.all(
    Array.from(
      { length: workers },
      (_, i) =>
        new Promise((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: {
              start: Math.floor((i * games) / workers),
              end: Math.floor(((i + 1) * games) / workers),
            },
          });
          w.once("error", reject);
          w.once("message", resolve);
        }),
    ),
  );
  for (const rows of parts) rows.forEach((row, i) => add(totals[i], row));
  console.log(
    JSON.stringify({ engine: live.info.version, regular: totals[0], playoffs: totals[1] }, null, 2),
  );
}
