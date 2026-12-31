import { cacheDirectory } from "./nhl-roster-refresh.mjs";
// Private, offline, noncommercial analysis only. Credit MoneyPuck.com.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { artRows } from "../src/renderer/sim/franchise/art.mts";

const [input, output] = process.argv.slice(2);
assert(
  input && output,
  "Pass a supplied directory of three listed MoneyPuck CSVs or a dated JSON export, then a new output file",
);
const base = "https://www.moneypuck.com/moneypuck/playerData/";
const paths = [
  "playerBios/allPlayersLookup.csv",
  "seasonSummary/2026/regular/skaters.csv",
  "seasonSummary/2026/regular/goalies.csv",
];
const files = fs.statSync(input).isDirectory()
  ? paths.map((s) => {
      const file = path.join(input, path.basename(s));
      return {
        url: base + s,
        modified: fs.statSync(file).mtime.toISOString(),
        rows: artRows(fs.readFileSync(file, "utf8")).filter(
          (x) => s === paths[0] || x.situation === "all",
        ),
      };
    })
  : JSON.parse(fs.readFileSync(input, "utf8")).files;
const players = new Map();
assert.equal(files.length, 3);
for (const [i, f] of files.entries()) {
  assert.equal(f.url, base + paths[i]);
  assert(
    Date.parse(f.retrieved ?? f.modified) < Date.parse("2026-12-31T05:00:00Z"),
    "Export beyond snapshot cutoff",
  );
  assert(f.rows.length);
  for (const r of f.rows) {
    assert(/^\d+$/.test(r.playerId));
    const id = "nhl:player:" + r.playerId;
    const p = players.get(id) ?? { id };
    const kind = i ? "stats" : "bio";
    assert(!p[kind], "Duplicate " + kind + " for " + id);
    if (i) assert(r.season === "2026" && r.situation === "all");
    p[kind] = r;
    players.set(id, p);
  }
}
const payload = {
  credit: "MoneyPuck.com • https://www.moneypuck.com/data.htm • noncommercial use with credit",
  season: "2026-27",
  sources: files.map(({ rows, ...f }) => ({ ...f, count: rows.length })),
  players: [...players.values()],
};
const manifest = {
  schema: 1,
  sha256: createHash("sha256").update(JSON.stringify(payload)).digest("hex"),
};
await cacheDirectory(path.dirname(path.resolve(output)));
fs.writeFileSync(output, JSON.stringify({ manifest, payload }), { flag: "wx" });
const check = JSON.parse(fs.readFileSync(output, "utf8"));
assert.equal(
  createHash("sha256").update(JSON.stringify(check.payload)).digest("hex"),
  manifest.sha256,
);
console.log(
  payload.credit,
  payload.sources.map((s) => s.count),
  payload.players.filter((p) => p.bio && p.stats).length,
  manifest.sha256,
);
