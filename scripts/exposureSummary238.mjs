import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const rows = JSON.parse(
  readFileSync(
    new URL(
      process.argv.includes("--draw204")
        ? "../trials/drawStress.json"
        : process.argv.includes("--span")
          ? "../trials/exposure8.json"
          : process.argv.includes("--span-base")
            ? "../trials/exposure8base.json"
            : process.argv.includes("--cue7")
              ? "../trials/exposure7.json"
              : "../trials/exposure.json",
      import.meta.url,
    ),
  ),
);
const risks = ["stick", "hit", "battle", "clear", "scrum"];
for (const x of rows) {
  if (x.seed < 8596101) x.arm = "original";
  const sum = (s) => risks.reduce((a, k) => a + (x[k + s] ?? 0), 0);
  assert.equal(sum("M") + (x.fightM ?? 0), x.pim ?? 0);
  x.flags = sum("F");
  x.risk = sum("X");
  x.retain = (x.carryKeep ?? 0) + (x.dumpKeep ?? 0) + (x.passKeep ?? 0);
  x.cross = (x.carryCross ?? 0) + (x.dumpCross ?? 0) + (x.passCross ?? 0);
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
for (const arm of new Set(rows.map((r) => r.arm))) {
  const sub = rows.filter((r) => r.arm === arm);
  const n =
    arm === "original"
      ? 8
      : process.argv.some((x) => x.startsWith("--span") || x === "--draw204")
        ? 256
        : 24;
  const seeds = [...new Set(sub.map((x) => x.seed))];
  assert.equal(seeds.length, n);
  const groups = seeds.map((seed) =>
    [-1, 1].map((sign) => sub.filter((x) => x.seed === seed && x.sign === sign)),
  );
  const stats = (k) => {
    const av = groups.map((g) => g.map((a) => mean(a.map((x) => x[k] ?? 0))));
    const d = av.map(([l, h]) => h - l),
      m = mean(d),
      se = Math.sqrt(mean(d.map((v) => (v - m) ** 2)) / (n - 1));
    const half = se * (n === 8 ? 2.365 : n === 256 ? 1.969 : 2.069);
    const [a, b] = [0, 1].map((i) => (av.reduce((s, x) => s + x[i], 0) * sub.length) / (2 * n));
    return [a, b, m, m - half, m + half, se].map((x) => +x.toFixed(4));
  };
  const result = { arm, pairs: sub.length / 2 };
  for (const k of [
    "pim",
    "risk",
    "flags",
    "fightM",
    "misconduct",
    "hitN",
    "stickN",
    "battleN",
    "clearN",
    "scrumN",
    "goals",
    "shots",
    "hits",
    ...(arm === "slot" ? ["sides", "changed"] : []),
    "entries",
    "cross",
    "retain",
  ])
    result[k] = stats(k);
  for (const k of risks) for (const s of ["N", "X", "F", "M"]) result[k + s] = stats(k + s);
  for (const k of [
    "fightN",
    "release",
    "dumpAcross",
    "dumpCross",
    "dumpGet",
    "dumpKeep",
    "carryCross",
    "carryKeep",
    "passCross",
    "passGet",
    "passKeep",
  ])
    result[k] = stats(k);
  if (arm === "original") assert.deepEqual(result.pim.slice(0, 2), [428, 358]);
  console.log(JSON.stringify(result));
}
