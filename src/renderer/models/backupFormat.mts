export type Item = { key: string; value: string };
export type Validators = {
  draft: (s: string) => { name: string; career: string; team: number };
  board: (s: string) => { name: string; year: number; career: string };
  proposal: (s: string) => { id: string };
};
export const maxBackup = 5 * 1024 * 1024;
const prefixes = [
  "blue-lines-v1/",
  "blue-scout-v1/",
  "blue-room-v1/",
  "blue-gm-journal-v1/",
];
export function supported(k: string) {
  return (
    k === "blue-watch-v2" ||
    k.startsWith('["blue-watch-v1",') ||
    prefixes.some((x) => k.startsWith(x))
  );
}
function requireValid(ok: unknown) {
  if (!ok) throw Error("Unsupported, malformed or unsafe planning data.");
}
const record = (o: any) => o && typeof o === "object" && !Array.isArray(o);
const fields = (o: any, keys: string) =>
  record(o) && Object.keys(o).every((k) => keys.split(" ").includes(k));
const label = (s: unknown) =>
  typeof s === "string" && s.trim() && s.length <= 60;
function portable(v: unknown): void {
  if (typeof v === "string")
    requireValid(
      !/(?:[a-z]:[\\/]|\\\\|file:\/\/|\/(?:Users|home|mnt|tmp|var)\/|data:.*base64|-----BEGIN|gh[pousr]_|github_pat_|bearer\s|(?:pass(?:word)?|token|secret|api[_ -]?key)\s*[:=])/i.test(
        v,
      ),
    );
  else if (v && typeof v === "object")
    for (const [key, value] of Object.entries(v)) {
      portable(key);
      portable(value);
    }
}
function validIds(ids: any) {
  return (
    Array.isArray(ids) &&
    new Set(ids).size === ids.length &&
    ids.every((k) => {
      const x = JSON.parse(k);
      return (
        Array.isArray(x) &&
        x.length === 3 &&
        Number.isSafeInteger(x[0]) &&
        x.slice(1).every((v) => v == null || typeof v === "string") &&
        JSON.stringify(x) === k
      );
    })
  );
}
export function validateItem(item: Item, v: Validators) {
  requireValid(
    fields(item, "key value") &&
      typeof item.key === "string" &&
      typeof item.value === "string" &&
      supported(item.key),
  );
  const { key, value } = item,
    o = JSON.parse(value);
  portable(key);
  portable(o);
  if (key === "blue-watch-v2") {
    requireValid(
      Array.isArray(o) &&
        o.every(
          (l) =>
            fields(l, "id name ids") &&
            label(l.id) &&
            label(l.name) &&
            validIds(l.ids),
        ) &&
        new Set(o.map((l) => l.id)).size === o.length,
    );
  } else if (key.startsWith("[")) {
    const path = JSON.parse(key);
    requireValid(
      path.length === 3 &&
        path[0] === "blue-watch-v1" &&
        typeof path[1] === "string" &&
        Number.isInteger(path[2]) &&
        validIds(o),
    );
  } else if (key.startsWith(prefixes[0])) {
    const b = v.draft(value);
    requireValid(key === prefixes[0] + JSON.stringify([b.career, b.name]));
  } else if (key.startsWith(prefixes[1])) {
    const b = v.board(value);
    requireValid(
      key === prefixes[1] + JSON.stringify([b.career, b.year, b.name]),
    );
  } else if (key.startsWith(prefixes[2])) {
    requireValid(
      label(JSON.parse(key.slice(prefixes[2].length))) &&
        fields(o, "roles ready proposals log") &&
        record(o.roles) &&
        Object.entries(o.roles).every(
          ([k, n]) => /^\d+$/.test(k) && (n === "" || label(n)),
        ) &&
        Array.isArray(o.ready) &&
        o.ready.every(Number.isInteger) &&
        Array.isArray(o.log) &&
        o.log.every((s: unknown) => typeof s === "string") &&
        Array.isArray(o.proposals),
    );
    requireValid(
      new Set(o.proposals.map((p: unknown) => v.proposal(JSON.stringify(p)).id))
        .size === o.proposals.length,
    );
  } else {
    const limits = key.endsWith("/limits");
    requireValid(
      label(JSON.parse(key.slice(prefixes[3].length, limits ? -7 : undefined))),
    );
    if (limits)
      requireValid(
        fields(o, "term cap days points") &&
          Object.values(o).every(
            (n) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 999,
          ),
      );
    else
      requireValid(
        fields(o, "items links") &&
          Array.isArray(o.items) &&
          o.items.every(
            (n: any) =>
              fields(n, "year day done points games text kind") &&
              label(n.kind) &&
              typeof n.text === "string" &&
              typeof n.done === "boolean" &&
              (n.day === null || typeof n.day === "string") &&
              (n.year === null || Number.isInteger(n.year)) &&
              [n.points, n.games].every(
                (x) => x === undefined || Number.isFinite(x),
              ),
          ) &&
          record(o.links) &&
          Object.values(o.links).every((x) => typeof x === "string"),
      );
  }
}
export function decode(raw: string, v: Validators): Item[] {
  requireValid(new TextEncoder().encode(raw).length <= maxBackup);
  const data = JSON.parse(raw);
  requireValid(
    fields(data, "schema entries") &&
      data.schema === 1 &&
      Array.isArray(data.entries) &&
      data.entries.length <= 2000,
  );
  const keys = new Set();
  for (const item of data.entries) {
    validateItem(item, v);
    requireValid(!keys.has(item.key));
    keys.add(item.key);
  }
  return data.entries;
}
export function snapshot(s: Storage, v: Validators) {
  const entries: Item[] = [],
    skipped: string[] = [];
  for (const key of Object.keys(s).filter(supported)) {
    const item = { key, value: s.getItem(key)! };
    try {
      validateItem(item, v);
      entries.push(item);
    } catch {
      skipped.push(key);
    }
  }
  const raw = JSON.stringify({ schema: 1, entries });
  decode(raw, v);
  return { raw, skipped, entries };
}
export function restore(
  s: Storage,
  changes: { key: string; before: string | null; after: string | null }[],
) {
  if (changes.some((r) => !supported(r.key) || s.getItem(r.key) !== r.before))
    throw Error("Local records changed. Preview again.");
  const done: typeof changes = [];
  function write(k: string, x: string | null) {
    if (x === null) s.removeItem(k);
    else s.setItem(k, x);
  }
  try {
    for (const r of changes) {
      write(r.key, r.after);
      done.push(r);
    }
  } catch (e) {
    for (const r of done.reverse()) write(r.key, r.before);
    throw e;
  }
  return changes.map((r) => ({ key: r.key, before: r.after, after: r.before }));
}
