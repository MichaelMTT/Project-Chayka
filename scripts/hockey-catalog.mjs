import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
const clean = (n) => n.replaceAll("&apos;", "'").replaceAll("&amp;", "&");
const norm = (n) =>
  clean(n)
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
export function fixture(g, id, teams, seen) {
  const home = g.teams.home?.id,
    away = g.teams.away?.id;
  if (
    !Number.isInteger(g.id) ||
    seen.has(g.id) ||
    g.league.id !== id ||
    g.league.season !== 2026 ||
    home === away ||
    !teams.has(home) ||
    !teams.has(away) ||
    !Number.isFinite(Date.parse(g.date))
  )
    return null;
  seen.add(g.id);
  return { id: g.id, date: g.date, home, away, status: g.status.short };
}
export function reconcile(clubs, teams, links = {}) {
  const used = new Set();
  return clubs.map((c) => {
    const candidates = teams.filter((t) =>
      links[c.name] != null ? t.id === links[c.name] : norm(c.name) === norm(t.name),
    );
    const id = candidates.length === 1 ? candidates[0].id : null;
    if (id != null) {
      assert(!used.has(id));
      used.add(id);
    }
    return { ...c, sourceId: id };
  });
}
export function build(root) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f + ".json")));
  const feed = (f) => read("source/" + f).response;
  const local = read("preview/pack").fields,
    review = read("review");
  const fields = [],
    games = {},
    seen = new Set(),
    existing = new Map();
  const links = local.map((w) => {
    const { id, links } = review[w.name];
    if (id != null) {
      assert(!existing.has(id));
      existing.set(id, w.name);
    }
    return { name: w.name, id, clubs: reconcile(w.clubs, id ? feed("teams-" + id) : [], links) };
  });
  const catalog = feed("leagues").map(({ id, name, logo, seasons, type, country }) => {
    const season = seasons.find((s) => s.season === 2026);
    assert(season);
    const kind = [205, 150, 156].includes(id)
      ? "friendly"
      : [263, 268, 269].includes(id)
        ? "tournament"
        : id === 69
          ? "ambiguous"
          : type.toLowerCase();
    const active = season.start <= "2026-12-31" && season.end >= "2026-12-31";
    const teams = feed("teams-" + id).map(({ id, name, national, logo }) => ({
      id,
      name: clean(name),
      national,
      logo,
    }));
    const ids = new Set(teams.map((t) => t.id));
    assert.equal(ids.size, teams.length);
    const raw = feed("games-" + id),
      fixtures = raw.map((g) => fixture(g, id, ids, seen)).filter(Boolean);
    const participating = new Set(fixtures.flatMap((g) => [g.home, g.away]));
    const rows = kind === "league" ? feed("standings-" + id).flat(Infinity) : null;
    const standings =
      rows
        ?.filter((r) => r.league.id === id && r.league.season === 2026)
        .map((r) => ({
          sourceId: r.team.id,
          id: ids.has(r.team.id)
            ? r.team.id
            : teams.filter((t) => t.name === clean(r.team.name)).length === 1
              ? teams.find((t) => t.name === clean(r.team.name)).id
              : null,
          stage: r.stage,
          group: r.group?.name,
          position: r.position,
          points: r.points,
        })) ?? null;
    const ranked = new Set(standings?.map((r) => r.id).filter(Boolean));
    let label = existing.get(id);
    const qualified =
      active &&
      kind === "league" &&
      teams.length >= 4 &&
      teams.length <= 64 &&
      standings.every((r) => r.id != null) &&
      teams.every((t) => t.national === false && participating.has(t.id) && ranked.has(t.id)) &&
      fixtures.length === raw.length &&
      new Set(teams.map((t) => norm(t.name))).size === teams.length;
    let mode = label ? "existing" : "catalog";
    if (!label && qualified) {
      label = name + " (" + country.name + ")";
      fields.push({
        name: label,
        id: "apisports-" + id,
        clubs: teams.map((t) => ({ name: t.name, id: "apisports-team-" + t.id, players: [] })),
      });
      mode = "added";
    }
    if (label && active) games[label] = fixtures.length;
    return {
      id,
      name,
      country: country.name,
      logo,
      season,
      type,
      kind,
      active,
      mode,
      label,
      teams,
      fixtures,
      rejected: raw.length - fixtures.length,
      standings,
      ranked: ranked.size,
    };
  });
  for (const id of existing.keys()) assert(catalog.some((c) => c.id === id));
  const edition = createHash("sha256").update(JSON.stringify({ fields, games })).digest("hex");
  const write = (file, value) =>
    fs.writeFileSync(path.join(root, file + ".json"), JSON.stringify(value));
  write("catalog", {
    schema: 1,
    source: "https://v1.hockey.api-sports.io",
    season: 2026,
    asOf: "2026-12-31",
    terms: "https://api-sports.io/terms",
    rules: "Unverified. Source fixtures and standings for comparison only.",
    rosters: false,
    links,
    catalog,
  });
  write("preview/sports", { schema: 1, edition, fields, games });
  console.log(fields.length, "added", edition);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  build(path.resolve(process.argv[2]));
