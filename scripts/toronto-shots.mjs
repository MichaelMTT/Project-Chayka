import { Worker, workerData, isMainThread, parentPort } from "node:worker_threads";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { artFrom, localTeams, looksFor } from "../src/renderer/sim/franchise/art.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { engine } from "../src/renderer/sim/engine/registry.mts";

const games = 400;
const playoffs = process.argv.includes("--playoffs");
const opponents = ["MTL", "CHI"];
const live = engine();
if (!isMainThread) {
  const { setups, index, workers } = workerData;
  const rows = [];
  for (let i = index; i < games * opponents.length; i += workers) {
    const seed = 360000 + i;
    const setup = structuredClone(setups[Math.floor(i / games) * 2 + (i % 2)]);
    setup.seed = seed;
    const r = await live.result(setup);
    const shots = r.final.teams.map((t) => t.shots);
    for (const side of [0, 1]) {
      const stats = setup.teams[side].players.map((p) => r.final.players[p.id]);
      assert.equal(
        stats.reduce((s, p) => s + p.sog, 0),
        shots[side],
        String(seed),
      );
      const empty = r.events.filter(
        (e) =>
          (e.type === "shot" || e.type === "goal") &&
          e.side === (side ? "home" : "away") &&
          !e.other &&
          ["saved", "goal"].includes(e.outcome),
      );
      assert.equal(
        stats.reduce((s, p) => s + p.sa, 0) + empty.length,
        shots[1 - side],
        String(seed),
      );
    }
    if (i % 2) shots.reverse();
    rows.push({ seed, shots, finish: r.finish });
  }
  parentPort.postMessage(rows);
} else {
  const art = artFrom(
    Object.fromEntries(
      ["clubs", "teams", "nations", "players", "ratings", "coaches"].map((k) => [
        k,
        readFileSync("Chayka Assets/data/" + k + ".csv", "utf8"),
      ]),
    ),
  );
  const teams = localTeams(art, looksFor(art, 32));
  assert.ok(teams?.every((t) => t.current?.length));
  let l = createLeague({ ...defaultConfig(), seed: 26 }, undefined, teams);
  if (playoffs) {
    const { advance, blocker, assistantRoster, fitCap, waive } =
      await import("../src/renderer/sim/franchise/season.mts");
    const { onClock, runDraft } = await import("../src/renderer/sim/franchise/scouting.mts");
    const { quickEngine } = await import("./quick.mjs");
    for (let i = 0; i < 300 && !(l.season === 2032 && l.phase === "Playoffs"); i++) {
      l.affiliate.schedule = [];
      if (l.draft && onClock(l)) l = runDraft(l, true);
      else if (blocker(l)) {
        l = assistantRoster(l);
        fitCap(l, l.user, (p) => waive(l, p));
      }
      const date = l.date;
      l = (await advance(l, quickEngine, "phase")).league;
      if (l.date === date && !l.draft) throw Error(date + " " + blocker(l)?.text);
    }
    assert.equal(l.season, 2032);
    assert.equal(l.phase, "Playoffs");
  }
  const id = (short) => l.clubs.find((c) => c.short === short).id;
  const setups = opponents.flatMap((opp) =>
    [
      ["TOR", opp],
      [opp, "TOR"],
    ].map(([home, away]) =>
      setupFor(l, {
        ...l.schedule[0],
        date: l.date,
        series: playoffs ? "trial" : undefined,
        home: id(home),
        away: id(away),
      }),
    ),
  );
  const workers = 6;
  const all = (
    await Promise.all(
      Array.from(
        { length: workers },
        (_, index) =>
          new Promise((resolve, reject) => {
            const worker = new Worker(new URL(import.meta.url), {
              workerData: { index, workers, setups },
            });
            worker.once("error", reject);
            worker.once("message", resolve);
          }),
      ),
    )
  )
    .flat()
    .sort((a, b) => a.seed - b.seed);
  assert.equal(all.length, games * 2);
  const summary = opponents.map((opponent, i) => {
    const rows = all.slice(i * games, (i + 1) * games);
    const stats = (fn) => {
      const values = rows.map((r) => fn(...r.shots)).sort((a, b) => a - b);
      return {
        min: values[0],
        p05: values[19],
        median: values[199],
        p95: values[379],
        max: values.at(-1),
        mean: values.reduce((s, x) => s + x, 0) / games,
      };
    };
    const largestGap = rows.reduce((a, b) =>
      Math.abs(a.shots[0] - a.shots[1]) >= Math.abs(b.shots[0] - b.shots[1]) ? a : b,
    );
    return {
      opponent,
      toronto: stats((a) => a),
      against: stats((a, b) => b),
      gap: stats((a, b) => Math.abs(a - b)),
      largestGap,
      atLeast39Apart: rows.filter((r) => Math.abs(r.shots[0] - r.shots[1]) >= 39).length,
      atLeast20Apart: rows.filter((r) => Math.abs(r.shots[0] - r.shots[1]) >= 20).length,
    };
  });
  const report = {
    date: l.date,
    playoffs,
    version: live.info.version,
    leagueSeed: 26,
    firstSeed: 360000,
    gamesPerOpponent: games,
    summary,
  };
  console.log(JSON.stringify(report));
  writeFileSync(
    playoffs ? "docs/validation/toronto-playoff-shots.json" : "docs/validation/toronto-shots.json",
    JSON.stringify(report, null, 2) + "\n",
  );
}
