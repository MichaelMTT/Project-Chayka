// #199. Run close199.ps1 first. Keep event data outside the repository.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { engineFor } from "../src/renderer/sim/engine/registry.mts";
import { labGame, measure } from "./simlab.mjs";

const dir = path.join(os.tmpdir(), "chayka-199-close-v1");
const read = (file) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
const live = engineFor({ id: "blue-line-live", version: "0.17.0" });
assert.ok(live, "The frozen Live 0.17.0 control is required");
assert.equal(live.info.version, "0.17.0");
async function fixture(id) {
  const setup = labGame("playoffs", id);
  if (id === 0) assert.equal(setup.seed, 1724603660);
  const r = await live.result(setup);
  const { bad, kinds } = measure(setup, r);
  assert.deepEqual(bad, []);
  const time = (e) => Math.round((1200 - e.clock) * 10) / 10;
  const goals = r.events
    .filter((e) => e.type === "goal")
    .map((e) => ({ p: e.period, t: time(e), h: e.score[0], a: e.score[1] }));
  const pens = r.events
    .filter((e) => e.type === "penalty")
    .map((e, j) => ({
      p: e.period,
      t: time(e),
      d: e.minutes,
      k: kinds[j].toLowerCase().replaceAll(" ", "-"),
      ty: e.minutes === 5 ? "MAJ" : "MIN",
      s: e.side,
    }));
  return { id, goals, pens, h: r.score[0], a: r.score[1], end: r.final.period };
}
assert.ok(fs.existsSync(dir), "Run scripts/close199.ps1 first");
const simulation = path.join(dir, "sim.json");
if (!fs.existsSync(simulation)) {
  const rows = [];
  for (let i = 0; i < 1312; i += 4) rows.push(await fixture(i));
  fs.writeFileSync(simulation, JSON.stringify(rows));
}
const sim = read("sim.json");
assert.deepEqual(
  sim.map((r) => r.id),
  Array.from({ length: 328 }, (_, i) => 4 * i),
);
assert.deepEqual(sim[0], await fixture(0));

function time(e) {
  const t = typeof e.t === "number" ? e.t : Number(e.t.slice(0, 2)) * 60 + Number(e.t.slice(3));
  assert.ok(t >= 0 && t <= 1200 && Number.isInteger(e.p) && e.p >= 1);
  return 1200 * (e.p - 1) + t;
}
const narrow = ["hooking", "holding", "interference", "tripping"];
const broad = [...narrow, "slashing", "cross-checking", "roughing"];
const windows = ["all", "early", "late", "last5", "ot"];
function analyze(g) {
  const end = g.end > 3 ? time(g.goals.at(-1)) : 3600;
  assert.equal(g.h + g.a, g.goals.length, g.id);
  assert.ok(end >= 3600 && g.end >= 3, g.id);
  const w = Object.fromEntries(windows.map((k) => [k, { seconds: 0, broad: 0, narrow: 0 }]));
  w.all.seconds = end;
  let from = 0,
    h = 0,
    a = 0;
  const span = (to) => {
    assert.ok(to >= from && to <= end, g.id);
    if (Math.abs(h - a) <= 1) {
      const overlap = (lo, hi) => Math.max(0, Math.min(to, hi) - Math.max(from, lo));
      w.early.seconds += overlap(0, 3000);
      w.late.seconds += overlap(3000, 3600);
      w.last5.seconds += overlap(3300, 3600);
      w.ot.seconds += overlap(3600, end);
    }
    from = to;
  };
  for (const e of g.goals) {
    span(time(e));
    assert.ok(e.h >= h && e.a >= a && e.h + e.a === h + a + 1, g.id);
    h = e.h;
    a = e.a;
  }
  span(end);
  assert.deepEqual([h, a], [g.h, g.a]);
  assert.ok(Math.abs(w.ot.seconds - (end - 3600)) < 0.01);
  const calls = g.pens.filter((e) => e.ty !== "PS");
  for (const p of calls) {
    const t = time(p);
    assert.ok(t <= end + 0.1 && p.s && p.k, g.id);
    if (p.ty !== "MIN" || p.d !== 2 || !broad.includes(p.k)) continue;
    if (calls.some((q) => q.s !== p.s && q.p === p.p && time(q) === t)) continue;
    // A goal at the same instant does not change the pre-call margin.
    const last = g.goals.findLast((e) => time(e) < t);
    const keys = ["all"];
    if (!last || Math.abs(last.h - last.a) <= 1) {
      keys.push(p.p > 3 ? "ot" : t >= 3000 ? "late" : "early");
      if (p.p === 3 && t >= 3300) keys.push("last5");
    }
    for (const key of keys) {
      w[key].broad++;
      w[key][p.k] = (w[key][p.k] ?? 0) + 1;
      if (narrow.includes(p.k)) w[key].narrow++;
    }
  }
  return w;
}
function report(name, rows) {
  const data = rows.map(analyze);
  const total = (key) => windows.map((k) => data.reduce((s, g) => s + g[k][key], 0));
  const seconds = total("seconds");
  const rates = (key) => total(key).map((n, i) => [n, +((3600 * n) / seconds[i]).toFixed(2)]);
  console.log(
    name,
    JSON.stringify({
      games: rows.length,
      minutes: seconds.map((t) => +(t / 60).toFixed(2)),
      broad: rates("broad"),
      narrow: rates("narrow"),
      lateCounts: Object.fromEntries(
        broad.map((kind) => [kind, data.reduce((n, g) => n + (g.late[kind] ?? 0), 0)]),
      ),
    }),
  );
  return data;
}
const totals = fs
  .readFileSync(new URL("../docs/validation/199-nhl.csv", import.meta.url), "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(",").map(Number));
console.log("Window order", windows);
const pooled = [];
for (const year of [2024, 2025, 2026]) {
  const prefix = String(year - 1) + "03";
  const rows = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(prefix) && /^\d{10}\.json$/.test(f))
    .sort()
    .map((f) => {
      const row = read(f);
      assert.equal(row.id + ".json", f);
      return row;
    });
  const [, , , teamSeconds, games, calls] = totals.find(
    ([season, type]) => season % 10000 === year && type === 3,
  );
  assert.equal(rows.length * 2, games);
  assert.equal(rows.flatMap((g) => g.pens).filter((p) => p.ty !== "PS").length, calls);
  const data = report(year, rows);
  const seconds = data.reduce((sum, g) => sum + g.all.seconds, 0);
  assert.equal(seconds * 2, teamSeconds);
  pooled.push(...rows);
}
const N = report("NHL", pooled),
  S = report("Live", sim);
for (const category of ["broad", "narrow"]) {
  let seed = 199;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function sample(games) {
    const count = [0, 0, 0, 0, 0],
      seconds = [0, 0, 0, 0, 0];
    for (let i = 0; i < games.length; i++) {
      const game = games[Math.floor(random() * games.length)];
      windows.forEach((k, j) => {
        count[j] += game[k][category];
        seconds[j] += game[k].seconds;
      });
    }
    return count.map((n, i) => (3600 * n) / seconds[i]);
  }
  const diff = windows.map(() => []);
  for (let i = 0; i < 10000; i++) {
    const nhl = sample(N),
      live = sample(S);
    diff.forEach((d, j) => d.push(live[j] - nhl[j]));
  }
  console.log(
    category,
    "Live minus NHL 95% intervals",
    JSON.stringify(
      diff.map((d) => {
        d.sort((a, b) => a - b);
        return [d[250], d[9749]].map((x) => +x.toFixed(2));
      }),
    ),
  );
}
