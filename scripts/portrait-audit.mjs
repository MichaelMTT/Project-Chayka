/**
 * Which real players of the art folder have a photo the game can show. It reads the same tables with the
 * same reader as the game, and only the picture files those tables name. Nothing is changed.
 *
 *   node scripts/portrait-audit.mjs <art folder> [--source] [--list] [--out report.json]
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { pathToFileURL } from "node:url";
import {
  artFrom,
  faceOf,
  localTeams,
  looksFor,
  plain,
  photoKey,
} from "../src/renderer/sim/franchise/art.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { parseCsv } from "../src/renderer/sim/franchise/importer.mts";

const names = ["clubs", "teams", "players", "nations", "coaches", "ratings"];
const wellNamed = (f) =>
  /^[^\\:]+\.(png|jpe?g)$/i.test(f) && !f.startsWith("/") && !f.split("/").includes("..");

/** Whether a picture can be read to its end, without a picture library */
export function decodes(b) {
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8)
    return b.lastIndexOf(Buffer.from([0xff, 0xd9])) > 0;
  if (b.length < 45 || b.readUInt32BE(0) !== 0x89504e47 || b.toString("latin1", 12, 16) !== "IHDR")
    return false;
  const data = [];
  for (let at = 8; at + 12 <= b.length;) {
    const size = b.readUInt32BE(at),
      kind = b.toString("latin1", at + 4, at + 8);
    if (at + 12 + size > b.length) return false;
    if (kind === "IDAT") data.push(b.subarray(at + 8, at + 8 + size));
    if (kind === "IEND") {
      const [w, h] = [b.readUInt32BE(16), b.readUInt32BE(20)],
        bits = b[24] * ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[b[25]] ?? NaN);
      try {
        if (w > 8192 || h > 8192 || w * h > 16_777_216) return false;
        const raw = zlib.inflateSync(Buffer.concat(data), { maxOutputLength: 134_225_920 }).length;
        return w > 0 && h > 0 && (b[28] ? raw > 0 : raw === h * (1 + Math.ceil((w * bits) / 8)));
      } catch {
        return false;
      }
    }
    at += 12 + size;
  }
  return false;
}
/** "ok", or why the game cannot show the file. A link out of the folder counts as outside. */
export function lookAt(folder, file) {
  if (!wellNamed(file)) return "unsafe path";
  const root = fs.realpathSync(folder);
  try {
    const real = fs.realpathSync(path.join(root, file));
    if (path.relative(root, real).startsWith("..") || path.isAbsolute(path.relative(root, real)))
      return "outside the folder";
    if (fs.statSync(real).size > 32 * 1024 * 1024) return "file too large";
    return decodes(fs.readFileSync(real)) ? "ok" : "damaged file";
  } catch (e) {
    return e.code === "ENOENT" ? "missing file" : "unreadable file";
  }
}
/** Count each complete name and birthday once per league, then once across the pack.
 * Expose no names or paths. Even a non-playable row can be the source for an imported player. */
export function sourceCoverage(rows, art, inspect) {
  const named = new Map();
  for (const r of rows) {
    const id = photoKey(r);
    if (!id || !r.portrait_file) continue;
    if (!named.has(id)) named.set(id, new Set());
    named.get(id).add(r.portrait_file);
  }
  const count = (list) => {
    const result = {
      rows: list.length,
      identities: 0,
      matched: 0,
      unnamed: 0,
      missing: 0,
      ambiguous: 0,
      invalid: 0,
      incomplete: 0,
    };
    const people = new Set();
    for (const r of list) {
      const id = photoKey(r);
      if (!id) {
        result.incomplete++;
        continue;
      }
      if (people.has(id)) continue;
      people.add(id);
      result.identities++;
      const file = art.faces.get(id);
      const candidates = named.get(id);
      if (!file) {
        if (!candidates) result.unnamed++;
        else if ([...candidates].some((f) => !wellNamed(f))) result.invalid++;
        else result.ambiguous++;
        continue;
      }
      const check = inspect(file);
      if (check === "ok") result.matched++;
      else if (check === "missing file") result.missing++;
      else result.invalid++;
    }
    return result;
  };
  const leagues = Map.groupBy(rows, (r) => r.league || "(unlabelled)");
  return {
    total: count(rows),
    byLeague: Object.fromEntries([...leagues].map(([league, list]) => [league, count(list)])),
  };
}
export function audit(folder, { source = false } = {}) {
  const tables = {};
  for (const n of names) {
    const file = path.join(folder, "data", n + ".csv");
    if (fs.existsSync(file)) tables[n] = fs.readFileSync(file, "utf8");
  }
  const art = artFrom(tables);
  const [head = [], ...body] = tables.players ? parseCsv(tables.players) : [];
  const rows = body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
  const named = new Map(), // person -> files
    births = new Map(), // name -> birth dates
    owners = new Map(); // file -> people
  const put = (map, key, v) => map.set(key, (map.get(key) ?? new Set()).add(v));
  for (const r of rows) {
    const name = plain(r.first_name + r.last_name);
    put(births, name, r.birth_date);
    if (!r.portrait_file) continue;
    put(named, name + r.birth_date, r.portrait_file);
    put(owners, r.portrait_file, name + r.birth_date);
  }
  const looks = looksFor(art, 32),
    teams = looks && localTeams(art, looks);
  if (!teams)
    throw Error("The folder has no complete league, so there are no real players to check.");
  const l = createLeague({ ...defaultConfig(), name: "NHL", seed: 1 }, undefined, teams);
  const club = new Map(l.clubs.map((c) => [c.id, `${c.city} ${c.nickname}`]));
  const people = Object.values(l.players);
  const real = people.filter((p) => p.real);
  const seen = new Map();
  const inspect = (file) => {
    if (!seen.has(file)) seen.set(file, lookAt(folder, file));
    return seen.get(file);
  };
  const players = real.map((p) => {
    const file = faceOf(art, p),
      id = plain(p.name) + p.birth;
    if (file) inspect(file);
    const candidates = named.get(id);
    const candidate = candidates?.values().next().value;
    const status =
      candidates?.size > 1
        ? "more than one photo"
        : owners.get(candidate)?.size > 1
          ? "photo of several people"
          : candidate && !wellNamed(candidate)
            ? "unsafe path"
            : candidate && !file
              ? "ambiguous identity"
              : !file
                ? births.has(plain(p.name)) && !births.get(plain(p.name)).has(p.birth)
                  ? "other birth date"
                  : births.has(plain(p.name))
                    ? "no photo named"
                    : "not in the table"
                : seen.get(file) !== "ok"
                  ? seen.get(file)
                  : "photo";
    return {
      name: p.name,
      birth: p.birth,
      club: club.get(p.clubId),
      league: p.status === "minors" ? "AHL" : "NHL",
      status,
      ...(file && { file }),
    };
  });
  const count = (list, by) => {
    const out = {};
    for (const x of list) {
      const row = (out[by(x)] ??= { players: 0, photo: 0 });
      row.players++;
      if (x.status === "photo") row.photo++;
    }
    return out;
  };
  const used = new Set(players.map((p) => p.file).filter(Boolean));
  return {
    summary: {
      ...(source && { source: sourceCoverage(rows, art, inspect) }),
      realPlayers: real.length,
      inventedPlayers: people.length - real.length,
      byStatus: players.reduce((o, p) => ({ ...o, [p.status]: (o[p.status] ?? 0) + 1 }), {}),
      photosNamed: owners.size,
      photosNotUsedByThisLeague: [...owners.keys()].filter((f) => !used.has(f)).length,
      photosOfSeveralPeople: [...owners.values()].filter((o) => o.size > 1).length,
      namesWithSeveralBirthDates: [...births.values()].filter((b) => b.size > 1).length,
      byLeague: count(players, (p) => p.league),
      byClub: count(players, (p) => p.club),
    },
    players: players.sort((a, b) => a.club.localeCompare(b.club) || a.name.localeCompare(b.name)),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [folder, ...rest] = process.argv.slice(2);
  if (!folder) throw Error("Name the art folder.");
  const { summary, players } = audit(folder, { source: rest.includes("--source") });
  const { byClub, ...top } = summary;
  console.log(JSON.stringify(top, null, 2));
  console.table(byClub);
  if (rest.includes("--list"))
    console.table(
      players
        .filter((p) => p.status !== "photo")
        .map(({ name, birth, club, league, status }) => ({ name, birth, club, league, status })),
    );
  const at = rest.indexOf("--out");
  if (at >= 0) fs.writeFileSync(rest[at + 1], JSON.stringify({ summary }, null, 2), { flag: "wx" });
}
