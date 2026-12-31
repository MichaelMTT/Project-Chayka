import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

import reader from "../src/main/chayka-art-pack.cjs";
import { nhlClubs } from "./nhl-roster-refresh.mjs";
const cutoff = "2026-12-30",
  season = 20262027;
export function validateTeams(rows) {
  assert.equal(rows.length, 32);
  assert.equal(new Set(rows.map((x) => x.teamAbbrev.default)).size, 32);
  assert(
    rows.every(
      (x) => x.date === cutoff && x.seasonId === season && /^[A-Z]{3}$/.test(x.teamAbbrev.default),
    ),
  );
}
export async function nhl(dir, pack) {
  const source = reader.readPackFile(pack);
  assert(source, "Invalid offline NHL asset pack");
  const { manifest, payload } = source;
  assert.deepEqual(
    payload.clubs.map((c) => c.code).sort(),
    [...nhlClubs].sort(),
    "Expected all 32 NHL clubs",
  );
  assert.equal(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(
      new Date(manifest.createdAt),
    ),
    cutoff,
  );
  const cache = path.join(dir, "nhl-20261230");
  function get(route) {
    const file = path.join(cache, route.replaceAll("/", "-") + ".json");
    if (!fs.existsSync(file)) return;
    const record = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(record.url, "https://api-web.nhle.com/v1/" + route);
    assert(Date.parse(record.retrieved) < Date.parse("2026-12-31T05:00:00Z"));
    return record;
  }
  const table = get("standings/" + cutoff);
  if (!table) return { inputManifest: manifest, payload };
  validateTeams(table.data.standings);
  const clubs = [];
  for (const t of table.data.standings) {
    const id = t.teamAbbrev.default;
    const match = payload.clubs.find((c) => c.code === id);
    assert(match);
    const club = {
      ...match,
      division: t.divisionName,
      conference: t.conferenceName,
      points: t.points,
      games: t.gamesPlayed,
    };
    const record = get("club-stats/" + id + "/" + season + "/2");
    if (record) {
      const { url, retrieved, data } = record;
      assert.equal(Number(data.season), season);
      assert.equal(Number(data.gameType), 2);
      const rows = [...data.skaters, ...data.goalies];
      assert(rows.every((p) => Number.isSafeInteger(p.playerId)));
      club.stats = { url, retrieved, rows };
    }
    clubs.push(club);
  }
  return {
    url: table.url,
    retrieved: table.retrieved,
    inputManifest: manifest,
    payload: { ...payload, clubs },
  };
}
