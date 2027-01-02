// Matched games against stock, judged by the gates of the protocol.
// node scripts/close238/panel.mjs first last [--workers=12] [--json=file] [--neutral]
import assert from "node:assert/strict";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { LiveMatch as Lab } from "../../trials/sprint238/live.mts";
import { LiveMatch as Stock } from "../../src/renderer/engine/live.mts";
import { needed } from "./needed.mjs";
import { games, play, route } from "./play.mjs";

const edges = [15, 25, 40, Infinity];
if (!isMainThread) {
  const { first, last, step, arms } = workerData;
  let row;
  // Shots on net still in flight. A whistle can stop play before one arrives, in stock too.
  let flying;
  const add = (k, n = 1) => (row[k] = (row[k] ?? 0) + n);
  for (const E of [Lab, Stock]) {
    const { flyShot, fire } = E.prototype,
      need = new WeakMap();
    E.prototype.fire = function (p, t, type, press, view, breakaway) {
      const rebound = this.tick < this.rebound;
      fire.call(this, p, t, type, press, view, breakaway);
      const a = this.flight;
      if (a?.kind === "shot" && a.start === this.tick) {
        add("releases");
        add("release" + type);
        if (a.blocker) add("blockedRelease");
        else if (!a.keeper) add("emptyRelease");
        else if (a.outcome === "missed") add("missRelease");
        else flying.add(a);
      }
      if (a?.kind === "shot" && a.start === this.tick && a.keeper && !a.blocker)
        need.set(a, needed(this, a, press, view, rebound));
    };
    E.prototype.flyShot = function (a) {
      const r = flyShot.call(this, a);
      if (this.tick < a.end) return r;
      flying.delete(a);
      if (a.blocker) return (add("blocked"), r);
      const goal = +(a.outcome === "goal"),
        on = goal || +(a.outcome === "saved");
      if (!a.keeper) return (add("emptyOn", on), add("emptyGoals", goal), r);
      add("unblocked");
      const x = 89 - a.from.x * this.dir(a.by.i),
        y = Math.abs(a.from.y),
        distance = Math.hypot(x, y),
        near = distance < 25 && /Wrist|Snap/.test(a.type);
      for (const k of [
        "all",
        a.type,
        "band" + edges.findIndex((e) => distance < e),
        distance < 25 && y < x / Math.sqrt(3) ? "slot" : "other",
        ...(near ? ["close", /Snap/.test(a.type) ? "closeSnap" : "closeWrist"] : []),
        ...(distance < 25 && a.screened ? ["hidden"] : []),
        a.rebound ? "rebound" : "first",
      ]) {
        add(k + "On", on);
        if (on) add(k + "Need", need.get(a));
        add(k + "Goals", goal);
      }
      if (goal && a.rise !== undefined) add(a.rise >= 1.1 ? "above" : "below");
      return r;
    };
  }
  const out = [];
  for (let seed = first; seed <= last; seed += step) {
    const league = { seed };
    let index = 0;
    for (const game of games(seed)) {
      if (workerData.confirm && index++ > 0) {
        game.setup.teams.forEach((team, i) => {
          const n = (seed + index + 2 * i) % 4;
          Object.assign(team.tactics, {
            entry: ["Balanced", "Carry in", "Dump and chase", "Drop pass"][n],
            neutralZone: ["1-2-2 trap", "1-3-1", "Left wing lock", "Aggressive gap"][
              (n + index) % 4
            ],
            forecheck: ["1-2-2", "2-1-2", "1-1-3", "1-3-1"][(seed + index + i) % 4],
          });
        });
      }
      const start = structuredClone(game.setup);
      let unknown;
      for (const arm of arms) {
        row = {};
        flying = new Set();
        const r = await play(game, seed, arm),
          team = (k) => r.final.teams.reduce((n, t) => n + t[k], 0),
          goalie = (k) => Object.values(r.final.players).reduce((n, p) => n + (p[k] ?? 0), 0);
        if (arm === "unknown") unknown = r;
        if (arm === "neutral") {
          assert.deepEqual(r, unknown);
          league.same = (league.same ?? 0) + 1;
          continue;
        }
        Object.assign(row, {
          games: 1,
          goals: r.score[0] + r.score[1] - Number(r.finish === "SO"),
          shots: team("shots"),
          pim: team("pim"),
          hits: team("hits"),
          attempts: team("attempts"),
          ppGoals: team("ppGoals"),
          ppChances: team("ppChances"),
        });
        if (flying.size) add("voidRelease", flying.size);
        // The rows are the report: nothing is counted twice or left out.
        assert.equal(row.releases, row.attempts);
        assert.equal(
          row.releases,
          (row.blockedRelease ?? 0) +
            (row.emptyRelease ?? 0) +
            (row.missRelease ?? 0) +
            (row.voidRelease ?? 0) +
            row.allOn,
        );
        assert.equal(row.allOn, goalie("sa"));
        assert.equal(row.allGoals ?? 0, goalie("ga"));
        assert.equal((row.allGoals ?? 0) + (row.emptyGoals ?? 0), row.goals);
        assert.equal(row.allOn + (row.emptyOn ?? 0), row.shots);
        const sum = (league[arm] ??= {});
        for (const [k, v] of Object.entries(row)) sum[k] = (sum[k] ?? 0) + v;
      }
      assert.deepEqual(game.setup, start);
    }
    out.push(league);
  }
  parentPort.postMessage(out);
} else {
  const [first, last] = process.argv.slice(2).map(Number),
    opt = (k) => process.argv.find((x) => x.startsWith(`--${k}=`))?.split("=")[1],
    step = +(opt("workers") ?? 12),
    // --stock=file keeps the stock games of these leagues, to try settings of the lab engine faster.
    // --quick leaves out the games without grades.
    kept = opt("stock"),
    have = kept && existsSync(kept) ? JSON.parse(readFileSync(kept, "utf8")) : undefined,
    quick = process.argv.includes("--quick"),
    posture = process.argv.includes("--posture"),
    arms = [
      ...(have ? [] : ["stock"]),
      ...(quick ? [] : ["unknown"]),
      ...(process.argv.includes("--neutral") ? ["neutral"] : []),
      "profile",
    ];
  if (process.argv.includes("--confirm204")) {
    assert.equal(route.info.version, "0.36.0-lab.draw204-9c1b65ecd851b8d9");
    assert.deepEqual(
      [first, last, posture, ...arms],
      [9351001, 9352024, true, "stock", "unknown", "neutral", "profile"],
    );
  }
  // The same play, once, for the keeper candidate: docs/validation/238-keeper-protocol.md
  const keeper = process.argv.includes("--confirm-keeper1");
  if (keeper) {
    assert.equal(route.info.version, "0.36.0-lab.keeper1-5d484471fb7022ed");
    assert.deepEqual(
      [first, last, posture, ...arms],
      [9650001, 9651024, true, "stock", "unknown", "neutral", "profile"],
    );
  }
  const leagues = (
    await Promise.all(
      Array.from(
        { length: step },
        (_, k) =>
          new Promise((ok, no) =>
            new Worker(new URL(import.meta.url), {
              workerData: {
                confirm: keeper || process.argv.includes("--confirm204"),
                first: first + k,
                last,
                step,
                arms,
              },
            })
              .on("message", ok)
              .on("error", no),
          ),
      ),
    )
  )
    .flat()
    .sort((a, b) => a.seed - b.seed);
  assert.equal(leagues.length, last - first + 1);
  if (have)
    leagues.forEach((l, i) => {
      assert.equal(have[i].seed, l.seed);
      l.stock = have[i].stock;
    });
  else if (kept)
    writeFileSync(kept, JSON.stringify(leagues.map(({ seed, stock }) => ({ seed, stock }))));
  const t =
    { 24: 2.069, 48: 2.012, 192: 1.972, 256: 1.97, 384: 1.966, 1024: 1.962 }[leagues.length] ?? 2.1;
  const ratio = (k) => (a) => (a[k + "Goals"] ?? 0) / a[k + "On"],
    per = (k) => (a) => a[k] / a.games,
    beyond = (k) => (a) => ((a[k + "Goals"] ?? 0) - (a[k + "Need"] ?? 0)) / (a[k + "On"] ?? 0);
  const measures = {
    goals: [per("goals"), 0.3],
    shots: [per("shots"), 3],
    pim: [per("pim"), 1.5],
    saves: [(a) => 1 - ratio("all")(a), 0.01],
    onTarget: [(a) => a.allOn / a.unblocked, 0.03],
    wrist: [ratio("Wrist shot"), 0.02],
    oneTimer: [ratio("One-timer"), 0.02],
    snap: [ratio("Snap shot"), 0.03],
    slap: [ratio("Slap shot"), 0.03],
    close: [ratio("close"), 0.03],
    band0: [ratio("band0"), posture && 0.04],
    band1: [ratio("band1"), posture && 0.04],
    band2: [ratio("band2"), posture && 0.04],
    band3: [ratio("band3"), posture && 0.04],
    closeSnap: [ratio("closeSnap"), posture && 0.05],
    closeWrist: [ratio("closeWrist"), posture && 0.04],
    // Against the stock formula on the same shots, so the other side is zero.
    hidden: [beyond("hidden"), posture && 0.08, true],
    rebounds: [beyond("rebound"), posture && 0.08, true],
    slot: [ratio("slot")],
    other: [ratio("other")],
    rebound: [(a) => a.reboundOn / a.games],
    hits: [per("hits")],
    attempts: [per("attempts")],
    ppGoals: [per("ppGoals")],
    ppChances: [per("ppChances")],
    ppRate: [(a) => a.ppGoals / a.ppChances],
    slotShots: [per("slotOn")],
    slotSaves: [(a) => 1 - ratio("slot")(a)],
  };
  const mean = (a) => a.reduce((n, x) => n + x, 0) / a.length;
  const results = {};
  for (const [k, [f, limit, alone]] of Object.entries(measures)) {
    const arm = (n) =>
      leagues.map((l) =>
        alone && n === "stock" ? 0 : f(l[quick && n === "unknown" ? "profile" : n]),
      );
    const paired = (x, y) => {
      const d = x.map((v, i) => v - y[i]).filter(Number.isFinite),
        m = mean(d),
        h = t * Math.sqrt(d.reduce((n, v) => n + (v - m) ** 2, 0) / (d.length - 1) / d.length);
      return { mean: m, low: m - h, high: m + h };
    };
    const s = arm("stock"),
      u = arm("unknown"),
      p = arm("profile"),
      ok = (a) => mean(a.filter(Number.isFinite));
    const diff = paired(p, s);
    results[k] = {
      stock: ok(s),
      unknown: ok(u),
      profile: ok(p),
      diff,
      pairs: p.filter((v, i) => Number.isFinite(v - s[i])).length,
      neutralDiff: paired(u, s),
      limit,
      pass: limit ? diff.low >= -limit && diff.high <= limit : undefined,
    };
  }
  const r = results;
  const order = {
    slot: r.slot.profile > r.other.profile,
    bands: [0, 1, 2].every((i) => r["band" + i].profile > r["band" + (i + 1)].profile),
  };
  const worst = Math.max(
    ...Object.values(r)
      .filter((x) => x.limit)
      .map((x) => Math.abs(x.diff.mean) / x.limit),
  );
  // Would it pass with this many leagues, if the mean stayed where it is?
  const planned = +(opt("target") ?? 256);
  const likely = Object.values(r)
    .filter((x) => x.limit)
    .every(
      (x) =>
        Math.abs(x.diff.mean) +
          ((x.diff.high - x.diff.low) / 2) * Math.sqrt(leagues.length / planned) <=
        x.limit,
    );
  const margin = Object.entries(r)
    .filter(([, x]) => x.limit)
    .map(([k, x]) => [
      k,
      (Math.abs(x.diff.mean) +
        ((x.diff.high - x.diff.low) / 2) * Math.sqrt(leagues.length / planned)) /
        x.limit,
    ])
    .sort((a, b) => b[1] - a[1]);
  const total = (k) => leagues.reduce((n, l) => n + (l.profile[k] ?? 0), 0);
  const same = leagues.reduce((n, l) => n + (l.same ?? 0), 0);
  console.log(route.info.version, leagues.length * 4, "games; neutral equals no grades in", same);
  for (const [k, x] of Object.entries(r)) {
    const n = (v) =>
      v.toFixed(k in { goals: 1, shots: 1, pim: 1, hits: 1, attempts: 1, rebound: 1 } ? 2 : 4);
    console.log(
      x.limit ? (x.pass ? "pass" : "FAIL") : "    ",
      k.padEnd(9),
      n(x.stock),
      n(x.unknown),
      n(x.profile),
      "|",
      n(x.diff.mean),
      `[${n(x.diff.low)}, ${n(x.diff.high)}]`,
      x.limit ? "limit " + x.limit : "",
    );
  }
  const bands = [0, 1, 2, 3].every((i) => Math.abs(r["band" + i].diff.mean) <= 0.04);
  const inside = Object.values(r).every((x) => !x.limit || Math.abs(x.diff.mean) <= x.limit);
  console.log("closest gates", ...margin.slice(0, 5).map(([k, v]) => k + " " + v.toFixed(2)));
  console.log("qualifies", likely, "bands within 0.04", bands, "every mean inside", inside);
  console.log(
    "order",
    order,
    "largest miss / limit",
    worst.toFixed(2),
    "goals above the pads",
    (total("above") / (total("above") + total("below"))).toFixed(2),
  );
  if (opt("json"))
    writeFileSync(
      opt("json"),
      JSON.stringify(
        {
          version: route.info.version,
          first,
          last,
          same,
          order,
          worst,
          margin,
          results,
          attemptTotals: Object.fromEntries(
            ["stock", "profile"].map((arm) => [
              arm,
              leagues.reduce((out, l) => {
                for (const [k, v] of Object.entries(l[arm]))
                  if (
                    /^(release|blockedRelease|emptyRelease|missRelease|voidRelease|allOn|allGoals|emptyGoals|attempts|unblocked|.*On$)/.test(
                      k,
                    )
                  )
                    out[k] = (out[k] ?? 0) + v;
                return out;
              }, {}),
            ]),
          ),
        },
        null,
        1,
      ),
    );
}
