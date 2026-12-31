import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

export const nhlClubs =
  "ANA BOS BUF CAR CBJ CGY CHI COL DAL DET EDM FLA LAK MIN MTL NJD NSH NYI NYR OTT PHI PIT SEA SJS STL TBL TOR UTA VAN VGK WPG WSH".split(
    " ",
  );
const positions = ["forwards", "defensemen", "goalies"];
const source = "https://api-web.nhle.com/v1";
const cacheAgeMs = 6 * 60 * 60 * 1000;

function namePart(value) {
  const name = typeof value === "string" ? value : value?.default;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function normalizeIdentity({ id, firstName, lastName, birthDate }) {
  const givenName = namePart(firstName);
  const familyName = namePart(lastName);
  return {
    id,
    givenName,
    familyName,
    name: givenName && familyName ? `${givenName} ${familyName}` : null,
    birthDate: validDate(birthDate) ? birthDate : null,
  };
}

/** Current roster and standings aliases can redirect to a dated NHL API URL. */
export async function officialJsonResponse(fetcher, url) {
  const options = {
    headers: { Accept: "application/json" },
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  };
  const response = await fetcher(url, options);
  if (![301, 302, 303, 307, 308].includes(response.status)) return response;
  const location = response.headers.get("location");
  if (!location) throw Error("Missing NHL API redirect target");
  const target = new URL(location, url);
  const roster = new URL(url).pathname.match(/^\/v1\/roster\/([A-Z]+)\/current$/);
  const datedPath = roster
    ? new RegExp("^/v1/roster/" + roster[1] + "/[0-9]{8}$")
    : /^\/v1\/standings\/\d{4}-\d{2}-\d{2}$/;
  if (
    target.origin !== source.replace("/v1", "") ||
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    !(roster || url === source + "/standings/now") ||
    !datedPath.test(target.pathname)
  )
    throw Error("Unexpected NHL API redirect");
  return fetcher(target.href, { ...options, redirect: "error" });
}

export function officialImage(value) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (
      url.origin === "https://assets.nhle.com" &&
      !url.username &&
      !url.password &&
      /\.(?:png|jpe?g|svg)$/i.test(url.pathname)
    )
      return url.href;
  } catch {}
}
export function normalizeTeam(payload, team, kind) {
  const players = positions.flatMap((group) => {
    const rows = payload?.[group];
    if (!Array.isArray(rows)) throw new Error(`${team}: missing ${group} array`);
    return rows.map((row) => {
      const id = row?.id;
      if (!Number.isSafeInteger(id) || id < 1) throw new Error(`${team}: invalid player ID`);
      const identity = normalizeIdentity({
        id,
        firstName: row.firstName,
        lastName: row.lastName,
        birthDate: row.birthDate,
      });
      const { name, birthDate } = identity;
      if (kind === "roster" && (!name || !birthDate)) {
        throw new Error(`${team}: missing or invalid roster identity for ${id}`);
      }
      const headshot = officialImage(row.headshot);
      return headshot ? { ...identity, headshot } : identity;
    });
  });
  if (kind === "roster" && !players.length) throw new Error(`${team}: empty current roster`);
  return players;
}

function normalizedName(name) {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function groupsByPlayer(snapshot) {
  const grouped = new Map();
  for (const { team, players } of snapshot?.teams ?? []) {
    for (const player of players) {
      if (!grouped.has(player.id)) grouped.set(player.id, []);
      grouped.get(player.id).push({ ...player, team });
    }
  }
  return grouped;
}

export function compareSnapshots(previous, current) {
  const before = groupsByPlayer(previous);
  const after = groupsByPlayer(current);
  const teamsOf = (rows) => [...new Set(rows.map(({ team }) => team))].sort();
  const report = {
    coverage: current.teams.map(({ team, url, fetchedAt, players }) => ({
      team,
      url,
      fetchedAt,
      rows: players.length,
    })),
    baselineAt: previous?.capturedAt ?? null,
    capturedAt: current.capturedAt,
    stableIds: after.size,
    additions: [],
    removals: [],
    moves: [],
    prospectListingChanges: [],
    aliases: [],
    birthDateChanges: [],
    duplicateIds: [],
    possibleDuplicateIdentities: [],
    unknownIdentity: [],
  };
  const identities = new Map();
  for (const [id, rows] of after) {
    if (rows.length > 1) report.duplicateIds.push({ id, teams: teamsOf(rows), rows: rows.length });
    for (const row of rows) {
      const { name, birthDate, team } = row;
      if (!name || !birthDate) {
        report.unknownIdentity.push({ id, team, missingName: !name, missingBirthDate: !birthDate });
        continue;
      }
      const identity = `${normalizedName(name)}|${birthDate}`;
      if (!identities.has(identity)) identities.set(identity, new Set());
      identities.get(identity).add(id);
    }
    if (!previous) continue;
    const oldRows = before.get(id);
    if (!oldRows) {
      report.additions.push({ id, teams: teamsOf(rows), name: rows[0].name });
      continue;
    }
    if (current.kind === "prospects") {
      const priorListings = teamsOf(oldRows);
      const listings = teamsOf(rows);
      if (priorListings.join(",") !== listings.join(",")) {
        report.prospectListingChanges.push({ id, before: priorListings, after: listings });
      }
    }
    if (oldRows.length !== 1 || rows.length !== 1) continue;
    const [old] = oldRows;
    const [now] = rows;
    if (old.name && now.name && old.name !== now.name) {
      report.aliases.push({ id, before: old.name, after: now.name });
    }
    if (old.birthDate && now.birthDate && old.birthDate !== now.birthDate) {
      report.birthDateChanges.push({ id, before: old.birthDate, after: now.birthDate });
    } else if (old.team !== now.team && current.kind === "roster") {
      report.moves.push({ id, from: old.team, to: now.team, name: now.name });
    }
  }
  for (const [identity, ids] of identities) {
    if (ids.size > 1) report.possibleDuplicateIdentities.push({ identity, ids: [...ids] });
  }
  if (previous) {
    for (const [id, rows] of before) {
      if (!after.has(id)) report.removals.push({ id, teams: teamsOf(rows), name: rows[0].name });
    }
  }
  return report;
}

async function exists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

export async function cacheDirectory(path) {
  if (!path || !isAbsolute(path))
    throw new Error("--cache requires an absolute directory outside Git worktrees");
  path = resolve(path);
  let ancestor = path;
  while (!(await exists(ancestor))) ancestor = dirname(ancestor);
  for (let current = await realpath(ancestor); ; current = dirname(current)) {
    if (await exists(join(current, ".git")))
      throw new Error("--cache must be outside Git worktrees");
    if (dirname(current) === current) break;
  }
  await mkdir(path, { recursive: true });
  return realpath(path);
}

function teamUrl(team, kind) {
  return kind === "prospects" ? `${source}/prospects/${team}` : `${source}/roster/${team}/current`;
}

async function readLatest(cache, prefix, selected, kind, index = 0) {
  const names = (await readdir(cache))
    .filter(
      (name) =>
        name.startsWith(prefix) && /^\d{17}-[\da-f-]{36}\.json$/.test(name.slice(prefix.length)),
    )
    .sort();
  const name = names.at(-1 - index);
  if (!name) return null;
  const path = join(cache, name);
  if (!(await lstat(path)).isFile()) throw new Error(`Invalid cache file: ${name}`);
  const latest = JSON.parse(await readFile(path, "utf8"));
  if (
    latest.schema !== 1 ||
    latest.kind !== kind ||
    !Number.isFinite(Date.parse(latest.capturedAt)) ||
    latest.teams?.length !== selected.length ||
    latest.teams.some(
      ({ team, url, fetchedAt, players }, index) =>
        team !== selected[index] ||
        url !== teamUrl(team, kind) ||
        !Number.isFinite(Date.parse(fetchedAt)) ||
        !Array.isArray(players) ||
        (kind === "roster" && players.length === 0) ||
        players.some(
          ({ id, name, birthDate }) =>
            !Number.isSafeInteger(id) ||
            id < 1 ||
            (typeof name !== "string" && (name !== null || kind === "roster")) ||
            (!validDate(birthDate) && (birthDate !== null || kind === "roster")),
        ),
    )
  ) {
    throw new Error(`Invalid cache snapshot: ${name}`);
  }
  return latest;
}

export async function refresh({
  cache,
  selected,
  fresh = false,
  kind = "roster",
  fetcher,
  clock = () => new Date(),
  pause = sleep,
  includeSnapshot = false,
}) {
  if (!["roster", "prospects"].includes(kind)) throw new Error("Unknown source");
  if (
    !selected.length ||
    selected.some((team) => !nhlClubs.includes(team)) ||
    new Set(selected).size !== selected.length
  ) {
    throw new Error("Select unique NHL team codes");
  }
  selected = [...selected].sort();
  const directory = await cacheDirectory(cache);
  const scope = selected.length === nhlClubs.length ? "all" : selected.join("-");
  const prefix = `nhl-${kind}-${scope}-`;
  const previous = await readLatest(directory, prefix, selected, kind);
  // The CLI only compares existing snapshots. A source must be supplied by
  // an authorized integration before any refresh can make a request.
  if (fetcher === undefined) {
    if (fresh) throw Error("Refreshing requires an authorized source adapter.");
    if (!previous) throw Error("No offline NHL snapshot found for this selection.");
    const baseline = await readLatest(directory, prefix, selected, kind, 1);
    return {
      kind,
      fetched: 0,
      cacheHits: selected.length,
      ...(includeSnapshot && { snapshot: previous }),
      ...compareSnapshots(baseline, previous),
    };
  }
  const started = clock();
  const current = { schema: 1, kind, capturedAt: started.toISOString(), teams: [] };
  let fetched = 0;
  for (const [index, team] of selected.entries()) {
    const cached = previous?.teams[index];
    const ageMs = cached ? started.valueOf() - Date.parse(cached.fetchedAt) : Infinity;
    if (!fresh && ageMs >= 0 && ageMs < cacheAgeMs) {
      current.teams.push(cached);
      continue;
    }
    if (fetched) await pause(500);
    const url = teamUrl(team, kind);
    let response;
    try {
      response = await officialJsonResponse(fetcher, url);
    } catch (error) {
      throw Error(team + ": " + kind + " request failed: " + error.message, { cause: error });
    }
    if (!response.ok)
      throw new Error(
        `${team}: NHL API returned HTTP ${response.status}; previous snapshot preserved`,
      );
    const players = normalizeTeam(await response.json(), team, kind);
    current.teams.push({ team, url, fetchedAt: clock().toISOString(), players });
    fetched++;
  }
  if (fetched) {
    const stamp = current.capturedAt.replace(/\D/g, "");
    const path = join(directory, `${prefix}${stamp}-${randomUUID()}.json`);
    const temporary = `${path}.tmp`;
    try {
      await writeFile(temporary, JSON.stringify(current) + "\n", { flag: "wx" });
      await rename(temporary, path);
    } finally {
      await rm(temporary, { force: true });
    }
  }
  return {
    kind,
    fetched,
    cacheHits: selected.length - fetched,
    ...(includeSnapshot && { snapshot: fetched ? current : previous }),
    ...compareSnapshots(previous, fetched ? current : previous),
  };
}

function parseArgs(args) {
  const usage =
    "node scripts/nhl-roster-refresh.mjs --cache <absolute-local-directory> [--teams DET,NJD] [--prospects] (offline only)";
  if (args.includes("--help")) {
    console.log(usage);
    return;
  }
  const options = { selected: nhlClubs };
  while (args.length) {
    const flag = args.shift();
    switch (flag) {
      case "--cache":
        options.cache = args.shift();
        break;
      case "--teams":
        options.selected = (args.shift() ?? "").split(",").map((team) => team.trim().toUpperCase());
        break;
      case "--fresh":
        throw Error("The CLI is offline. Refreshing requires an authorized source adapter.");
      case "--prospects":
        options.kind = "prospects";
        break;
      default:
        throw new Error(`${flag}: unexpected argument. ${usage}`);
    }
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options) console.log(JSON.stringify(await refresh(options), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
