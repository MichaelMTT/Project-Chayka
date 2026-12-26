// Offline preparation from a Blue-Line JSON profile export. No save reader or runtime dependency.
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../src/renderer/sim/franchise/importer.mts";
import { plain } from "../src/renderer/sim/franchise/art.mts";
const [source, folder = "Chayka Assets"] = process.argv.slice(2);
if (!source) throw Error("Provide a Blue-Line profiles JSON export.");
const { players } = JSON.parse(fs.readFileSync(source, "utf8"));
const key = (name, birth, portrait) => [plain(name), birth, portrait].join("|");
const profiles = new Map();
for (const p of players) {
  if (!p.bio?.attributes || !p.name) continue;
  const id = key(p.name, p.bio.birth, p.portraitId);
  profiles.set(id, profiles.has(id) ? null : p.bio);
}
const data = path.join(folder, "data");
const [header, ...rows] = parseCsv(fs.readFileSync(path.join(data, "players.csv"), "utf8"));
const records = [];
for (const row of rows) {
  const r = Object.fromEntries(header.map((k, i) => [k, row[i]]));
  if (plain(r.league ?? "") !== "nhl" || r.legend === "1") continue;
  const bio = profiles.get(key(r.first_name + r.last_name, r.birth_date, r.portrait_id));
  if (!bio) throw Error("Missing or ambiguous profile for " + r.first_name + " " + r.last_name);
  records.push({
    game_id: r.game_id,
    birth_date: r.birth_date,
    portrait_id: r.portrait_id,
    overall: bio.overall,
    hand: bio.hand,
    ...bio.attributes,
  });
}
if (!records.length) throw Error("No NHL profiles.");
const columns = [...new Set(records.flatMap(Object.keys))];
const lines = [columns, ...records.map((r) => columns.map((k) => r[k] ?? ""))];
if (lines.flat().some((v) => /[",\r\n]/.test(String(v)))) throw Error("Unexpected CSV field.");
fs.writeFileSync(
  path.join(data, "ratings.csv"),
  lines.map((row) => row.join(",")).join("\n") + "\n",
);
console.log(records.length, "local profiles written");
