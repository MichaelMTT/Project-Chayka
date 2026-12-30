import assert from "node:assert/strict";
import fs from "node:fs";
const games = fs.readFileSync(process.argv[2], "utf8").trim().split(/\r?\n/).map(JSON.parse);
const arms = ["man", "hold", "stay", "zone"];
assert.equal(games.length, 32);
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const rows = games.flatMap((g) => g.rows);
for (const k of ["decisions", "slot", "open", "missing", "overlap"])
  console.error(k, sum(games.map((g) => g[k])));
console.error("starts", rows.length);
function collect(g, mode) {
  const r = {
    frames: 0,
    pressure: 0,
    double: 0,
    close: 0,
    free: 0,
    net: 0,
    changes: 0,
    steer: 0,
    checks: 0,
  };
  for (const c of g.rows) {
    const n = Math.min(...arms.map((k) => c[k].frames));
    r.steer += c[mode].steer;
    r.frames += n;
    for (let i = 0; i < n; i++) {
      const [pressure, double, close, free, net] = c[mode].trace[i];
      r.pressure += pressure;
      r.double += double;
      r.close += close;
      r.free += free;
      r.net += net;
    }
    r.changes += c[mode].switches;
    r.checks += c[mode].checks;
  }
  return r;
}
const by = arms.map((key) => games.map((g) => collect(g, key)));
const frames = sum(by[0].map((g) => g.frames));
console.error("matched frames", frames);
const fmt = (x) => x.toFixed(3);
console.log("arm,metric,count,pct,deltaPoints,low,high");
for (const [j, arm] of arms.entries()) {
  const gs = by[j];
  console.error(
    arm,
    "steer",
    sum(gs.map((g) => g.steer)),
    "switches",
    sum(gs.map((g) => g.changes)),
    "checks",
    sum(gs.map((g) => g.checks)),
  );
  for (const k of ["pressure", "double", "close", "free", "net"]) {
    const count = sum(gs.map((g) => g[k]));
    const ds = gs.map((g, i) => g[k] - by[0][i][k]);
    const delta = sum(ds) / frames;
    const width =
      (2.04 * Math.sqrt((32 / 31) * sum(ds.map((d, i) => (d - delta * gs[i].frames) ** 2)))) /
      frames;
    console.log(
      [
        arm,
        k,
        count,
        ...[count / frames, delta, delta - width, delta + width].map((x) => fmt(x * 100)),
      ].join(","),
    );
  }
}
