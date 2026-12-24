import type { League, Player } from "../types";

export const storeKey = "blue-watch-v2";
type List = { id: string; name: string; ids: string[] };
const selected = new WeakMap<League, string>();

export function identity(p: Player) {
  return JSON.stringify([
    p.playerId,
    p.bio.birth,
    p.playerId > 0 ? null : p.name,
  ]);
}
function validIds(ids: unknown): ids is string[] {
  return (
    Array.isArray(ids) &&
    ids.every((id) => {
      if (typeof id !== "string") return false;
      const data = JSON.parse(id);
      return (
        Array.isArray(data) &&
        data.length === 3 &&
        Number.isInteger(data[0]) &&
        data.slice(1).every((x) => x === null || typeof x === "string")
      );
    }) &&
    new Set(ids).size === ids.length
  );
}

// A slot, file digest or roster cannot prove career continuity. Keep only
// the current selection in memory, bound to this particular loaded snapshot.
export function lists(storage: Storage, d: League) {
  const raw = storage.getItem(storeKey);
  const all: List[] = JSON.parse(raw ?? "[]");
  if (
    !Array.isArray(all) ||
    all.some(
      (l) =>
        !l ||
        typeof l.id !== "string" ||
        !l.id ||
        typeof l.name !== "string" ||
        !l.name.trim() ||
        !validIds(l.ids),
    ) ||
    new Set(all.map((l) => l.id)).size !== all.length
  )
    throw Error("Invalid list storage");
  const legacyKey = JSON.stringify(["blue-watch-v1", d.slot, d.controlledTeam]);
  const old = storage.getItem(legacyKey);
  let legacy: string[] = [],
    legacyBroken = false;
  if (old !== null)
    try {
      const entries = JSON.parse(old);
      if (!validIds(entries)) throw Error();
      legacy = entries;
    } catch {
      legacyBroken = true;
    }
  const active = all.find((l) => l.id === selected.get(d));
  const wanted = new Set(active?.ids);
  const unique = new Map<string, Player | null>();
  if (active)
    for (const p of d.players) {
      const id = identity(p);
      unique.set(id, unique.has(id) ? null : p);
    }
  const members = Array.from(wanted)
    .map((id) => unique.get(id))
    .filter((p): p is Player => !!p);
  function choose(id: string) {
    if (!all.some((l) => l.id === id)) throw Error("Choose an existing list.");
    selected.set(d, id);
  }
  function save(next: List[]) {
    if (storage.getItem(storeKey) !== raw)
      throw Error("Lists changed. Reopen before saving.");
    storage.setItem(storeKey, JSON.stringify(next));
  }
  function nameOf(text: string, except?: string) {
    const name = text.trim();
    if (!name || name.length > 60) throw Error("Use 1 to 60 characters.");
    if (
      all.some(
        (l) => l.id !== except && l.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw Error("Choose a different list name.");
    return name;
  }
  return {
    active,
    all,
    members,
    missing: wanted.size - members.length,
    legacyCount: legacy.length,
    legacyBroken,
    select: choose,
    create(text: string, copy = false, confirmed = false) {
      if (
        copy &&
        (!confirmed || !legacy.length || storage.getItem(legacyKey) !== old)
      )
        throw Error("Confirm the original list before copying.");
      const id = crypto.randomUUID();
      save([...all, { id, name: nameOf(text), ids: copy ? [...legacy] : [] }]);
      selected.set(d, id);
    },
    rename(text: string) {
      if (!active) throw Error("Switch to a list first.");
      const name = nameOf(text, active.id);
      save(all.map((l) => (l === active ? { ...l, name } : l)));
    },
    toggle(p: Player) {
      if (!active || selected.get(d) !== active.id)
        throw Error("Select a watchlist first.");
      const id = identity(p);
      if (unique.get(id) !== p)
        throw Error("Cannot uniquely identify this player.");
      if (wanted.has(id)) wanted.delete(id);
      else wanted.add(id);
      save(all.map((l) => (l === active ? { ...l, ids: [...wanted] } : l)));
    },
  };
}
