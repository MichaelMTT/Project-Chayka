// Do clubs that judge by lineup worth beat clubs that go by the rating alone? Both kinds play in the
// same leagues, half and half, on the match engine.
// node scripts/clublab.mjs [leagues] [seasons] [--from=1] [--clubs=16] [--games=82] [--workers=11] [--out=file]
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
  const f = "../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "lift", "lines", "market", "records", "scouting", "season"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
  const waiting = new Map(),
    queue = [];
  let serial = 0,
    games = 0;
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
        games++;
        waiting.set(++serial, ok);
        queue.push({ id: serial, setup });
        pump();
      }),
  };
  const [leagues = 6, seasons = 5] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"))
    .map(Number);
  const from = +flag("from", 1),
    mean = (a) => a.reduce((n, v) => n + v, 0) / Math.max(1, a.length);
  const rows = [];
  // Clubs keep their ids in every league, so the two halves are the same everywhere. Leagues come in
  // pairs with the same seed, and the halves change sides in the second one.
  async function league(i, side) {
    let l = x.createLeague({
      ...x.defaultConfig(),
      clubs: +flag("clubs", 16),
      playoffClubs: 8,
      games: +flag("games", 82),
      seed: from + i,
    });
    const old = l.clubs.filter((_, k) => k % 2 === side).map((c) => c.id);
    // The rules are shared between leagues, so the set is put right before every step.
    const play = async (step) => {
      l.affiliate.schedule = [];
      return (await x.advance(l, pooled, step)).league;
    };
    for (let s = 0; s < seasons; s++) {
      const year = l.season;
      const lift = new Map(l.clubs.map((c) => [c.id, x.strength(l, c.id)]));
      while (l.season === year) {
        l = await play(l.phase === "Free agency" ? "week" : "month");
        if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
        else if (x.blocker(l)) {
          l = x.assistantRoster(l);
          x.fitCap(l, l.user, (p) => x.waive(l, p));
        }
      }
      const table = l.history[0].standings.filter((r) => r.clubId !== l.user);
      const of = (yes, get) => mean(table.filter((r) => old.includes(r.clubId) !== yes).map(get));
      rows.push({
        seed: from + i,
        side,
        season: s + 1,
        points: +(of(true, (r) => r.pts) - of(false, (r) => r.pts)).toFixed(2),
        goals: +(of(true, (r) => r.gf - r.ga) - of(false, (r) => r.gf - r.ga)).toFixed(1),
        lineup: +(
          of(true, (r) => lift.get(r.clubId)) - of(false, (r) => lift.get(r.clubId))
        ).toFixed(1),
      });
    }
  }
  // One side at a time, because the rules hold one list of clubs that go by the rating.
  for (const side of [0, 1]) {
    x.ratingOnly.clear();
    x.createLeague({ ...x.defaultConfig(), clubs: +flag("clubs", 16), playoffClubs: 8, seed: from })
      .clubs.filter((_, k) => k % 2 === side)
      .forEach((c) => x.ratingOnly.add(c.id));
    await Promise.all(Array.from({ length: leagues }, (_, i) => league(i, side)));
  }
  const out = { engine: engine.info.version, leagues: leagues * 2, seasons, from, games };
  out.table = Array.from({ length: seasons }, (_, s) => {
    const list = rows.filter((r) => r.season === s + 1);
    // Both sides of one seed together are one observation, which takes the luck of the roster out.
    const pairs = Array.from({ length: leagues }, (_, i) =>
      mean(list.filter((r) => r.seed === from + i).map((r) => r.points)),
    );
    const m = mean(pairs);
    return {
      season: s + 1,
      points: +m.toFixed(2),
      error: +Math.sqrt(mean(pairs.map((v) => (v - m) ** 2)) / (leagues - 1)).toFixed(2),
      goals: +mean(list.map((r) => r.goals)).toFixed(1),
      lineup: +mean(list.map((r) => r.lineup)).toFixed(1),
    };
  });
  out.seconds = Math.round(process.uptime());
  console.log(JSON.stringify(out, null, 1));
  if (flag("out")) writeFileSync(flag("out"), JSON.stringify(out, null, 1) + "\n");
  process.exit(0);
}
