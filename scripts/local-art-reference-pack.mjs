import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { artFrom, artRows, faceOf, photoKey, plain } from "../src/renderer/sim/franchise/art.mts";
import { fillLocalPhotos } from "../src/renderer/sim/franchise/localPhotos.mts";
import { matchNhlPhotos } from "../src/renderer/sim/franchise/nhlPhotos.mts";
import { cacheDirectory } from "./nhl-roster-refresh.mjs";
import metadata from "../src/main/chayka-art-pack.cjs";

const tables = ["players", "teams", "clubs", "coaches", "leagues", "portraits", "portrait_index"];
const bucket = (map, key, item) => {
  if (!key) return;
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(item);
};

export function auditLocalArtwork(folder, pack) {
  const root = fs.realpathSync(folder);
  const contains = (candidate) => {
    const rel = path.relative(root, candidate);
    return rel && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
  };
  const hashes = {};
  const data = Object.fromEntries(
    tables.flatMap((name) => {
      try {
        const actual = fs.realpathSync(path.join(root, "data", name + ".csv"));
        if (!contains(actual)) return [];
        const input = fs.readFileSync(actual);
        hashes[name + ".csv"] = createHash("sha256").update(input).digest("hex");
        return [[name, input.toString("utf8")]];
      } catch (e) {
        if (e.code === "ENOENT") return [];
        throw e;
      }
    }),
  );
  if (!data.players || !data.teams || !data.leagues)
    throw Error("Missing supplied player, team or league index");
  const counts = new Map(),
    stats = new Map();
  const row = (label) => {
    label ||= "(unlabelled)";
    if (!counts.has(label))
      counts.set(label, {
        label,
        players: 0,
        portraits: 0,
        playerConflicts: 0,
        teams: 0,
        logos: 0,
        teamConflicts: 0,
        leagueMarks: 0,
        coaches: 0,
        coachPortraits: 0,
      });
    return counts.get(label);
  };
  const fileOK = (file) => {
    if (
      !file ||
      !/^[^\\:]+\.(png|jpe?g)$/i.test(file) ||
      file.startsWith("/") ||
      file.split("/").includes("..")
    )
      return false;
    if (!stats.has(file)) {
      let valid = false;
      try {
        const actual = fs.realpathSync(path.resolve(root, file));
        valid = !!contains(actual) && fs.statSync(actual).isFile();
      } catch {}
      stats.set(file, valid);
    }
    return stats.get(file);
  };
  const players = artRows(data.players),
    teams = artRows(data.teams),
    coaches = artRows(data.coaches);
  const art = fillLocalPhotos(artFrom(data), data);
  const byKey = new Map(),
    byId = new Map(),
    owners = new Map(),
    teamLabels = new Map(),
    coachNames = new Map();
  for (const p of players) {
    const name = photoKey(p);
    if (name && p.game_id) {
      bucket(byKey, name, p.game_id);
      bucket(byId, p.game_id, name);
    }
    if (name && p.portrait_file) bucket(owners, p.portrait_file.toLowerCase(), name);
  }
  for (const t of teams) bucket(teamLabels, plain(t.name ?? ""), t.league);
  for (const c of coaches) {
    const k = plain((c.first_name ?? "") + (c.last_name ?? ""));
    if (k && c.portrait_file) bucket(coachNames, k, c.portrait_file.toLowerCase());
  }
  const misses = [],
    collisions = [];
  const conflict = (p, k, file) =>
    byKey.get(k)?.size > 1 ||
    byId.get(p.game_id)?.size > 1 ||
    (file && owners.get(file.toLowerCase())?.size > 1);
  for (const p of players) {
    const group = row(p.league),
      k = photoKey(p),
      file = k && art.faces.get(k);
    group.players++;
    const ambiguous = conflict(p, k, file || p.portrait_file);
    if (ambiguous) group.playerConflicts++;
    if (!ambiguous && fileOK(file)) group.portraits++;
    else if (k) {
      const entry = {
        league: group.label,
        id: p.game_id,
        name: p.first_name + " " + p.last_name,
        birth: p.birth_date,
        team: p.team,
        status: ambiguous ? "ambiguous" : !file ? "unmapped" : "file unavailable",
      };
      misses.push(entry);
      if (ambiguous) collisions.push(entry);
    }
  }
  const links = pack ? matchNhlPhotos(art, data.players, pack, data.portraits) : null;
  const nhlGaps = [];
  let activePortraits = 0;
  for (const p of pack?.players ?? []) {
    const file = faceOf(art, { name: p.name, birth: p.birthDate });
    const unsafe =
      byKey.get(plain(p.name) + p.birthDate)?.size > 1 ||
      (file && owners.get(file.toLowerCase())?.size > 1);
    if (!unsafe && fileOK(file)) activePortraits++;
    else
      nhlGaps.push({
        nhlId: p.nhlId,
        name: p.name,
        birth: p.birthDate,
        status: unsafe ? "ambiguous" : file ? "file unavailable" : "unmapped",
      });
  }
  const clubGaps = [];
  for (const t of teams) {
    const group = row(t.league);
    group.teams++;
    const ambiguous = teamLabels.get(plain(t.name ?? ""))?.size > 1;
    if (ambiguous) group.teamConflicts++;
    // Stable source row is checked independently, even when the application's name-only lookup would be ambiguous.
    if (fileOK(t.logo_file)) group.logos++;
    else clubGaps.push({ league: group.label, id: t.team_id, name: t.name });
  }
  const leagueMarks = [];
  for (const l of artRows(data.leagues)) {
    const present = fileOK(l.logo_file);
    if (present) row(l.name).leagueMarks++;
    else row(l.name);
    leagueMarks.push({
      name: l.name,
      key: l.key,
      id: l.league_id,
      present,
      reference: l.logo_file || null,
    });
  }
  for (const c of coaches) {
    const labels = teamLabels.get(plain(c.team ?? ""));
    const group = row(labels?.size === 1 ? [...labels][0] : "(coach team unlinked)");
    group.coaches++;
    const key = plain((c.first_name ?? "") + (c.last_name ?? ""));
    if (labels?.size === 1 && coachNames.get(key)?.size === 1 && fileOK(c.portrait_file))
      group.coachPortraits++;
  }
  const localPortraitIndex = artRows(data.portrait_index);
  return {
    schema: 1,
    source: root,
    rights: "user-supplied-local-only",
    indexSha256: hashes,
    leagueMarks,
    groups: [...counts.values()].sort((a, b) => a.label.localeCompare(b.label)),
    indexedPortraitRows: localPortraitIndex.length,
    checkedPaths: stats.size,
    activeNhl: links && { ...links, localFiles: activePortraits, gaps: nhlGaps },
    clubGaps,
    collisions,
    misses,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [source, parent, nhlDir, bindingFile] = process.argv.slice(2);
    if (!source || !parent)
      throw Error(
        "Usage: node scripts/local-art-reference-pack.mjs <art folder> <absolute output parent> [offline NHL metadata folder]",
      );
    const storage = await cacheDirectory(parent);
    const prior = nhlDir ? metadata.readPack(nhlDir) : null;
    if (nhlDir && !prior) throw Error("No verified NHL snapshot");
    const supplied = bindingFile ? JSON.parse(fs.readFileSync(bindingFile, "utf8")) : [];
    if (bindingFile && (!prior || !Array.isArray(supplied)))
      throw Error("Bindings require a verified NHL snapshot");
    const root = fs.realpathSync(source);
    const local = artRows(fs.readFileSync(path.join(root, "data", "players.csv"), "utf8"));
    const seen = new Set();
    const localBindings = supplied.map((b) => {
      const matches = local.filter(
        (p) =>
          p.game_id === b.gameId &&
          p.first_name + " " + p.last_name === b.localName &&
          p.birth_date === b.localBirth &&
          p.team === b.localTeam &&
          p.portrait_file,
      );
      const official = prior.payload.players
        .find((p) => p.nhlId === b.nhlId)
        ?.observations.filter((o) => o.kind === "roster");
      if (
        matches.length !== 1 ||
        official?.length !== 1 ||
        official[0].club !== b.nhlClub ||
        official[0].name !== b.officialName ||
        official[0].birthDate !== b.officialBirth ||
        seen.has(b.nhlId) ||
        !b.evidence
      )
        throw Error("Unverified local binding for " + b.nhlId);
      seen.add(b.nhlId);
      return { nhlId: b.nhlId, gameId: b.gameId, originalKey: photoKey(matches[0]) };
    });
    const pack = prior && metadata.artworkMetadata(nhlDir);
    if (pack && localBindings.length) pack.localBindings = localBindings;
    const report = auditLocalArtwork(source, pack);
    report.reviewedBindings = supplied;
    const target = fs.mkdtempSync(path.join(storage, "Chayka-Local-Leagues-"));
    fs.symlinkSync(report.source, path.join(target, "Chayka Assets"), "junction");
    if (prior && localBindings.length) {
      const directory = path.join(target, "NHL Metadata");
      fs.mkdirSync(directory);
      const payload = { ...prior.payload, localBindings };
      const sha256 = metadata.digest(payload);
      const manifest = { ...prior.manifest, sha256 };
      const stamp = manifest.createdAt.replace(/\D/g, "");
      fs.writeFileSync(
        path.join(directory, "nhl-pack-v1-" + stamp + "-" + sha256 + ".json"),
        JSON.stringify({ manifest, payload }) + "\n",
        { flag: "wx" },
      );
    }
    const json = JSON.stringify(report, null, 2) + "\n";
    fs.writeFileSync(path.join(target, "coverage.json"), json, { flag: "wx" });
    const fields = Object.keys(report.groups[0]);
    fs.writeFileSync(
      path.join(target, "coverage.csv"),
      [
        fields.join(","),
        ...report.groups.map((r) => fields.map((field) => JSON.stringify(r[field])).join(",")),
      ].join("\n") + "\n",
      { flag: "wx" },
    );
    console.log(
      JSON.stringify(
        {
          directory: target,
          bytes: Buffer.byteLength(json),
          groups: report.groups.length,
          checkedPaths: report.checkedPaths,
          activeNhl: report.activeNhl && {
            total: report.activeNhl.total,
            localFiles: report.activeNhl.localFiles,
            gaps: report.activeNhl.gaps.length,
          },
        },
        null,
        2,
      ),
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
