import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { unofficialIndex, kindOf } from "../src/renderer/sim/franchise/unofficial.mts";
import { backgroundSeason } from "../src/renderer/sim/franchise/backgroundRounds.mts";
import { artRows, plain } from "../src/renderer/sim/franchise/art.mts";

const [assets, output, exe] = process.argv.slice(2);
const folder = fs.realpathSync(assets),
  dir = path.resolve(output),
  electron = fs.realpathSync(exe);
const root = fileURLToPath(new URL("../", import.meta.url));
for (let p = dir; ; p = path.dirname(p)) {
  assert(
    !fs.existsSync(path.join(p, ".git")) && p !== folder,
    "Use a fresh private directory outside Git and assets",
  );
  if (p === path.dirname(p)) break;
}
const source = Object.fromEntries(
  ["teams", "players"].map((k) => [
    k,
    fs.readFileSync(path.join(folder, "data", k + ".csv"), "utf8"),
  ]),
);
const { leagues, rejected } = unofficialIndex(source);
const data = leagues.map((w) => {
  const l = { date: "2027-03-28", season: 2026, config: { seed: 47 } };
  const sim = backgroundSeason(l, w);
  assert(sim.table.every((r) => r.gp === sim.games));
  assert.deepEqual(sim.table, backgroundSeason(JSON.parse(JSON.stringify(l)), w).table);
  return {
    name: w.name,
    id: w.id,
    kind: kindOf(w.name),
    games: sim.games,
    clubs: w.clubs.map((c) => ({
      id: c.id,
      name: c.name,
      localName: c.localName,
      players: c.players.length,
    })),
  };
});
const playerRows = artRows(source.players);
const main = ["NHL", "AHL"].map((name) => ({
  name,
  kind: "Career",
  clubs: artRows(source.teams)
    .filter((t) => plain(t.league) === plain(name) && !t.name.includes("All-Stars"))
    .map((t) => ({
      name: t.name,
      id: "team/" + t.team_id,
      players: playerRows.filter(
        (p) => p.team === t.name && plain(p.league) === plain(name) && p.legend !== "1",
      ).length,
    })),
}));
const pack = {
  schema: 1,
  season: 2026,
  folder,
  rejected,
  inputs: Object.fromEntries(
    Object.entries(source).map(([k, v]) => [k, createHash("sha256").update(v).digest("hex")]),
  ),
  fields: [...main, ...data],
};
const launcher = path.join(root, "scripts", "unofficial-local.cjs");
for (const s of [electron, launcher]) assert(!/[%!"\r\n]/.test(s));
fs.mkdirSync(dir);
fs.writeFileSync(path.join(dir, "pack.json"), JSON.stringify(pack, null, 2));
fs.writeFileSync(
  path.join(dir, "Launch Unofficial.cmd"),
  '@echo off\r\n"' +
    electron +
    '" "' +
    launcher +
    '" "%~dp0pack.json"\r\nif errorlevel 1 pause\r\n',
);
console.table(
  pack.fields.map((w) => ({
    name: w.name,
    clubs: w.clubs.length,
    players: w.clubs.reduce((n, c) => n + c.players, 0),
  })),
);
