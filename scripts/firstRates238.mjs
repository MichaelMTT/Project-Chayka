// Private research only. MoneyPuck.com NHL regular season, five on five.
// No source records leave memory. Do not derive player skill grades from these rates.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "../src/renderer/sim/franchise/importer.mts";
import { pathToFileURL } from "node:url";
const source = "MoneyPuck.com";
const supported = {
  "skater.shotVolume": ["SOG/60", 18000, 3600],
  "skater.primaryDistribution": ["A1/60", 18000, 3600],
  "skater.faceoffs": ["win fraction", 200, 1],
  "goalie.stopping": ["save fraction", 300, 1],
};
export function rows(dir, year, kind, manifest) {
  const items = manifest.filter((x) => x.url.endsWith("/" + year + "/regular/" + kind + ".csv"));
  if (items.length !== 1) throw Error("Missing unique source manifest");
  const bytes = readFileSync(join(dir, year + "-" + kind + ".csv"));
  if (
    bytes.length !== items[0].size ||
    createHash("sha256").update(bytes).digest("hex") !== items[0].sha256.toLowerCase()
  )
    throw Error("Snapshot changed");
  const [keys, ...rs] = parseCsv(bytes.toString("utf8").replace(/^\uFEFF/, ""));
  const seen = new Set(),
    all = [];
  for (const data of rs) {
    if (data[keys.indexOf("situation")] !== "5on5") continue;
    const get = (k) => data[keys.indexOf(k)];
    const count = (k) => {
      const x = get(k);
      if (!x?.trim() || !Number.isSafeInteger(+x) || +x < 0) throw Error("Invalid " + k);
      return +x;
    };
    const id = get("playerId"),
      position = get("position");
    if (
      !/^\d+$/.test(id) ||
      seen.has(id) ||
      count("season") !== year ||
      !(kind === "goalies" ? ["G"] : ["C", "L", "R", "D"]).includes(position)
    )
      throw Error("Bad identity or season");
    seen.add(id);
    const group = position === "G" ? "G" : position === "D" ? "D" : "F";
    const add = (key, n, d) => {
      if (d > 0) all.push({ key, group, id, n, d, year, source });
    };
    if (position === "G") {
      const sa = count("ongoal"),
        ga = count("goals");
      if (ga > sa) throw Error("Bad goalie workload");
      add("goalie.stopping", sa - ga, sa);
    } else {
      const sec = count("icetime"),
        sog = count("I_F_shotsOnGoal");
      if (!sec || sog !== count("I_F_goals") + count("I_F_savedShotsOnGoal"))
        throw Error("Incomplete workload");
      add("skater.shotVolume", sog, sec);
      add("skater.primaryDistribution", count("I_F_primaryAssists"), sec);
      if (position === "C")
        add("skater.faceoffs", count("faceoffsWon"), count("faceoffsWon") + count("faceoffsLost"));
    }
  }
  return all;
}
export function estimateRate(row, reference, radius) {
  const spec = supported[row?.key];
  if (
    !Array.isArray(spec) ||
    row.source !== source ||
    !["F", "D", "G"].includes(row.group) ||
    !Number.isInteger(row.year) ||
    !Number.isSafeInteger(row.n) ||
    !Number.isSafeInteger(row.d) ||
    row.n < 0 ||
    row.d < spec[1] ||
    !reference ||
    reference.year !== row.year ||
    reference.group !== row.group ||
    reference.key !== row.key ||
    !Number.isFinite(reference.rate) ||
    reference.rate < 0 ||
    !Number.isFinite(radius) ||
    radius <= 0
  )
    return null;
  const [units, min, mult] = spec;
  if (
    (mult === 1 && (row.n > row.d || reference.rate > 1)) ||
    row.key.startsWith("goalie.") !== (row.group === "G") ||
    (row.key === "skater.faceoffs" && row.group !== "F")
  )
    return null;
  const observed = (mult * row.n) / row.d;
  const predicted = (row.n * mult + min * reference.rate) / (row.d + min);
  return {
    source,
    key: row.key,
    season: row.year,
    strength: "5on5",
    group: row.group,
    units,
    workload: row.d,
    observed,
    predicted,
    range: [
      Math.max(0, predicted - radius),
      Math.min(mult === 1 ? 1 : Infinity, predicted + radius),
    ],
    grade: null,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2],
    manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8").replace(/^\uFEFF/, ""));
  const data = [2023, 2024, 2025].map((y) =>
    ["skaters", "goalies"].flatMap((k) => rows(dir, y, k, manifest)),
  );
  for (const [key, [units, min, mult]] of Object.entries(supported))
    for (const group of ["F", "D", "G"]) {
      const sets = data.map((a) => a.filter((x) => x.key === key && x.group === group));
      if (!sets[0].length) continue;
      function pairs(i, radius) {
        const prior = sets[i],
          target = new Map(sets[i + 1].map((x) => [x.id, x]));
        const rate =
          (mult * prior.reduce((s, x) => s + x.n, 0)) / prior.reduce((s, x) => s + x.d, 0);
        return prior.flatMap((x) => {
          const p = estimateRate(x, { year: x.year, key, group, rate }, radius),
            next = target.get(x.id);
          if (!p || !next || next.d < min / 2) return [];
          const y = (next.n * mult) / next.d;
          return [
            {
              error: Math.abs(y - p.predicted),
              base: Math.abs(y - rate),
              hit: y >= p.range[0] && y <= p.range[1],
              width: p.range[1] - p.range[0],
            },
          ];
        });
      }
      const e = pairs(0, 1)
        .map((x) => x.error)
        .sort((a, b) => a - b);
      const radius = e[Math.ceil(0.9 * (e.length + 1)) - 1],
        test = pairs(1, radius);
      const avg = (f) => test.reduce((s, r) => s + f(r), 0) / test.length;
      console.log(
        source,
        group,
        key,
        units,
        sets[1].length,
        sets[1].filter((x) => x.d >= min).length,
        test.length,
        ...[
          Math.sqrt(avg((x) => x.base ** 2)),
          Math.sqrt(avg((x) => x.error ** 2)),
          avg((x) => +x.hit),
          avg((x) => x.width),
        ].map((x) => x.toFixed(4)),
      );
    }
}
