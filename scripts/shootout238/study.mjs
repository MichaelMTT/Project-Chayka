// Preregistered panels. Parallel over league seeds.
// node scripts/shootout238/study.mjs tune                  every allowed spread, aggregate only
// node scripts/shootout238/study.mjs pairs [--json=file]   the gates at 3.5 degrees
// Both use development seeds. No spread passed, so the held-out seeds 9530001 on were never played.
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { load, merge, rates, setups, shootout, tally } from "./lab.mjs";

const one = (goalie, names, low, high) => ({
  goalie,
  arms: [low, high].map((value) => ({
    keys: Object.fromEntries(names.split(" ").map((k) => [k, value])),
  })),
});
const broad = (goalie, key) => ({
  goalie,
  arms: [60, 90].map((value) => ({ rating: { key, value } })),
});
/** expect: sign of (high - low) in goals per attempt against or by the changed player */
export const changes = {
  "shooter accuracy": { ...one(false, "wristAccuracy snapAccuracy", 30, 70), expect: 1 },
  "broad shooting": { ...broad(false, "shooting"), expect: 1 },
  "keeper tracking": { ...one(true, "tracking", 30, 70), expect: -1 },
  "keeper positioning": { ...one(true, "positioning", 30, 70), expect: -1 },
  "keeper lateral speed": { ...one(true, "lateralSpeed", 30, 70), expect: -1 },
  "keeper saves": { ...one(true, "glove blocker lowCoverage", 30, 70), expect: -1 },
  "broad goaltending": { ...broad(true, "goaltending"), expect: -1 },
  "puck control": { ...one(false, "puckControl", 30, 70), expect: 0 },
  skating: { ...one(false, "speed acceleration agility", 30, 70), expect: 0 },
  "shot power": { ...one(false, "wristPower snapPower", 30, 70), expect: 0 },
};
const places = (r) => JSON.stringify(r.tries.map((e) => [e.x, e.y]));
const words = (r) => r.tries.map((e) => e.outcome).join();

if (!isMainThread) {
  const { seeds, engine, full } = workerData;
  const { LiveMatch } = await import(engine);
  const out = [];
  for (const seed of seeds) {
    const row = { seed, all: [], wins: { shootouts: 0, first: 0, home: 0 }, pairs: {} };
    row.kinds = {};
    for (const c of setups(seed, seed))
      for (const first of ["home", "away"])
        for (let rep = 0; rep < 8; rep++) {
          const s = { ...c.setup, seed: (c.setup.seed + rep * 7919) >>> 0 };
          s.rules = { ...s.rules, shootoutFirst: first };
          const r = shootout(LiveMatch, load(s, seed));
          row.all.push(tally(r.tries));
          for (const e of r.tries) {
            const k = (row.kinds[e.shotType] ??= { attempts: 0, goals: 0, missed: 0, saved: 0 });
            k.attempts++;
            k[e.outcome === "goal" ? "goals" : e.outcome]++;
          }
          const home = Number(r.score[0] > r.score[1]);
          row.wins.shootouts++;
          row.wins.home += home;
          row.wins.first += Number(home === Number(first === "home"));
          if (!full || rep > 1) continue;
          for (const [name, { goalie, arms }] of Object.entries(changes))
            for (const side of [0, 1]) {
              const [low, high] = arms.map(({ keys, rating }) =>
                shootout(
                  LiveMatch,
                  load(s, seed, {
                    grades: keys ? [{ side, goalie, keys }] : [],
                    ratings: rating ? [{ side, goalie, ...rating }] : [],
                  }),
                ),
              );
              // The attempts the changed club's players took part in
              const mine = (x) => (x.side === "home" ? 0 : 1) === (goalie ? 1 - side : side);
              const q = (row.pairs[name] ??= { n: 0, paths: 0, results: 0, low: [], high: [] });
              q.n++;
              q.paths += places(low) !== places(high);
              q.results += words(low) !== words(high);
              q.low.push(tally(low.tries.filter(mine)));
              q.high.push(tally(high.tries.filter(mine)));
            }
        }
    row.all = merge(row.all);
    for (const q of Object.values(row.pairs))
      Object.assign(q, { low: merge(q.low), high: merge(q.high) });
    out.push(row);
  }
  parentPort.postMessage(out);
} else {
  const mode = process.argv[2];
  if (!["tune", "pairs"].includes(mode)) throw Error("tune or pairs");
  const full = mode === "pairs",
    first = 9520001,
    count = 16,
    workers = Math.min(4, availableParallelism());
  const run = async (engine) => {
    const parts = await Promise.all(
      Array.from(
        { length: workers },
        (_, k) =>
          new Promise((ok, no) =>
            new Worker(new URL(import.meta.url), {
              workerData: {
                engine,
                full,
                seeds: Array.from({ length: count }, (_, i) => first + i).filter(
                  (_, i) => i % workers === k,
                ),
              },
            })
              .on("message", ok)
              .on("error", no),
          ),
      ),
    );
    return parts.flat().sort((a, b) => a.seed - b.seed);
  };
  const sum = (rows, f) => merge(rows.map(f));
  // Resamples whole leagues. Its own small generator, so the interval is the same every time.
  const interval = (rows, f) => {
    let s = 238;
    const next = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const list = Array.from({ length: 2000 }, () =>
      f(rows.map(() => rows[Math.floor(next() * rows.length)])),
    ).sort((a, b) => a - b);
    return [list[50], list[1949]];
  };
  const gpa = (t) => t.goals / t.attempts;
  const report = (rows) => {
    const all = rates(sum(rows, (r) => r.all)),
      wins = sum(rows, (r) => r.wins);
    const kinds = {};
    for (const k of new Set(rows.flatMap((r) => Object.keys(r.kinds))))
      kinds[k] = rates(merge(rows.flatMap((r) => r.kinds[k] ?? [])));
    return {
      all,
      goalInterval: interval(rows, (x) => gpa(sum(x, (r) => r.all))),
      firstWins: wins.first / wins.shootouts,
      homeWins: wins.home / wins.shootouts,
      shootouts: wins.shootouts,
      kinds,
    };
  };
  if (!full)
    for (const d of [2, 2.5, 3, 3.5, 4]) {
      const r = report(
        await run(new URL(`../../trials/shootout238-${d}/live.mts`, import.meta.url).href),
      );
      console.log(
        d,
        JSON.stringify(r, (_, v) => (typeof v === "number" ? +v.toFixed(4) : v)),
      );
    }
  else {
    const rows = await run(new URL("../../trials/shootout238-3.5/live.mts", import.meta.url).href);
    const r = report(rows),
      gates = {};
    const within = (v, a, b) => v >= a && v <= b;
    gates["1 goals per attempt"] = within(r.all.goalsPerAttempt, 0.28, 0.37);
    gates["2 misses per attempt"] = within(r.all.missesPerAttempt, 0.1, 0.3);
    gates["3 saves per on-net attempt"] = within(r.all.savesPerOnNet, 0.5, 0.7);
    gates["4 first and home wins"] =
      within(r.firstWins, 0.45, 0.55) && within(r.homeWins, 0.45, 0.55);
    r.changes = {};
    for (const [name, { expect }] of Object.entries(changes)) {
      const shift = (x) =>
        gpa(sum(x, (q) => q.pairs[name].high)) - gpa(sum(x, (q) => q.pairs[name].low));
      const effect = shift(rows),
        range = interval(rows, shift);
      const q = (k) => rows.reduce((n, x) => n + x.pairs[name][k], 0);
      r.changes[name] = {
        effect,
        range,
        pairs: q("n"),
        paths: q("paths"),
        results: q("results"),
        low: rates(sum(rows, (x) => x.pairs[name].low)),
        high: rates(sum(rows, (x) => x.pairs[name].high)),
      };
      if (expect) gates["5 " + name] = expect > 0 ? range[0] > 0 : range[1] < 0;
      gates["6 " + name] = Math.abs(effect) <= 0.15;
      if (["skating", "puck control"].includes(name))
        gates["7 " + name] = q("paths") > 0 && q("results") > 0;
    }
    r.gates = gates;
    r.passed = Object.values(gates).every(Boolean);
    const text = JSON.stringify(r, (_, v) => (typeof v === "number" ? +v.toFixed(4) : v), 1);
    const file = process.argv.find((x) => x.startsWith("--json="))?.slice(7);
    if (file) writeFileSync(file, text + "\n");
    console.log(text);
  }
}
