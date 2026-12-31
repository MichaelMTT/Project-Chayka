import { artRows, photoKey, type Art, type Tables } from "./art.mts";
// Optional authorized local photos bridge different providers. Never modify an existing mapping.
// No URL is fetched here. Every photo must be in the folder the user selected.
export function fillLocalPhotos(art: Art, tables: Tables & { portraits?: string }) {
  if (!tables.portraits) return art;
  const keys = new Map<string, string | null>(),
    ids = new Map<string, string | null>(),
    owners = new Map<string, string | null>();
  const register = (map: Map<string, string | null>, k: string, v: string) =>
    map.set(k, map.has(k) && map.get(k) !== v ? null : v);
  for (const p of artRows(tables.players)) {
    const key = photoKey(p);
    if (!key || !p.game_id) continue;
    register(keys, p.game_id, key);
    register(ids, key, p.game_id);
    if (p.portrait_file) register(owners, p.portrait_file.toLowerCase(), key);
  }
  const additions = new Map<string, string | null>(),
    sources = new Map<string, string | null>();
  const valid = artRows(tables.portraits).flatMap((r) => {
    const key = photoKey(r),
      file = r.portrait_file;
    if (
      !key ||
      !r.game_id ||
      !r.provider?.trim() ||
      !r.source_id?.trim() ||
      !r.as_of ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.as_of) ||
      !Number.isFinite(Date.parse(r.as_of)) ||
      !new Date(r.as_of).toISOString().startsWith(r.as_of) ||
      keys.get(r.game_id) !== key ||
      ids.get(key) !== r.game_id ||
      !/^portraits\/[^\\:]+\.(png|jpe?g)$/i.test(file) ||
      file.split("/").includes("..")
    )
      return [];
    const source = JSON.stringify([r.provider.trim().toLowerCase(), r.source_id.trim()]);
    register(owners, file.toLowerCase(), key);
    register(additions, key, file);
    register(sources, source, key);
    return [{ key, file, source }];
  });
  for (const { key, file, source } of valid) {
    if (
      !art.faces.has(key) &&
      owners.get(file.toLowerCase()) === key &&
      sources.get(source) === key &&
      additions.get(key) === file
    )
      art.faces.set(key, file);
  }
  return art;
}

/** Named, dated local player records, including players with no evidence of an NHL contract.
 * Preserve separate rows and IDs. An ambiguous person never inherits a photo from a namesake.
 */
export function localIndex(csv: string, art: Art) {
  const names = new Map<string, number>();
  const players = artRows(csv).flatMap((r) => {
    const key = photoKey(r);
    if (
      !key ||
      !r.position ||
      !["C", "LW", "RW", "LD", "RD", "G", "D", "F", "W"].includes(r.position.toUpperCase())
    )
      return [];
    names.set(key, (names.get(key) ?? 0) + 1);
    return [
      {
        key,
        id: r.game_id || "",
        name: r.first_name + " " + r.last_name,
        birth: r.birth_date,
        role: r.position,
        team: r.team || "",
        league: r.league || "",
        legend: r.legend === "1",
      },
    ];
  });
  return players.map((p) => ({
    ...p,
    photo: names.get(p.key) === 1 ? art.faces.get(p.key) : undefined,
  }));
}
