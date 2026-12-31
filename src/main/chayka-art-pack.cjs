const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

// Both the offline league importer and the desktop picker verify the same schema and digest.
function readPackFile(file) {
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.size > 12_000_000) return null;
  const { manifest, payload } = JSON.parse(fs.readFileSync(file, "utf8"));
  const sha = digest(payload);
  if (
    payload.schema === 1 &&
    payload.provider === "nhl-api" &&
    payload.league === "NHL" &&
    manifest.schema === 1 &&
    Number.isFinite(Date.parse(manifest.createdAt)) &&
    manifest.sha256 === sha &&
    Array.isArray(payload.players) &&
    payload.players.length <= 10000 &&
    Array.isArray(payload.clubs) &&
    payload.players.every(
      (p) => Number.isSafeInteger(p.nhlId) && p.nhlId > 0 && Array.isArray(p.observations),
    )
  ) {
    return { manifest, payload, file, bytes: info.size };
  }

  return null;
}

function readPack(directory) {
  let entries;
  try {
    entries = fs
      .readdirSync(directory)
      .filter((name) => /^nhl-pack-v1-\d{17}-[\da-f]{64}\.json$/.test(name))
      .sort()
      .reverse();
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  for (const name of entries) {
    try {
      const file = path.join(directory, name);
      const result = readPackFile(file);
      if (result && name.endsWith(result.manifest.sha256 + ".json")) return result;
    } catch {
      // A damaged or incomplete snapshot leaves the prior verified version available.
    }
  }
  return null;
}
function artworkMetadata(directory) {
  const pack = readPack(directory);
  if (!pack) return null;
  const { manifest, payload } = pack;
  return {
    asOf: manifest.createdAt.slice(0, 10),
    sha256: manifest.sha256,
    localBindings: Array.isArray(payload.localBindings)
      ? payload.localBindings
          .slice(0, 2000)
          .filter(
            (b) =>
              Number.isSafeInteger(b?.nhlId) &&
              /^\d+$/.test(b.gameId) &&
              typeof b.originalKey === "string" &&
              b.originalKey.length <= 140,
          )
          .map(({ nhlId, gameId, originalKey }) => ({ nhlId, gameId, originalKey }))
      : [],
    players: payload.players.flatMap((p) => {
      const active = p.observations.filter((o) => o?.kind === "roster");
      if (active.length !== 1) return [];
      const { name, birthDate } = active[0];
      if (
        typeof name !== "string" ||
        name.length > 120 ||
        typeof birthDate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)
      )
        return [];
      return [{ nhlId: p.nhlId, name, birthDate }];
    }),
  };
}
module.exports = { readPackFile, readPack, digest, artworkMetadata };
