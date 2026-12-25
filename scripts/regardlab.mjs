// Asks how much a club may learn from a player's value beyond the rating.
// Each league plays the same season twice: once as it is, and once after its players were dealt out
// again to other clubs, place in the lineup for place in the lineup. Whatever a player does better
// than the rating says in both seasons belongs to the player and not to the teammates.
// node scripts/regardlab.mjs [leagues] [--from=11] [--clubs=32] [--workers=11] [--out=file]
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { writeFileSync } from "node:fs";
import { engine as current } from "../src/renderer/sim/engine/registry.mts";

const engine = current();
if (!isMainThread) {
  parentPort.on("message", async ({ id, setup }) => {
    const r = await engine.result(setup);
    r.events = r.events.filter((e) => ["goal", "goalie-change"].includes(e.type));
    parentPort.postMessage({ id, r });
  });
} else {
  const flag = (n, d) =>
    process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
  const f = "../src/renderer/sim/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["franchise/core", "franchise/create", "franchise/season", "franchise/abilities"]
        .concat("analytics/value")
        .map((n) => import(`${f}${n}.mts`)),
    )),
  );
  const waiting = new Map(),
    queue = [];
  let serial = 0;
  const pool = Array.from({ length: +flag("workers", 11) }, () => {
    const w = new Worker(new URL(import.meta.url));
    w.idle = true;
    w.on("message", ({ id, r }) => {
      waiting.get(id)(r);
      waiting.delete(id);
      w.idle = true;
      pump();
    });
    w.on("error", (e) => {
      throw e;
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
      new Promise((ok) => {
        waiting.set(++serial, ok);
        queue.push({ id: serial, setup });
        pump();
      }),
  };
  async function season(l) {
    while (l.phase === "Regular season") {
      l.affiliate.schedule = [];
      l = (await x.advance(l, pooled, "week")).league;
      if (x.blocker(l)) {
        l = x.assistantRoster(l);
        x.fitCap(l, l.user, (p) => x.waive(l, p));
      }
    }
    return l;
  }
  /** Every place in the lineup is dealt out again, so clubs keep their strength and lose their names. */
  function deal(l) {
    const n = structuredClone(l);
    const places = {};
    for (const c of n.clubs) {
      const own = x.roster(n, c.id).sort((a, b) => x.quality(b) - x.quality(a)),
        seen = {};
      for (const p of own) {
        const at = (seen[p.position] = (seen[p.position] ?? 0) + 1);
        (places[p.position + at] ??= []).push(p);
      }
      c.lines = null;
      c.together = {};
    }
    for (const list of Object.values(places)) {
      const homes = list.map((p) => p.clubId),
        by = 1 + Math.floor(x.roll(n) * (list.length - 1));
      list.forEach((p, i) => (p.clubId = homes[(i + by) % homes.length]));
    }
    for (const g of n.schedule) g.id += "b";
    n.rng = (n.rng + 77777) >>> 0;
    return n;
  }
  const mean = (a, w = a.map(() => 1)) =>
    a.reduce((n, v, i) => n + v * w[i], 0) / w.reduce((n, v) => n + v, 0);
  const fit = (rows) => {
    const w = rows.map((r) => r[2] ?? 1),
      mx = mean(
        rows.map((r) => r[0]),
        w,
      ),
      my = mean(
        rows.map((r) => r[1]),
        w,
      );
    const s = (g) => rows.reduce((n, r, i) => n + g(r) * w[i], 0);
    const xy = s((r) => (r[0] - mx) * (r[1] - my)),
      xx = s((r) => (r[0] - mx) ** 2),
      yy = s((r) => (r[1] - my) ** 2);
    return { slope: xy / xx, r: xy / Math.sqrt(xx * yy), mx, my };
  };
  const leagues = +(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? 4),
    from = +flag("from", 11);
  const rows = { F: [], D: [], G: [] };
  await Promise.all(
    Array.from({ length: leagues }, async (_, i) => {
      const start = x.createLeague({
        ...x.defaultConfig(),
        clubs: +flag("clubs", 32),
        playoffClubs: +flag("clubs", 32) / 2,
        seed: from + i,
      });
      const [a, b] = await Promise.all([season(structuredClone(start)), season(deal(start))]);
      const va = x.valuesOf(a.players, a.stats).values,
        vb = x.valuesOf(b.players, b.stats).values;
      for (const kind of ["F", "D", "G"]) {
        const least = kind === "G" ? 1200 : 400;
        const list = [...va.values()].filter(
          (v) =>
            v.kind === kind &&
            start.players[v.id] &&
            a.stats[v.id].toi > least * 60 &&
            b.stats[v.id]?.toi > least * 60,
        );
        const q = (v) => x.quality(start.players[v.id]);
        const la = fit(list.map((v) => [q(v), v.rate, a.stats[v.id].toi])),
          lb = fit(list.map((v) => [q(v), vb.get(v.id).rate, b.stats[v.id].toi]));
        for (const v of list)
          rows[kind].push({
            slope: la.slope,
            a: v.rate - la.my - la.slope * (q(v) - la.mx),
            b: vb.get(v.id).rate - lb.my - lb.slope * (q(v) - lb.mx),
            gift: x.extra(start.players[v.id]),
            toi: a.stats[v.id].toi / 60,
          });
      }
    }),
  );
  const out = { engine: engine.info.version, leagues, from, clubs: +flag("clubs", 32) };
  for (const [kind, list] of Object.entries(rows)) {
    const same = fit(list.map((r) => [r.a, r.b])),
      gift = fit(list.map((r) => [r.gift, r.b])),
      toi = mean(list.map((r) => r.toi)),
      slope = mean(list.map((r) => r.slope));
    // What is left once abilities, which clubs already count, are taken out of both seasons
    const ga = fit(list.map((r) => [r.gift, r.a]));
    const bare = fit(list.map((r) => [r.a - ga.slope * r.gift, r.b - gift.slope * r.gift]));
    out[kind] = {
      players: list.length,
      minutes: Math.round(toi),
      // Goals above replacement per 60 minutes for one more point of quality
      perPoint: +slope.toFixed(4),
      repeats: +same.r.toFixed(3),
      repeatsWithoutAbilities: +bare.r.toFixed(3),
      // Minutes at which what was seen and the average count the same
      half: Math.round((toi * (1 - bare.r)) / Math.max(0.01, bare.r)),
      abilityWorth: +(gift.slope / slope).toFixed(2),
      spread: +(Math.sqrt(mean(list.map((r) => r.a ** 2))) / slope).toFixed(2),
    };
  }
  out.seconds = Math.round(process.uptime());
  console.log(JSON.stringify(out, null, 1));
  if (flag("out")) writeFileSync(flag("out"), JSON.stringify(out, null, 1) + "\n");
  process.exit(0);
}
