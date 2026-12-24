import { newCareer } from "../src/renderer/career/standalone.mts";
import { defaultTactics } from "../src/renderer/sim/engine/contract.mts";
import { engineFor, engine as current } from "../src/renderer/sim/engine/registry.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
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

const pick = (id) =>
  id === "current"
    ? current()
    : (engineFor({ id: "blue-line-live", version: id }) ??
      engineFor({ id: "blue-line-preview", version: "1" }));
/** Game n of the lab. League games come from generated 32-club leagues, one league per 1,312 games. */
const leagues = new Map();
export function labGame(source, n) {
  if (source === "clubs") return setup(n);
  const seed = Math.floor(n / 1312) + 1;
  if (!leagues.has(seed))
    leagues.set(seed, createLeague({ ...defaultConfig(), seed: 5000 + seed }));
  const l = leagues.get(seed),
    s = setupFor(l, l.schedule[n % 1312]);
  s.rules.playoff = source === "playoffs";
  return s;
}
const sum = (list, k) => list.reduce((n, x) => n + (x[k] ?? 0), 0);
/** Problems no game may have, and the numbers worth comparing. */
export function measure(input, r) {
  const bad = [],
    say = (ok, what) => ok || bad.push(what);
  const scan = (v, at) => {
    if (typeof v === "number") say(Number.isFinite(v), "not a number: " + at);
    else if (v && typeof v === "object") for (const k in v) scan(v[k], at + "." + k);
  };
  scan(r.final, "final");
  say(r.score[0] !== r.score[1], "tie");
  const goals = r.events.filter((e) => e.type === "goal");
  const row = { finish: r.finish, minutes: r.final.t / 60 };
  const teams = r.final.teams;
  for (const i of [0, 1]) {
    const own = input.teams[i].players.map((p) => r.final.players[p.id]);
    const scored = r.score[i] - Number(r.finish === "SO" && r.score[i] > r.score[1 - i]);
    say(sum(own, "g") === scored, "goals differ from the score");
    say(goals.filter((e) => e.side === (i ? "away" : "home")).length === scored, "goal events");
    for (const [k, t] of [
      ["sog", "shots"],
      ["attempts", "attempts"],
      ["pim", "pim"],
      ["passesCompleted", "passesCompleted"],
      ["hits", "hits"],
      ["blocks", "blocks"],
      ["giveaways", "giveaways"],
      ["takeaways", "takeaways"],
      ["fow", "fow"],
    ])
      say(sum(own, k) === teams[i][t], k + " differ between players and team");
    say(
      sum(own, "a") ===
        goals
          .filter((e) => e.side === (i ? "away" : "home"))
          .reduce((n, e) => n + (e.assists?.length ?? 0), 0),
      "assists",
    );
  }
  for (const e of goals) {
    const names = [e.player, ...(e.assists ?? [])];
    say(new Set(names).size === names.length && names.length <= 3, "duplicate scoring credit");
  }
  for (const k of [
    "shots",
    "attempts",
    "xg",
    "hits",
    "blocks",
    "giveaways",
    "takeaways",
    "ppGoals",
    "ppChances",
    "pim",
    "passes",
    "passesCompleted",
    "entries",
    "entriesCarried",
  ])
    row[k] = sum(teams, k);
  const all = Object.values(r.final.players);
  row.goals = sum(all, "g");
  row.assists = sum(all, "a");
  row.faceoffs = teams[0].fow + teams[1].fow;
  const position = new Map(input.teams.flatMap((t) => t.players.map((p) => [p.id, p.position])));
  const draws = [...position].filter(([, p]) => p === "C").map(([id]) => r.final.players[id]);
  row.centreDraws = sum(draws, "fow") + sum(draws, "fol");
  row.dGoals = sum(
    [...position].filter(([, p]) => /D$/.test(p)).map(([id]) => r.final.players[id]),
    "g",
  );
  row.sa = sum(all, "sa");
  row.ga = sum(all, "ga");
  row.homeWin = Number(r.score[0] > r.score[1]);
  row.injuries = r.injuries.length;
  row.injuryDays = sum(r.injuries, "days");
  row.suspensions = r.suspensions?.length ?? 0;
  row.emptyNet = goals.filter((e) => !e.other).length;
  row.margin = Math.abs(r.score[0] - r.score[1]);
  const pens = r.events.filter((e) => e.type === "penalty");
  row.penalties = pens.length;
  row.majors = pens.filter((e) => e.minutes >= 5).length;
  row.topHits = Math.max(...all.map((p) => p.hits));
  row.topPoints = Math.max(...all.map((p) => p.g + p.a));
  for (const why of ["Offside", "Icing"])
    row[why.toLowerCase()] = r.events.filter(
      (e) => e.type === "stoppage" && e.text.startsWith(why),
    ).length;
  return {
    row,
    bad,
    kinds: pens.map((e) => r.final.infractions?.[e.id] ?? e.infraction ?? "Minor"),
    types: r.events
      .filter((e) => (e.type === "shot" || e.type === "goal") && e.xg !== undefined)
      .map((e) => e.shotType ?? "none"),
    toi: input.teams.flatMap((t) =>
      [...t.lines.forwards.map((l) => l[1]), ...t.lines.defence.map((l) => l[0])].map(
        (id) => r.final.players[id].toi / 60,
      ),
    ),
  };
}
async function run({ engine, source, start, end }) {
  const e = pick(engine);
  const out = { rows: [], failed: [], kinds: {}, types: {}, toi: Array(14).fill(0), ms: 0 };
  for (let n = start; n < end; n++) {
    const input = labGame(source, n);
    try {
      const at = performance.now();
      const r = await e.result(input);
      out.ms += performance.now() - at;
      const m = measure(input, r);
      if (m.bad.length) out.failed.push({ n, why: [...new Set(m.bad)] });
      out.rows.push({ n, ...m.row });
      for (const k of m.kinds) out.kinds[k] = (out.kinds[k] ?? 0) + 1;
      for (const k of m.types) out.types[k] = (out.types[k] ?? 0) + 1;
      m.toi.forEach((v, i) => (out.toi[i] += v));
    } catch (err) {
      out.failed.push({ n, why: [String(err?.stack ?? err).slice(0, 300)] });
    }
  }
  return out;
}
export function summary(parts) {
  const rows = parts.flatMap((p) => p.rows),
    n = rows.length || 1;
  const mean = (k) => rows.reduce((a, r) => a + r[k], 0) / n;
  const sd = (k) => Math.sqrt(rows.reduce((a, r) => a + (r[k] - mean(k)) ** 2, 0) / n);
  const share = (ok) => +((100 * rows.filter(ok).length) / n).toFixed(2);
  const add = (key) =>
    parts.reduce(
      (m, p) => (
        Object.entries(p[key]).forEach(([k, v]) => (m[k] = +((m[k] ?? 0) + v / n).toFixed(4))),
        m
      ),
      {},
    );
  const perGame = Object.fromEntries(
    Object.keys(rows[0] ?? {})
      .filter((k) => typeof rows[0][k] === "number" && k !== "n")
      .map((k) => [k, [+mean(k).toFixed(3), +sd(k).toFixed(2)]]),
  );
  return {
    games: rows.length,
    failed: parts.flatMap((p) => p.failed),
    finishPct: {
      REG: share((r) => r.finish === "REG"),
      OT: share((r) => r.finish === "OT"),
      SO: share((r) => r.finish === "SO"),
    },
    derived: {
      savePct: +(1 - mean("ga") / mean("sa")).toFixed(4),
      shootingPct: +(mean("goals") / mean("shots")).toFixed(4),
      goalsPerXg: +(mean("goals") / mean("xg")).toFixed(3),
      powerPlayPct: +((100 * mean("ppGoals")) / mean("ppChances")).toFixed(2),
      assistsPerGoal: +(mean("assists") / mean("goals")).toFixed(3),
      centreDrawPct: +((100 * mean("centreDraws")) / (2 * mean("faceoffs"))).toFixed(1),
      defenderGoalPct: +((100 * mean("dGoals")) / mean("goals")).toFixed(1),
      passPct: +((100 * mean("passesCompleted")) / mean("passes")).toFixed(1),
      homeWinPct: +(100 * mean("homeWin")).toFixed(1),
      oneGoalPct: share((r) => r.margin === 1),
    },
    perGameBothClubs: perGame,
    infractions: add("kinds"),
    shotTypes: add("types"),
    iceTime: {
      forwardLines: [0, 1, 2, 3].map(
        (i) => +(parts.reduce((a, p) => a + p.toi[i] + p.toi[i + 7], 0) / n / 2).toFixed(1),
      ),
      pairs: [4, 5, 6].map(
        (i) => +(parts.reduce((a, p) => a + p.toi[i] + p.toi[i + 7], 0) / n / 2).toFixed(1),
      ),
    },
    msPerGame: +(parts.reduce((a, p) => a + p.ms, 0) / n).toFixed(1),
  };
}
if (workerData?.simlab) parentPort.postMessage(await run(workerData));
else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // node scripts/simlab.mjs [games] [workers] [--engine=0.2.0|preview] [--source=league|clubs|playoffs] [--from=n] [--out=file]
  const [games = 100, threads] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const flag = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d;
  const n = Number(games),
    from = Number(flag("from", 1)),
    count = Math.min(n, Number(threads ?? Math.min(8, availableParallelism())));
  if (![n, count].every((v) => Number.isSafeInteger(v) && v >= 1) || count > 16)
    throw Error("Use a positive game count and 1 to 16 workers");
  const engine = flag("engine", "current"),
    source = flag("source", "league");
  const start = performance.now();
  const parts = await Promise.all(
    Array.from(
      { length: count },
      (_, i) =>
        new Promise((done, fail) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: {
              simlab: true,
              engine,
              source,
              start: from + Math.floor((i * n) / count),
              end: from + Math.floor(((i + 1) * n) / count),
            },
          });
          w.once("message", done);
          w.once("error", fail);
          w.once("exit", (code) => code && fail(Error("SimLab worker stopped")));
        }),
    ),
  );
  const { id, version } = pick(engine).info;
  const result = {
    engine: id + " " + version,
    source,
    range: [from, from + n - 1],
    workers: count,
    seconds: +((performance.now() - start) / 1000).toFixed(1),
    ...summary(parts),
  };
  const text = JSON.stringify({ ...result, failed: result.failed.slice(0, 50) }, null, 1).replace(
    /\[\s+([-\d.]+),\s+([-\d.]+)\s+\]/g,
    "[$1, $2]",
  );
  if (flag("out")) {
    mkdirSync(dirname(flag("out")), { recursive: true });
    writeFileSync(flag("out"), text + "\n");
  }
  console.log(text);
  if (result.failed.length) process.exitCode = 1;
}
