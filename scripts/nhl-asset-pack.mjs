import { createHash, randomUUID } from "node:crypto";
import { lstat, readFile, readdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { parseCsv } from "../src/renderer/sim/franchise/importer.mts";
import {
  cacheDirectory,
  nhlClubs,
  officialImage,
  officialJsonResponse,
  refresh,
} from "./nhl-roster-refresh.mjs";

const league = "NHL";
const provider = "nhl-api";
const standingsUrl = "https://api-web.nhle.com/v1/standings/now";
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const displayName = (name) => (typeof name === "string" ? name : name?.default);
const identity = (name, birthDate) =>
  name?.trim() && birthDate ? name.normalize("NFC").toLowerCase().trim() + "|" + birthDate : null;

function localIndex(csv) {
  const [columns, ...rows] = parseCsv(csv);
  const byKey = new Map(),
    byId = new Map();
  for (const row of rows) {
    const at = (column) => row[columns?.indexOf(column)] ?? "";
    if (at("legend") === "1") continue;
    const key = identity(at("first_name") + " " + at("last_name"), at("birth_date"));
    const id = at("game_id");
    if (!key || !/^\d+$/.test(id)) continue;
    const entry = { id, file: at("portrait_file") || null };
    byKey.set(key, [...(byKey.get(key) ?? []), entry]);
    const names = byId.get(id) ?? new Set();
    names.add(key);
    byId.set(id, names);
  }
  return { byKey, byId };
}

export function normalizeClubs(payload) {
  const rows = payload?.standings;
  if (!Array.isArray(rows)) throw Error("Missing NHL standings");
  const clubs = new Map();
  for (const row of rows) {
    const code = displayName(row.teamAbbrev);
    const name = displayName(row.teamName);
    if (!nhlClubs.includes(code) || !name || clubs.has(code)) throw Error("Invalid NHL club row");
    clubs.set(code, {
      id: "nhl:club:" + code,
      code,
      name,
      logo: officialImage(row.teamLogo) ?? null,
    });
  }
  if (clubs.size !== nhlClubs.length) throw Error("Incomplete NHL club list");
  return [...clubs.values()].sort((a, b) => a.code.localeCompare(b.code));
}

async function availableImage(root, file) {
  if (!root || !file || !/\.(png|jpe?g)$/i.test(file)) return false;
  try {
    const resolved = await realpath(join(root, file));
    const rel = relative(root, resolved);
    return !!rel && !rel.startsWith("..") && !isAbsolute(rel) && (await stat(resolved)).isFile();
  } catch {
    return false;
  }
}

export async function buildPack({
  roster,
  prospects,
  clubs,
  clubSource,
  localCsv = "",
  localRoot,
}) {
  const index = localIndex(localCsv);
  const players = new Map();
  for (const snapshot of [roster, prospects]) {
    for (const club of snapshot.teams) {
      for (const player of club.players) {
        const id = "nhl:player:" + player.id;
        const person = players.get(id) ?? { id, nhlId: player.id, observations: [] };
        person.observations.push({
          kind: snapshot.kind,
          club: club.team,
          asOf: club.fetchedAt,
          source: club.url,
          name: player.name,
          birthDate: player.birthDate,
          headshot: officialImage(player.headshot) ?? null,
        });
        players.set(id, person);
      }
    }
  }
  const people = [...players.values()].sort((a, b) => a.nhlId - b.nhlId);
  const keyOwners = new Map();
  for (const person of people) {
    const keys = new Set(
      person.observations.map((o) => identity(o.name, o.birthDate)).filter(Boolean),
    );
    person.identity = keys.size === 1 ? [...keys][0] : null;
    if (person.identity) keyOwners.set(person.identity, (keyOwners.get(person.identity) ?? 0) + 1);
  }
  for (const person of people) {
    const key = person.identity;
    delete person.identity;
    const matches = index.byKey.get(key) ?? [];
    const ids = new Set(matches.map((m) => m.id));
    const files = new Set(matches.map((m) => m.file).filter(Boolean));
    const ambiguous =
      !key ||
      keyOwners.get(key) > 1 ||
      ids.size > 1 ||
      files.size > 1 ||
      matches.some((m) => index.byId.get(m.id).size > 1);
    const localId = !ambiguous && ids.size === 1 ? matches[0].id : null;
    person.match = {
      status: ambiguous ? "ambiguous" : localId ? "matched" : "unlinked",
      chaykaId: localId,
      existingPortrait: !!localId && (await availableImage(localRoot, [...files][0])),
    };
  }
  const active = people.filter((p) => p.observations.some((o) => o.kind === "roster"));
  const coverage = {
    clubs: clubs.length,
    active: active.length,
    listedProspects: people.filter((p) => p.observations.some((o) => o.kind === "prospects"))
      .length,
    distinctPlayers: people.length,
    activeHeadshotReferences: active.filter((p) =>
      p.observations.some((o) => o.kind === "roster" && o.headshot),
    ).length,
    clubLogoReferences: clubs.filter((c) => c.logo).length,
    activeLocalMatches: active.filter((p) => p.match.status === "matched").length,
    activeLocalPortraitsPresent: active.filter((p) => p.match.existingPortrait).length,
    activeAmbiguous: active.filter((p) => p.match.status === "ambiguous").length,
    coachReferences: 0,
  };
  return {
    schema: 1,
    provider,
    league,
    imageRights: "unverified-reference-only",
    clubSource,
    clubs,
    players: people,
    coverage,
  };
}

export async function openPack(directory) {
  const root = await cacheDirectory(directory);
  const entries = (await readdir(root))
    .filter((n) => /^nhl-pack-v1-\d{17}-[\da-f]{64}\.json$/.test(n))
    .sort()
    .reverse();
  for (const name of entries) {
    try {
      const file = join(root, name);
      const info = await lstat(file);
      if (!info.isFile() || info.size > 12_000_000) continue;
      const { manifest, payload } = JSON.parse(await readFile(file, "utf8"));
      const sha = digest(payload);
      if (
        payload.schema === 1 &&
        payload.provider === provider &&
        manifest.sha256 === sha &&
        name.endsWith(sha + ".json")
      )
        return { manifest, payload, file, bytes: info.size };
    } catch {
      // A prior valid snapshot remains readable if the latest copy is damaged.
    }
  }
  return null;
}

export async function updatePack({
  directory,
  local,
  fresh = false,
  fetcher = fetch,
  clock = () => new Date(),
  pause,
}) {
  const root = await cacheDirectory(directory);
  const previous = await openPack(root);
  const options = {
    cache: join(root, "nhl-source-v1"),
    selected: nhlClubs,
    fresh,
    fetcher,
    clock,
    pause,
    includeSnapshot: true,
  };
  const roster = (await refresh(options)).snapshot;
  const prospects = (await refresh({ ...options, kind: "prospects" })).snapshot;
  const now = clock();
  const age = previous ? now - Date.parse(previous.payload.clubSource.asOf) : Infinity;
  let clubs = previous?.payload.clubs,
    clubSource = previous?.payload.clubSource;
  if (fresh || age < 0 || age >= 6 * 60 * 60 * 1000 || !clubs) {
    const response = await officialJsonResponse(fetcher, standingsUrl);
    if (!response.ok) throw Error("NHL standings failed: HTTP " + response.status);
    clubs = normalizeClubs(await response.json());
    clubSource = { url: standingsUrl, asOf: clock().toISOString() };
  }
  const localRoot = local ? await realpath(local) : undefined;
  const localCsv = localRoot ? await readFile(join(localRoot, "data", "players.csv"), "utf8") : "";
  const payload = await buildPack({ roster, prospects, clubs, clubSource, localCsv, localRoot });
  const sha256 = digest(payload);
  if (previous?.manifest.sha256 === sha256) return previous;
  const manifest = { schema: 1, sha256, createdAt: clock().toISOString() };
  const stamp = manifest.createdAt.replace(/\D/g, "");
  const file = join(root, "nhl-pack-v1-" + stamp + "-" + sha256 + ".json");
  const temporary = join(root, ".pack-" + randomUUID());
  const data = JSON.stringify({ manifest, payload }) + "\n";
  try {
    await writeFile(temporary, data, { flag: "wx", flush: true });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
  return { manifest, payload, file, bytes: Buffer.byteLength(data) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [directory, ...args] = process.argv.slice(2);
  try {
    const flags = new Set(["--offline", "--fresh", "--local"]);
    if (args.some((arg, i) => args[i - 1] !== "--local" && !flags.has(arg)))
      throw Error("Unknown option");
    const local = args.includes("--local") ? args[args.indexOf("--local") + 1] : undefined;
    if (args.includes("--local") && !local) throw Error("Provide a local artwork folder");
    const pack = args.includes("--offline")
      ? await openPack(directory)
      : await updatePack({ directory, local, fresh: args.includes("--fresh") });
    if (!pack) throw Error("No verified offline NHL metadata pack found");
    console.log(
      JSON.stringify(
        {
          file: pack.file,
          bytes: pack.bytes,
          ...pack.manifest,
          ...pack.payload.coverage,
          rights: pack.payload.imageRights,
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
