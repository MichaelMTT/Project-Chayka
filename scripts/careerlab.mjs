// Plays whole careers without a user and checks them after every season.
// node scripts/careerlab.mjs [careers] [seasons] [--clubs=8] [--games=28] [--from=1] [--workers=11] [--out=file]
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { engine as current } from "../src/renderer/sim/engine/registry.mts";

const engine = current();
if (!isMainThread) {
  parentPort.on("message", async ({ id, setup }) => {
    try {
      const r = await engine.result(setup);
      // The franchise only reads these events.
      r.events = r.events.filter((e) => ["goal", "goalie-change"].includes(e.type));
      parentPort.postMessage({ id, r });
    } catch (e) {
      parentPort.postMessage({ id, error: String(e.stack), seed: setup.seed });
    }
  });
} else {
  const f = "../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "cohorts",
        "create",
        "lines",
        "market",
        "records",
        "scouting",
        "season",
        "storage",
      ].map((n) => import(f + n + ".mts")),
    )),
  );
  const flag = (n, d) =>
    process.argv
      .find((a) => a.startsWith(`--${n}=`))
      ?.split("=")
      .slice(1)
      .join("=") ?? d;
  const [careers = 4, seasons = 2] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"))
    .map(Number);
  const waiting = new Map(),
    queue = [];
  let serial = 0,
    games = 0;
  const pool = Array.from({ length: +flag("workers", 11) }, () => {
    const w = new Worker(new URL(import.meta.url));
    w.idle = true;
    w.on("message", ({ id, r, error, seed }) => {
      const [ok, no] = waiting.get(id);
      waiting.delete(id);
      w.idle = true;
      pump();
      if (error) no(Error(`seed ${seed}: ${error}`));
      else ok(r);
    });
    return w;
  });
  function pump() {
    for (const w of pool)
      if (w.idle && queue.length) {
        w.idle = false;
        w.postMessage(queue.shift());
      }
  }
  const pooled = {
    ...engine,
    info: engine.info,
    result: (setup) =>
      new Promise((ok, no) => {
        games++;
        waiting.set(++serial, [ok, no]);
        queue.push({ id: serial, setup });
        pump();
      }),
  };
  const mean = (a) => a.reduce((n, v) => n + v, 0) / Math.max(1, a.length);
  /** Players who can play and cannot, by position group */
  const groups = (l, id) =>
    ["G", "D", "C", "W"]
      .map((g) => {
        const own = x.roster(l, id).filter((p) => x.group(p.position) === g);
        return `${g} ${own.filter((p) => x.available(l, p)).length}/${own.length}`;
      })
      .join(", ") +
    `, minors ${x.roster(l, id, "minors").length}, free ${Object.values(l.players).filter((p) => p.status === "free").length}`;
  const out = [];
  async function career(seed) {
    let l = x.createLeague({
      ...x.defaultConfig(),
      clubs: +flag("clubs", 8),
      playoffClubs: +flag("clubs", 8) / 2,
      games: +flag("games", 28),
      seed,
    });
    l = x.openCohorts(l);
    const rows = [];
    for (let s = 0; s < seasons; s++) {
      const year = l.season,
        bad = [],
        seen = [],
        over = [],
        moves = new Map();
      let checked = 0;
      function opening(day) {
        if (
          !day.config.nhlRules ||
          day.phase !== "Regular season" ||
          day.date !== x.seasonDates(day.season).open
        )
          return;
        for (const c of day.clubs) {
          if (c.id === day.user) continue;
          checked++;
          const cap = x.payroll(day, c.id);
          if (cap.count > day.config.roster || cap.space < 0 || cap.floorShortfall > 0)
            bad.push(
              `${c.id} on opening night ${day.date}: ${cap.count} players, ${cap.space} space, ${cap.floorShortfall} below floor`,
            );
        }
      }
      opening(l);
      for (let i = 0; i < 400 && l.season === year; i++) {
        // Never step over the first day of the playoffs, when the season's statistics are checked.
        const last = l.schedule.reduce((d, g) => (!g.series && g.date > d ? g.date : d), "");
        const step =
          l.phase === "Free agency"
            ? "week"
            : l.phase === "Regular season" && x.addDays(l.date, 30) >= last
              ? "phase"
              : "month";
        l = (await x.advance(l, pooled, step, opening)).league;

        if (l.phase === "Regular season" || l.phase === "Playoffs")
          for (const c of l.clubs) {
            const { space } = x.payroll(l, c.id);
            if (c.id !== l.user && space < 0) over.push(Math.round(-space / 1000));
          }
        if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
        else if (x.blocker(l)) l = x.assistantRoster(l);
        // The career keeps only the latest moves, so count them as they come.
        for (const m of l.moves)
          if (m.date >= year + "-10-01") moves.set(m.date + m.kind + m.text, m.kind);
        if (l.phase === "Playoffs" && !seen.length) {
          const table = x.standings(l);
          const done = l.schedule.filter((g) => g.result && !g.series);
          const lines = Object.values(l.stats);
          const sum = (k) => lines.reduce((n, q) => n + (q[k] ?? 0), 0);
          const skaters = Object.entries(l.stats)
            .filter(([id]) => l.players[id]?.position !== "G")
            .map((q) => q[1]);
          if (table.some((r) => r.gp !== l.config.games)) bad.push("uneven games");
          if (
            lines.some((q) =>
              Object.values(q).some((v) => typeof v === "number" && !Number.isFinite(v)),
            )
          )
            bad.push("not a number");
          if (sum("g") !== done.reduce((n, g) => n + g.result.goals.length, 0))
            bad.push("goals differ");
          if (sum("a") > 2 * sum("g")) bad.push("too many assists");
          if (sum("w") !== done.length) bad.push("wins differ");
          const per = 82 / l.config.games;
          seen.push({
            goals: +mean(done.map((g) => g.result.score[0] + g.result.score[1])).toFixed(2),
            shots: +mean(done.map((g) => g.result.shots[0] + g.result.shots[1])).toFixed(1),
            topPoints: Math.round(Math.max(...skaters.map((q) => q.g + q.a)) * per),
            topGoals: Math.round(Math.max(...skaters.map((q) => q.g)) * per),
            bestPts: Math.round(table[0].pts * per),
            worstPts: Math.round(table.at(-1).pts * per),
          });
        }
      }
      if (l.config.nhlRules && checked !== l.clubs.length - 1)
        bad.push("opening roster check missing or repeated");
      if (!seen.length) bad.push("the season's statistics were not checked");
      if (l.season === year)
        bad.push(
          `season did not end: ${l.phase} ${l.date}. ${x.blocker(l)?.text} ${groups(l, l.user)}`,
        );
      for (const c of l.clubs) {
        if (c.id === l.user) continue;
        const cap = x.payroll(l, c.id);
        if (cap.space < 0) {
          const { used, active, dead, retained, minors, relief } = cap;
          bad.push(
            `${c.id} over the cap by ${-cap.space}: ` +
              JSON.stringify({ used, active, dead, retained, minors, relief }),
          );
        }
        if (x.spare(l, c.id)) bad.push(c.id + " over the roster limit");
        if (!x.repairLines(l, c).lines) bad.push(c.id + " cannot dress");
      }
      try {
        x.checkLeague(JSON.parse(JSON.stringify(l)));
      } catch (e) {
        bad.push(e.message);
      }
      if (Object.values(l.players).some((p) => p.status === "rights" && x.ageOf(l, p) >= 23))
        bad.push("rights never settled");
      if (l.picks.some((k) => !k.owner)) bad.push("lost pick");
      const n = (kind) => [...moves.values()].filter((k) => k === kind).length;
      const active = Object.values(l.players).filter((p) => p.status === "club");
      rows.push({
        seed,
        year,
        ...seen[0],
        overall: +mean(active.map(x.overall)).toFixed(1),
        age: +mean(active.map((p) => x.ageOf(l, p))).toFixed(1),
        payroll: +mean(l.clubs.map((c) => x.payroll(l, c.id).used / l.config.cap)).toFixed(3),
        players: Object.keys(l.players).length,
        saveMB: +(JSON.stringify(l).length / 1e6).toFixed(2),
        arbitration: n("Arbitration"),
        offerSheets: n("Offer sheet"),
        suspensions: n("Suspension"),
        // Clubs over the cap at each month's check during play, in thousands
        overInSeason: over,
        openingChecks: checked,
        bad,
      });
      console.log(JSON.stringify(rows.at(-1)));
    }
    out.push(...rows);
  }
  const t0 = performance.now(),
    from = +flag("from", 1);
  const failed = [];
  await Promise.all(
    Array.from({ length: careers }, (_, i) =>
      career(from + i).catch((e) => {
        failed.push({ seed: from + i, error: String(e.stack) });
        console.log("FAILED", from + i, e.stack);
      }),
    ),
  );
  for (const w of pool) w.terminate();
  const doc = {
    engine: engine.info.id + " " + engine.info.version,
    careers,
    seasons,
    seeds: [from, from + careers - 1],
    clubs: +flag("clubs", 8),
    games: +flag("games", 28),
    gamesPlayed: games,
    seconds: Math.round((performance.now() - t0) / 1000),
    failed,
    problems: out.filter((r) => r.bad.length).length,
    rows: out,
  };
  if (flag("out")) {
    mkdirSync(dirname(flag("out")), { recursive: true });
    writeFileSync(flag("out"), JSON.stringify(doc, null, 1) + "\n");
  }
  console.log(
    `${games} games, ${doc.seconds}s, ${failed.length} failed, ${doc.problems} seasons with problems`,
  );
}
