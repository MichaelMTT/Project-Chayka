// Plays careers for many seasons on a score-only stand-in and measures how the clubs run by the
// computer behave: contracts, retirements, draft classes, trades and balance.
// node scripts/leaguelab.mjs [careers] [seasons] [--from=1] [--out=file] [--engine=live]
import { fork } from "node:child_process";
import { availableParallelism } from "node:os";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const f = "../src/renderer/sim/";
const flag = (n, d) => {
  const at = process.argv.find((a) => a.startsWith(`--${n}=`));
  return at ? at.slice(n.length + 3) : d;
};
const mean = (a) => a.reduce((n, v) => n + v, 0) / Math.max(1, a.length);
const sd = (a) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
};
const quantile = (a, q) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
const share = (a, test) => a.filter(test).length / Math.max(1, a.length);
const round = (v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v);

async function career(seed, seasons, send) {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "lines",
        "market",
        "records",
        "scouting",
        "season",
        "storage",
        "abilities",
        "morale",
      ].map((n) => import(f + "franchise/" + n + ".mts")),
    )),
  );
  const engine = {
    quick: async () => (await import("./quick.mjs")).quickEngine,
    live: async () => (await import(f + "engine/liveEngine.mts")).liveEngine,
  }[flag("engine", "quick")];
  const games = await engine();
  let l = x.createLeague({
    ...x.defaultConfig(),
    games: +flag("games", 82),
    seed,
  });
  let requests = 0;
  const drafted = new Map(),
    asked = new Set(),
    clubsOf = new Map();
  let lastPoints = null;
  // Where players rated 90 or more come from: the league a career starts with, or a draft class.
  const started = new Set(
      Object.values(l.players)
        .filter((p) => p.status !== "pool")
        .map((p) => p.id),
    ),
    classOf = new Map(),
    ever90 = new Set();
  const first = l.season;
  let had90 = null;
  for (let s = 0; s < seasons; s++) {
    requests = 0;
    const year = l.season,
      moves = new Map(),
      before = new Map(
        Object.values(l.players).map((p) => [
          p.id,
          { age: x.ageOf(l, p), o: x.overall(p), nhl: p.career.length, status: p.status },
        ]),
      );
    const cls = x.prospects(l);
    for (const p of cls) if (!classOf.has(p.id)) classOf.set(p.id, year);
    const theirs = l.clubs.filter((c) => c.id !== l.user);
    // Average overall of each unit as the clubs would dress it
    const sheets = l.clubs.map((c) => x.repairLines(l, c).lines).filter(Boolean);
    const unit = (kind, i) =>
      mean(sheets.flatMap((q) => [q[kind][i]].flat().map((id) => x.overall(l.players[id]))));
    const now90 = Object.values(l.players).filter(
      (p) => p.status !== "retired" && p.status !== "pool" && x.overall(p) >= 90,
    );
    const ids90 = new Set(now90.map((p) => p.id));
    const lost = had90 ? [...had90].filter((id) => !ids90.has(id)) : [];
    const gone90 = lost.filter((id) => !l.players[id] || l.players[id].status === "retired");
    now90.forEach((p) => ever90.add(p.id));
    const active = Object.values(l.players).filter((p) => p.status === "club");
    const caps = theirs.map((c) => x.payroll(l, c.id));
    const ages = active.map((p) => x.ageOf(l, p)),
      ovr = active.map(x.overall);
    const free = Object.values(l.players).filter((p) => p.status === "free");
    const paid = (a, b) =>
      mean(
        active
          .filter((p) => x.overall(p) >= a && x.overall(p) <= b && !p.contract.entry)
          .map((p) => (x.hit(p) / l.config.cap) * 100),
      );
    const stars = active.filter((p) => x.overall(p) >= 85);
    const elite = stars.filter((p) => x.overall(p) >= 88 && p.clubId !== l.user);
    const row = {
      seed,
      year,
      cap: l.config.cap / 1e6,
      overall: mean(ovr),
      overallSd: sd(ovr),
      p10: quantile(ovr, 0.1),
      p50: quantile(ovr, 0.5),
      p90: quantile(ovr, 0.9),
      smallestClub: Math.min(...theirs.map((c) => x.roster(l, c.id).length)),
      clubSpread: sd(
        theirs.map((c) =>
          mean(
            x
              .roster(l, c.id)
              .map(x.overall)
              .sort((a, b) => b - a)
              .slice(0, 20),
          ),
        ),
      ),
      gifted: share(active, (p) => p.abilities?.length),
      gifted78: share(
        active.filter((p) => x.overall(p) === 78),
        (p) => p.abilities?.length,
      ),
      gifts85: mean(stars.map((p) => p.abilities?.length ?? 0)),
      gold: active.filter((p) => p.abilities?.some((a) => a.tier === 3)).length,
      morale: mean(active.map(x.moraleOf)),
      moraleSd: sd(active.map(x.moraleOf)),
      unhappy: share(active, (p) => x.moraleOf(p) < 45),
      atHome: share(
        active.filter((p) => p.home),
        (p) => p.home === p.clubId,
      ),
      line1: unit("forwards", 0),
      line2: unit("forwards", 1),
      line3: unit("forwards", 2),
      line4: unit("forwards", 3),
      pair1: unit("defence", 0),
      pair2: unit("defence", 1),
      pair3: unit("defence", 2),
      starter: unit("goalies", 0),
      backup: unit("goalies", 1),
      stars90: ovr.filter((o) => o >= 90).length,
      // The same players by origin, how many arrived and left since last year, and their age
      start90: now90.filter((p) => started.has(p.id)).length,
      draft90: now90.filter((p) => !started.has(p.id)).length,
      age90: mean(now90.map((p) => x.ageOf(l, p))),
      ...(had90 && {
        new90: now90.filter((p) => !had90.has(p.id)).length,
        fell90: lost.length - gone90.length,
        retired90: gone90.length,
      }),
      // Players of the class drafted ten years ago who were ever seen at 90
      ...(year - 10 >= first && {
        made90: [...ever90].filter((id) => classOf.get(id) === year - 10).length,
      }),
      class90: cls.filter((p) => p.potential >= 90).length,
      stars85: ovr.filter((o) => o >= 85).length,
      best: Math.max(...ovr),
      goalie: mean(active.filter((p) => p.position === "G").map(x.overall)),
      centre: mean(active.filter((p) => p.position === "C").map(x.overall)),
      wing: mean(active.filter((p) => ["LW", "RW"].includes(p.position)).map(x.overall)),
      defence: mean(active.filter((p) => ["LD", "RD"].includes(p.position)).map(x.overall)),
      age: mean(ages),
      under22: share(ages, (a) => a < 22),
      over34: share(ages, (a) => a > 34),
      oldest: Math.max(...ages),
      payroll: mean(caps.map((c) => c.used / l.config.cap)),
      underFloor: caps.filter((c) => c.used < l.config.floor).length,
      dead: mean(caps.map((c) => c.dead / l.config.cap)),
      pay90: paid(90, 99),
      pay85: paid(85, 89),
      pay80: paid(80, 84),
      pay75: paid(75, 79),
      years: mean(active.map((p) => p.contract.years)),
      longDeals: share(active, (p) => p.contract.years >= 6),
      noTrade: share(active, (p) => !!p.contract.clause),
      fromRound1: share(active, (p) => p.drafted?.round === 1),
      fromRound2: share(active, (p) => p.drafted?.round === 2),
      fromLater: share(active, (p) => p.drafted?.round > 2),
      largestClub: Math.max(
        ...l.clubs.map((c) => Object.values(l.players).filter((p) => p.clubId === c.id).length),
      ),
      bestFree: Math.max(0, ...free.map(x.overall)),
      free80: free.filter((p) => x.overall(p) >= 80).length,
      free: free.length,
      players: Object.values(l.players).filter((p) => p.status !== "retired").length,
      minors: mean(theirs.map((c) => x.roster(l, c.id, "minors").length)),
      classTop: Math.max(...cls.map((p) => p.potential)),
      class85: cls.filter((p) => p.potential >= 85).length,
      moved85: share(
        stars.filter((p) => clubsOf.has(p.id)),
        (p) => clubsOf.get(p.id) !== p.clubId,
      ),
    };
    had90 = ids90;
    clubsOf.clear();
    for (const p of Object.values(l.players)) if (p.clubId) clubsOf.set(p.id, p.clubId);
    // What became of earlier picks, looked at four seasons after the draft
    const old = [...drafted.values()].filter((d) => d.year === year - 4);
    const now = old.map((d) => ({ ...d, p: l.players[d.id] }));
    const plays = (d) => d.p?.status === "club";
    if (old.length)
      Object.assign(row, {
        r1plays: share(
          now.filter((d) => d.round === 1),
          plays,
        ),
        top5: mean(now.filter((d) => d.overall <= 5 && d.p).map((d) => x.overall(d.p))),
        r2plays: share(
          now.filter((d) => d.round === 2),
          plays,
        ),
        r3to7plays: share(
          now.filter((d) => d.round > 2),
          plays,
        ),
        late80: now.filter((d) => d.round > 2 && d.p && x.overall(d.p) >= 80).length,
      });
    for (let i = 0; i < 500 && l.season === year; i++) {
      // Affiliate games take a third of the time and only move growth a little.
      if (flag("affiliates", "no") === "no") l.affiliate.schedule = [];
      const step = l.phase === "Free agency" ? "week" : "month";
      l = (await x.advance(l, games, step)).league;
      for (const p of Object.values(l.players))
        if (p.request && !asked.has(p.id + p.request.date)) {
          asked.add(p.id + p.request.date);
          requests++;
        }
      for (const m of l.moves)
        if (m.date >= year + "-10-01") moves.set(m.date + m.kind + m.text, m);
      if (l.phase === "Playoffs" && !row.points)
        row.points = x.standings(l).map((r) => [r.clubId, r.pts]);
      if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
      else if (x.blocker(l)) {
        l = x.assistantRoster(l);
        x.fitCap(l, l.user, (p) => x.waive(l, p));
      }
      for (const p of Object.values(l.players))
        if (p.drafted?.year === year + 1 && !drafted.has(p.id))
          drafted.set(p.id, { id: p.id, ...p.drafted, year });
    }
    if (l.season === year)
      throw Error(`Season ${year} did not end: ${l.date} ${x.blocker(l)?.text}`);
    const gone = [...before].filter(
      ([id, b]) =>
        b.status !== "retired" &&
        b.status !== "pool" &&
        (!l.players[id] || l.players[id].status === "retired"),
    );
    const vets = gone.filter(([, b]) => b.nhl);
    const count = (kind) => [...moves.values()].filter((m) => m.kind === kind).length;
    const h = l.history[0];
    const points = new Map(h.standings.map((r) => [r.clubId, r.pts]));
    const both = lastPoints ? [...points].map(([id, p]) => [p, lastPoints.get(id)]) : null;
    const [a, b] = both ? [both.map((q) => q[0]), both.map((q) => q[1])] : [];
    delete row.points;
    const kept = [...before].filter(([id]) => l.players[id] && l.players[id].status !== "pool");
    const change = (lo, hi) =>
      mean(
        kept
          .filter(([, q]) => q.age >= lo && q.age <= hi && q.status === "club")
          .map(([id, q]) => x.overall(l.players[id]) - q.o),
      );
    const returning = elite.filter((p) => l.players[p.id]?.status === "club");
    const moved = returning.filter((p) => l.players[p.id].clubId !== p.clubId);
    Object.assign(row, {
      elite88: elite.length,
      returning88: returning.length,
      changed88: moved.length,
      moved88: moved.length / Math.max(1, returning.length),
      traded88: moved.filter((p) =>
        [...moves.values()].some((m) => m.kind === "Trade" && m.text.includes(p.name)),
      ).length,
      retired: gone.length,
      retiredVets: vets.length,
      retiredAge: mean(vets.map(([, q]) => q.age)),
      retiredBest: Math.max(0, ...gone.map(([, q]) => q.o)),
      grow20: change(18, 21),
      grow24: change(22, 25),
      grow28: change(26, 30),
      grow33: change(31, 34),
      grow37: change(35, 45),
      requests,
      trades: count("Trade"),
      signings: count("Signing"),
      extensions: count("Extension"),
      buyouts: count("Buyout"),
      waivers: count("Waiver claim") + count("Waivers"),
      offerSheets: count("Offer sheet"),
      arbitration: count("Arbitration"),
      champion: h.champion,
      pointsSd: sd([...points.values()]),
      top: Math.max(...points.values()),
      bottom: Math.min(...points.values()),
      yearToYear: a
        ? mean(a.map((v, i) => (v - mean(a)) * (b[i] - mean(b)))) / (sd(a) * sd(b))
        : undefined,
      topScorer: parseInt(h.awards.find((q) => q.name === "Scoring champion").value),
      topGoals: parseInt(h.awards.find((q) => q.name === "Top goal scorer").value),
    });
    lastPoints = points;
    await send(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, round(v)])));
    if (process.uptime() > +flag("limit", 60)) break;
  }
  x.checkLeague(JSON.parse(JSON.stringify(l)));
}

if (process.send) {
  process.on("message", async ({ seed, seasons }) => {
    try {
      await career(seed, seasons, (row) => new Promise((done) => process.send({ row }, done)));
      process.exit();
    } catch (e) {
      process.send({ error: `seed ${seed}: ${e.stack}` }, () => process.exit(1));
    }
  });
} else {
  const [careers = 6, seasons = 10] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"))
    .map(Number);
  const seeds = Array.from({ length: careers }, (_, i) => +flag("from", 1) + i),
    all = [],
    errors = [],
    started = Date.now();
  const one = async () => {
    for (let seed = seeds.shift(); seed !== undefined; seed = seeds.shift())
      await new Promise((done) => {
        const child = fork(fileURLToPath(import.meta.url), process.argv.slice(2));
        child.on("message", (m) => (m.row ? all.push(m.row) : errors.push(m.error)));
        child.on("exit", done);
        child.send({ seed, seasons });
      });
  };
  await Promise.all(Array.from({ length: Math.min(careers, availableParallelism() - 2, 10) }, one));
  const years = [...new Set(all.map((r) => r.year))].sort();
  const keys = [...new Set(all.flatMap(Object.keys))].filter(
    (k) => !["seed", "year", "champion"].includes(k),
  );
  const at = (k, y) => {
    const v = all.filter((r) => r.year === y && Number.isFinite(r[k])).map((r) => r[k]);
    return v.length ? round(mean(v)) : null;
  };
  const table = Object.fromEntries(keys.map((k) => [k, years.map((y) => at(k, y))]));
  const show = years.filter(
    (_, i) => i % Math.ceil(years.length / 8) === 0 || i === years.length - 1,
  );
  console.log("".padEnd(13), ...show.map((y) => String(y).padStart(8)));
  for (const k of keys)
    console.log(k.padEnd(13), ...show.map((y) => String(at(k, y) ?? "").padStart(8)));
  const titles = {};
  for (const r of all) (titles[r.seed] ??= []).push(r.champion);
  console.log(
    "different champions",
    mean(Object.values(titles).map((t) => new Set(t).size)),
    "of",
    seasons,
  );
  for (const e of errors) console.log("FAILED", e);
  console.log(Math.round((Date.now() - started) / 1000) + "s");
  const out = flag("out");
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(
      out,
      JSON.stringify(
        {
          careers,
          seasons,
          engine: flag("engine", "quick"),
          errors,
          years,
          table,
          champions: titles,
        },
        null,
        1,
      ),
    );
  }
}
