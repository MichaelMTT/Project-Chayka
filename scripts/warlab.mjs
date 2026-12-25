// Checks the goals-above-replacement model (docs/PLAYER_VALUATION.md) against simulated hockey.
// node scripts/warlab.mjs [--seed=1] [--clubs=16] [--pairs=1200] [--swaps=F,D,G] [--workers=8] [--out=file]
//   sums        do player values add up to each club's goal difference
//   stability   does a player's first half predict the second half
//   forecast    does club value from one half predict the club's results in the other
//   swaps       replace a club's best skaters, or its goalie, with replacement players in the same
//               games, and compare the lost goals with what the model says they were worth
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { writeFileSync } from "node:fs";
import { engine as current } from "../src/renderer/sim/engine/registry.mts";

const engine = current();
if (!isMainThread) {
  parentPort.on("message", async ({ id, setup }) => {
    try {
      const r = await engine.result(setup);
      r.events = r.events.filter((e) => ["goal", "goalie-change"].includes(e.type));
      parentPort.postMessage({ id, r });
    } catch (e) {
      parentPort.postMessage({ id, error: String(e.stack) });
    }
  });
} else {
  const flag = (n, d) =>
    process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
  const f = "../src/renderer/sim/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "season", "lines", "records"]
        .map((n) => `${f}franchise/${n}.mts`)
        .concat(`${f}analytics/value.mts`)
        .map((p) => import(p)),
    )),
  );
  const waiting = new Map(),
    queue = [];
  let serial = 0;
  const pool = Array.from({ length: +flag("workers", 8) }, () => {
    const w = new Worker(new URL(import.meta.url));
    w.idle = true;
    w.on("message", ({ id, r, error }) => {
      const [ok, no] = waiting.get(id);
      waiting.delete(id);
      w.idle = true;
      pump();
      if (error) no(Error(error));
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
  const result = (setup) =>
    new Promise((ok, no) => {
      waiting.set(++serial, [ok, no]);
      queue.push({ id: serial, setup });
      pump();
    });
  const pooled = { ...engine, info: engine.info, result };
  const mean = (a) => a.reduce((n, v) => n + v, 0) / Math.max(1, a.length);
  const line = (pairs) => {
    const mx = mean(pairs.map((p) => p[0])),
      my = mean(pairs.map((p) => p[1]));
    let sxy = 0,
      sxx = 0,
      syy = 0;
    for (const [a, b] of pairs) {
      sxy += (a - mx) * (b - my);
      sxx += (a - mx) ** 2;
      syy += (b - my) ** 2;
    }
    return {
      r: +(sxy / Math.sqrt(sxx * syy)).toFixed(3),
      slope: +(sxy / sxx).toFixed(3),
      n: pairs.length,
    };
  };
  let l = x.createLeague({
    ...x.defaultConfig(),
    clubs: +flag("clubs", 16),
    playoffClubs: 8,
    seed: +flag("seed", 1),
  });
  const start = structuredClone(l);
  const move = async (t) => {
    l = (await x.advance(l, pooled, t)).league;
    if (x.blocker(l)) {
      l = x.assistantRoster(l);
      x.fitCap(l, l.user, (p) => x.waive(l, p));
    }
  };
  while (l.date < `${l.season + 1}-01-08`) await move("week");
  const half = structuredClone(l);
  while (l.phase === "Regular season") await move("week");
  // Second half on its own: the season's totals minus the first half's.
  const rest = {};
  for (const [id, s] of Object.entries(l.stats)) {
    const h = half.stats[id];
    rest[id] = Object.fromEntries(
      Object.entries(s).map(([k, v]) => [
        k,
        typeof v === "number" && k !== "season" ? v - (h?.[k] ?? 0) : v,
      ]),
    );
  }
  const full = x.valuesOf(l.players, l.stats),
    one = x.valuesOf(half.players, half.stats),
    two = x.valuesOf(l.players, rest);
  const table = x.standings(l),
    early = new Map(x.standings(half).map((r) => [r.clubId, r]));
  const clubSum = (v, stats, key = (q) => q.gar - q.time) =>
    new Map(
      l.clubs.map((c) => [
        c.id,
        [...v.values.values()]
          .filter((q) => stats[q.id].clubId === c.id)
          .reduce((n, q) => n + key(q), 0),
      ]),
    );
  const all = clubSum(full, l.stats),
    first = clubSum(one, half.stats);
  const kinds = (test) => [...full.values.values()].filter(test);
  const pairs = (kind, get, least) =>
    line(
      [...one.values.values()]
        .filter((q) => q.kind === kind && half.stats[q.id].toi > least && rest[q.id]?.toi > least)
        .map((q) => [get(q), get(two.values.get(q.id))]),
    );
  const top = (kind, n) =>
    kinds((q) => q.kind === kind)
      .sort((a, b) => b.war - a.war)
      .slice(0, n);
  const out = {
    engine: engine.info.id + " " + engine.info.version,
    model: x.model.version,
    seed: +flag("seed", 1),
    clubs: l.clubs.length,
    goalsPerWin: +full.perWin.toFixed(2),
    sums: line(table.map((r) => [all.get(r.clubId), r.gf - r.ga])),
    pointsFromValue: line(table.map((r) => [all.get(r.clubId), r.pts])),
    stability: {
      forwards: pairs("F", (q) => q.rate, 15000),
      forwardsGar: pairs("F", (q) => q.gar, 15000),
      defenders: pairs("D", (q) => q.rate, 15000),
      goalies: pairs("G", (q) => q.rate, 30000),
    },
    forecast: {
      value: line(
        table.map((r) => [
          first.get(r.clubId),
          r.gf - r.ga - early.get(r.clubId).gf + early.get(r.clubId).ga,
        ]),
      ),
      goalDifference: line(
        table.map((r) => {
          const e = early.get(r.clubId);
          return [e.gf - e.ga, r.gf - r.ga - e.gf + e.ga];
        }),
      ),
    },
    overall: Object.fromEntries(
      ["F", "D", "G"].map((k) => [
        k,
        line(
          kinds((q) => q.kind === k && l.stats[q.id].gp >= 25).map((q) => [
            x.overall(l.players[q.id]),
            q.war,
          ]),
        ),
      ]),
    ),
    best: Object.fromEntries(
      ["F", "D", "G"].map((k) => [
        k,
        top(k, 5).map(
          (q) =>
            `${x.overall(l.players[q.id])}: ${q.war.toFixed(1)} WAR ± ${(q.error / full.perWin).toFixed(1)}`,
        ),
      ]),
    ),
    leagueWar: +[...full.values.values()].reduce((n, q) => n + q.war, 0).toFixed(1),
  };
  // Swaps, with opening-night rosters so nobody is hurt.
  const spare = (kind) => {
    // The typical recall: the best affiliate player at the position on the median club.
    const best = start.clubs
      .map(
        (c) =>
          x
            .roster(start, c.id, "minors")
            .filter((p) => x.kindOf(p) === kind)
            .sort((a, b) => x.overall(b) - x.overall(a))[0],
      )
      .filter(Boolean)
      .sort((a, b) => x.overall(b) - x.overall(a));
    return best[best.length >> 1];
  };
  const games = +flag("pairs", 1200);
  const swap = async (name, choose, kind) => {
    const jobs = [];
    let worth = 0,
      above = 0;
    const rated = [];
    const clubs = [...start.clubs].sort((a, b) => all.get(b.id) - all.get(a.id)).slice(0, 8);
    for (const c of clubs) {
      const ids = choose(c.id);
      worth +=
        ids.reduce((n, id) => {
          const q = full.values.get(id);
          return n + q.gar / l.stats[id].gp;
        }, 0) / clubs.length;
      // The same without the replacement baseline, to see what the baseline should be.
      above +=
        ids.reduce((n, id) => {
          const q = full.values.get(id);
          return n + (q.gar - q.time) / l.stats[id].gp;
        }, 0) / clubs.length;
      rated.push(...ids.map((id) => x.overall(start.players[id])));
      const own = x.sheetFor(start, c);
      if (kind === "G" && own.lines.goalies[0] !== ids[0]) own.lines.goalies.reverse();
      const less = structuredClone(own);
      for (const p of less.players)
        if (ids.includes(p.id)) {
          const r = spare(x.kindOf(start.players[p.id]));
          p.ratings = { ...r.ratings };
          delete p.abilities;
          if (r.abilities?.length) p.abilities = structuredClone(r.abilities);
        }
      for (let i = 0; i < games / clubs.length; i++) {
        const foe = start.clubs.filter((o) => o.id !== c.id)[i % (start.clubs.length - 1)];
        const g = start.schedule[0],
          s = x.setupFor(start, { ...g, home: c.id, away: foe.id });
        for (const sheet of [own, less]) {
          const setup = {
            ...s,
            matchId: `${name}-${c.id}-${i}`,
            seed: 9000 + i,
            teams: [sheet, s.teams[1]],
          };
          jobs.push(
            result(setup).then((r) => ({ less: sheet === less, d: r.score[0] - r.score[1] })),
          );
        }
      }
    }
    const done = await Promise.all(jobs);
    const [a, b] = [false, true].map((v) => done.filter((d) => d.less === v).map((d) => d.d));
    const sd = (v) => Math.sqrt(mean(v.map((n) => (n - mean(v)) ** 2)));
    return {
      overall: Math.round(mean(rated)),
      replacedBy: x.overall(spare(kind)),
      modelGoalsPerGame: +worth.toFixed(3),
      modelAboveAverage: +above.toFixed(3),
      lostGoalsPerGame: +(mean(a) - mean(b)).toFixed(3),
      standardError: +Math.sqrt((sd(a) ** 2 + sd(b) ** 2) / a.length).toFixed(3),
      games: done.length,
    };
  };
  const bestOf = (club, kind, n) =>
    x
      .sheetFor(start, x.clubOf(start, club))
      .players.map((p) => full.values.get(p.id))
      .filter((q) => q && q.kind === kind && l.stats[q.id].gp >= 25)
      .sort((a, b) => b.gar / l.stats[b.id].gp - a.gar / l.stats[a.id].gp)
      .slice(0, n)
      .map((q) => q.id);
  const only = flag("swaps", "F,D,G").split(",");
  out.swaps = {};
  for (const [name, kind, n] of [
    ["threeForwards", "F", 3],
    ["twoDefenders", "D", 2],
    ["goalie", "G", 1],
  ])
    if (only.includes(kind)) out.swaps[name] = await swap(name, (c) => bestOf(c, kind, n), kind);
  out.seconds = Math.round(process.uptime());
  console.log(JSON.stringify(out, null, 1));
  if (flag("out")) writeFileSync(flag("out"), JSON.stringify(out, null, 1) + "\n");
  process.exit(0);
}
