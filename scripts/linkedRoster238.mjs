// Local private calibration only. MoneyPuck.com regular 5v5, 2025-26.
// No raw observations, portraits or individual output files written here.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { artFrom, localTeams, looksFor, plain } from "../src/renderer/sim/franchise/art.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { parseCsv } from "../src/renderer/sim/franchise/importer.mts";
import { rows } from "./firstRates238.mjs";
export function supplied(folder, dir) {
  const art = artFrom(
    Object.fromEntries(
      ["teams", "clubs", "players", "ratings", "coaches", "nations"].map((k) => [
        k,
        readFileSync(join(folder, k + ".csv"), "utf8"),
      ]),
    ),
  );
  const teams = localTeams(art, looksFor(art, 32));
  if (teams?.length !== 32) throw Error("No complete opening roster");
  const l = createLeague({ ...defaultConfig(), seed: 23844 }, undefined, teams, art.freeAgents);
  const read = (k) => JSON.parse(readFileSync(join(dir, k), "utf8").replace(/^\uFEFF/, ""));
  const bio = readFileSync(join(dir, "allPlayersLookup.csv"));
  if (createHash("sha256").update(bio).digest("hex") !== read("bios.json").sha256.toLowerCase())
    throw Error("Unverified identities");
  const [header, ...data] = parseCsv(bio.toString("utf8").replace(/^\uFEFF/, ""));
  const field = (r, k) => r[header.indexOf(k)];
  const key = (name, birth) => plain(name) + "|" + birth;
  const unique = (list, fn) => {
    const m = new Map();
    for (const p of list) {
      const k = fn(p);
      m.set(k, m.has(k) ? null : p);
    }
    return m;
  };
  const ids = unique(data, (r) => field(r, "playerId"));
  const byBio = unique(data, (r) => key(field(r, "name"), field(r, "birthDate")));
  const players = unique(Object.values(l.players), (p) => key(p.name, p.birth));
  const records = new Map(),
    all = rows(dir, 2025, "skaters", read("manifest.json")).filter(
      (r) => r.key === "skater.shotVolume",
    );
  for (const group of ["F", "D"]) {
    const a = all.filter((x) => x.group === group);
    const mu = a.reduce((s, r) => s + 3600 * r.n, 0) / a.reduce((s, r) => s + r.d, 0);
    const linked = [];
    for (const r of a) {
      if (r.d < 18000) continue;
      const b = ids.get(r.id);
      if (!b) continue;
      const k = key(field(b, "name"), field(b, "birthDate")),
        p = players.get(k);
      if (
        !p?.real ||
        p.estimatedBirth ||
        p.position === "G" ||
        byBio.get(k) !== b ||
        group !== (p.position.endsWith("D") ? "D" : "F")
      )
        continue;
      linked.push({
        p,
        r,
        rate: (3600 * r.n + 18000 * mu) / (r.d + 18000),
        legacy: p.ratings.shooting,
      });
    }
    const rank = (z, k) =>
      linked.reduce((s, t) => s + (t[k] < z[k] ? 1 : t[k] === z[k] ? 0.5 : 0), 0) / linked.length;
    for (const z of linked)
      records.set(z.p.id, {
        identity: z.p.name + "|" + z.p.birth,
        group,
        source: "MoneyPuck.com",
        seconds: z.r.d,
        year: 2025,
        percentile: rank(z, "rate"),
        legacyPercentile: rank(z, "legacy"),
      });
    console.log(
      "MoneyPuck.com",
      group,
      "snapshot, supported, matched",
      a.length,
      a.filter((x) => x.d >= 18000).length,
      linked.length,
    );
  }
  return { l, records };
}
