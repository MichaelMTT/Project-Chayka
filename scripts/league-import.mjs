import { cacheDirectory } from "./nhl-roster-refresh.mjs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { artRows, plain, photoKey } from "../src/renderer/sim/franchise/art.mts";
import { verifiedName } from "../src/renderer/sim/franchise/realLeagues.mts";
import { knownNhl, knownAhl } from "../src/renderer/sim/franchise/affiliateClubs.mts";
import { pages, sources, status } from "./league-probe.mjs";
import { directory } from "./league-directory.mjs";
import { nhl } from "./league-nhl.mjs";

const [dir, data, pack] = process.argv.slice(2);
assert(
  dir,
  "Supply external output directory, local data directory and optional NHL pack. Use --verify as second argument to reopen.",
);
const file = path.join(dir, "league-20261230-v1.json");
const sha = (s) => createHash("sha256").update(s).digest("hex");
function verify() {
  const { manifest, payload } = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(manifest.schema, 1);
  assert.equal(manifest.sha256, sha(JSON.stringify(payload)));
  console.table(payload.coverage);
  console.log(manifest.sha256);
}
if (data === "--verify") {
  verify();
  process.exit(0);
}
await cacheDirectory(path.resolve(dir));
const inputs = {};
function read(name) {
  const bytes = fs.readFileSync(path.join(data, name + ".csv"));
  inputs[name] = sha(bytes);
  return artRows(bytes.toString("utf8"));
}
const registry = read("leagues"),
  teams = read("teams"),
  players = read("players"),
  staff = read("coaches");
const map = {
  0: "nhl",
  1: "ahl",
  2: "shl",
  3: "liiga",
  4: "del",
  5: "elh",
  6: "nl",
  7: "ice",
  8: "ha",
  11: "ohl",
  12: "qmjhl",
  13: "whl",
  15: "echl",
  27: "pwhl",
};
const d = await pages(dir),
  official = directory(d);
const nhlPack = pack ? await nhl(dir, pack) : undefined;
const local = {},
  coverage = [];
const safe = (f) =>
  /^(logos|portraits)\/[^:\\]+\.(png|jpe?g)$/i.test(f) && !f.split("/").includes("..")
    ? f
    : undefined;
const seen = new Set();
for (const r of registry) {
  const id = map[r.league_id];
  if (!id) continue;
  const clubs = (local[id] = []);
  for (const t of teams.filter((t) => plain(t.league) === plain(r.name))) {
    if (id === "nhl" && !knownNhl(t.name)) continue;
    if (id === "ahl" && !knownAhl(t.name)) continue;
    const name = ["nhl", "ahl"].includes(id) ? t.name : verifiedName(r.name, t.name);
    if (!name) continue;
    const key = id + ":club:" + plain(name);
    assert(!seen.has(key), key);
    seen.add(key);
    const roster = players
      .filter(
        (p) =>
          p.legend !== "1" &&
          plain(p.league) === plain(r.name) &&
          plain(p.team) === plain(t.name) &&
          photoKey(p),
      )
      .map((p) => ({
        id: "local:player:" + p.game_id,
        name: p.first_name + " " + p.last_name,
        birth: p.birth_date,
        position: p.position,
        number: p.jersey,
        portrait: safe(p.portrait_file),
      }));
    clubs.push({
      id:
        id === "nhl"
          ? (nhlPack?.payload.clubs.find((c) => plain(c.name) === plain(name))?.id ?? key)
          : key,
      localId: t.team_id,
      name,
      alias: t.name,
      logo: safe(t.logo_file),
      roster,
    });
  }
}
const marks = {
  shl: d.shl?.images.find((a) => a[0] === "SHL logo")?.[1],
  echl: d.echl?.images.find((a) => a[0] === "ECHL")?.[1],
  del: d.del?.images.find((a) => a[0] === "PENNY-DEL")?.[1],
  ice: d.ice?.images.find((a) => a[0] === "win2day ICE Hockey League")?.[1],
  ha: d.ha?.images.find((a) => a[0] === "Logo")?.[1],
  ushl: d.ushl?.images.find((a) => a[0] === "USHL")?.[1],
  pwhl: d.pwhl?.images.find((a) => a[1].includes("PWHL_Logo_Logotype"))?.[1],
  mestis: d.mestis?.images.find((a) => a[1].includes("/liiga_logo."))?.[1],
};
for (const id of [...Object.values(map), "ncaa", "ushl", "mestis"]) {
  const a = local[id] ?? [],
    b = id === "nhl" ? (nhlPack?.payload.clubs ?? []) : (official[id] ?? []);
  coverage.push({
    id,
    localTeams: a.length,
    localRows: a.flatMap((c) => c.roster).length,
    localLogos: a.filter((c) => c.logo).length,
    teams: b.length,
    listed:
      id === "nhl"
        ? (nhlPack?.payload.coverage.active ?? 0)
        : b.flatMap((c) => c.roster ?? []).length,
    logos: b.filter((c) => c.logo).length,
  });
}
const payload = {
  season: "2026-27",
  cutoff: "2026-12-30 America/New_York",
  rights: "Private diagnostic only. No redistribution clearance or rights/contract inference.",
  inputs,
  registry: registry.map((r) => ({
    id: r.league_id,
    name: r.name,
    key: r.key,
    league: map[r.league_id],
    logo: safe(r.logo_file),
  })),
  sources,
  status,
  observations: Object.fromEntries(
    Object.entries(d).map(([k, { url, retrieved }]) => [k, { url, retrieved }]),
  ),
  local,
  staff: staff.map((t) => ({
    team: t.team,
    name: t.first_name + " " + t.last_name,
    portrait: safe(t.portrait_file),
  })),
  official,
  marks,
  nhlPack,
  shlLeaders: d.swestats?.rows.slice(1),
  coverage,
};
const manifest = { schema: 1, sha256: sha(JSON.stringify(payload)) };
if (fs.existsSync(file)) {
  assert.equal(
    JSON.parse(fs.readFileSync(file, "utf8")).manifest.sha256,
    manifest.sha256,
    "Choose a new folder for changed inputs",
  );
} else fs.writeFileSync(file, JSON.stringify({ manifest, payload }), { flag: "wx" });
verify();
