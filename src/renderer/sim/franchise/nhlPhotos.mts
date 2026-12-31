import { artRows, photoKey, type Art } from "./art.mts";
import { birthdays } from "./opening2026.mts";

export type NhlMetadata = {
  asOf: string;
  sha256: string;
  localBindings?: { nhlId: number; gameId: string; originalKey: string }[];
  players: { nhlId: number; name: string; birthDate: string }[];
};

function key(name: string, birth_date: string) {
  const [first_name, ...last] = name.trim().split(/\s+/);
  return photoKey({ first_name, last_name: last.join(" "), birth_date });
}

/** Resolve only a unique normalized identity or an explicit local provider binding. */
export function matchNhlPhotos(
  art: Art,
  csv: string | undefined,
  pack: NhlMetadata,
  portraits?: string,
) {
  const locals = new Map<string, { id: string; original: string; corrected?: string }[]>();
  const ids = new Map<string, Set<string>>();
  for (const r of artRows(csv)) {
    const id = r.game_id,
      original = photoKey(r);
    if (!id || !original || r.legend === "1") continue;
    const fixed = birthdays[id];
    const corrected = fixed ? photoKey({ ...r, birth_date: fixed }) : undefined;
    const names = ids.get(id) ?? new Set<string>();
    names.add(original);
    ids.set(id, names);
    for (const k of new Set([original, corrected].filter((k): k is string => !!k))) {
      locals.set(k, [...(locals.get(k) ?? []), { id, original, corrected }]);
    }
  }
  const claims = new Map<number, Set<string>>();
  for (const row of artRows(portraits)) {
    const original = photoKey(row);
    if (
      row.provider?.trim().toLowerCase() !== "nhl-api" ||
      !original ||
      !/^\d+$/.test(row.source_id) ||
      ids.get(row.game_id)?.size !== 1 ||
      !ids.get(row.game_id)?.has(original) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.as_of) ||
      row.as_of > pack.asOf
    )
      continue;
    const claimed = claims.get(Number(row.source_id)) ?? new Set<string>();
    claimed.add(row.game_id);
    claims.set(Number(row.source_id), claimed);
  }
  for (const binding of pack.localBindings ?? []) {
    if (ids.get(binding.gameId)?.size !== 1 || !ids.get(binding.gameId)?.has(binding.originalKey))
      continue;
    const claimed = claims.get(binding.nhlId) ?? new Set<string>();
    claimed.add(binding.gameId);
    claims.set(binding.nhlId, claimed);
  }
  const counts = new Map<string, number>(),
    sourceIds = new Map<number, number>();
  for (const p of pack.players) {
    const k = key(p.name, p.birthDate);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    sourceIds.set(p.nhlId, (sourceIds.get(p.nhlId) ?? 0) + 1);
  }
  const byId = new Map([...locals.values()].flat().map((r) => [r.id, r]));
  const links = pack.players.flatMap((p) => {
    const k = key(p.name, p.birthDate);
    if (!k || counts.get(k) !== 1 || sourceIds.get(p.nhlId) !== 1) return [];
    const candidates = locals.get(k) ?? [];
    const distinct = new Set(candidates.map((r) => r.id));
    if (distinct.size > 1) return [];
    const bindings = claims.get(p.nhlId);
    if (bindings && bindings.size !== 1) return [];
    const explicit = bindings && byId.get([...bindings][0]);
    const match = candidates[0] ?? explicit;
    if (!match || ids.get(match.id)?.size !== 1 || (explicit && explicit.id !== match.id))
      return [];
    if (explicit && ![explicit.original, explicit.corrected].some((v) => v?.endsWith(p.birthDate)))
      return [];
    return [{ k, match }];
  });
  const used = new Map<string, number>();
  for (const { match } of links) used.set(match.id, (used.get(match.id) ?? 0) + 1);
  let matched = 0,
    photos = 0;
  for (const { k, match } of links) {
    if (used.get(match.id) !== 1) continue;
    matched++;
    const file =
      art.faces.get(match.original) ?? (match.corrected && art.faces.get(match.corrected));
    if (!file) continue;
    photos++;
    if (!art.faces.has(k)) art.faces.set(k, file);
  }
  return { matched, photos, total: pack.players.length, asOf: pack.asOf };
}
