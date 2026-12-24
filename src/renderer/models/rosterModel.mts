import type { League, Player } from "../types";
// Same tuple as watchlist v2. Offsets can move between snapshots.
export const keyOf = (p: Player) =>
  JSON.stringify([p.playerId, p.bio.birth, p.playerId > 0 ? null : p.name]);
export const groups = [
  "NHL skaters",
  "NHL goalies",
  "AHL skaters",
  "AHL goalies",
  "Unsigned rights",
  "Unresolved",
];
export function depth(d: League, id = d.controlledTeam) {
  if (id === null) return [];
  const affiliate = id === d.controlledTeam ? d.overview.affiliate : null;
  const counts = new Map<string, number>();
  for (const p of d.players) {
    const k = keyOf(p);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return d.players
    .filter(
      (p) =>
        p.owner === id ||
        p.team === id ||
        (affiliate != null && p.team === affiliate),
    )
    .map((p) => {
      const unique = counts.get(keyOf(p)) === 1;
      const signed =
        unique && p.owner === id && p.statusCode === 0 && p.term > 0;
      const club =
        p.team === id
          ? "NHL"
          : affiliate != null && p.team === affiliate
            ? "AHL"
            : "";
      const group =
        !unique || p.owner !== id
          ? "Unresolved"
          : p.statusCode === 1
            ? "Unsigned rights"
            : signed && club
              ? club + (p.position === "G" ? " goalies" : " skaters")
              : "Unresolved";
      return { p, group, signed, unique };
    });
}

export type Lines = Record<string, string>;
export type Boards = { NHL: Lines; AHL: Lines };
export const blank = (): Boards => ({ NHL: {}, AHL: {} });
export const slots = [
  ...[1, 2, 3, 4].flatMap((i) =>
    ["LW", "C", "RW"].map((p) => "F" + i + " " + p),
  ),
  ...[1, 2, 3].flatMap((i) => ["LD", "RD"].map((p) => "D" + i + " " + p)),
  "Starter G",
  "Backup G",
  ...Array.from({ length: 8 }, (_, i) => "Scratch " + (i + 1)),
  ...[1, 2].flatMap((i) =>
    ["LW", "C", "RW", "LD", "RD"].map((p) => "PP" + i + " " + p),
  ),
  ...[1, 2].flatMap((i) =>
    ["F1", "F2", "LD", "RD"].map((p) => "PK" + i + " " + p),
  ),
  "3-on-3 F1",
  "3-on-3 F2",
  "3-on-3 D",
  "Extra attacker",
];
function fits(s: string, p: Player) {
  const role = s.split(" ")[1];
  if (s.startsWith("Scratch")) return true;
  if (s === "Extra attacker") return p.position !== "G";
  if (role === "D") return ["LD", "RD"].includes(p.position);
  if (role.startsWith("F")) return ["LW", "RW", "C"].includes(p.position);
  return p.position === role;
}
export function propose(pool: Player[], lines: Lines) {
  const next = { ...lines };
  const used = new Set(slots.slice(0, 28).map((s) => next[s]));
  const ranked = pool
    .filter((p) => !p.injury)
    .sort((a, b) => (b.bio.overall ?? 0) - (a.bio.overall ?? 0));
  for (const s of slots.slice(0, 20)) {
    if (next[s]) continue;
    const p = ranked.find((p) => !used.has(keyOf(p)) && fits(s, p));
    if (p) {
      next[s] = keyOf(p);
      used.add(keyOf(p));
    }
  }
  return next;
}
export function issues(pool: Player[], lines: Lines) {
  const errors: Record<string, string> = {};
  for (const [i, s] of slots.entries()) {
    const id = lines[s],
      p = pool.find((p) => keyOf(p) === id);
    const reasons = [];
    if (!id && i < 20) reasons.push("Vacant");
    if (id && !p) reasons.push("Stale roster");
    if (p?.injury) reasons.push("Injured");
    if (p && !fits(s, p)) reasons.push("Position mismatch");
    const group =
      i < 28
        ? slots.slice(0, 28)
        : slots.slice(28).filter((t) => t.split(" ")[0] === s.split(" ")[0]);
    if (id && group.some((t) => t !== s && lines[t] === id))
      reasons.push("Duplicate");
    if (id && i >= 28 && slots.slice(20, 28).some((t) => lines[t] === id))
      reasons.push("Scratched");
    if (reasons.length) errors[s] = reasons.join(" · ");
  }
  return errors;
}

export const sessionBoards = new WeakMap<League, Boards>();
export type Draft = {
  schema: 1;
  career: string;
  name: string;
  revision: string;
  team: number;
  boards: Boards;
};
export const limit = 65536;
export function parseDraft(text: string): Draft {
  const fail = () => {
    throw Error("Invalid line draft or larger than 64 KiB.");
  };
  if (new TextEncoder().encode(text).length > limit) fail();
  const obj = JSON.parse(text);
  const record = (v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v);
  if (
    !record(obj) ||
    Object.keys(obj).length !== 6 ||
    obj.schema !== 1 ||
    !Number.isSafeInteger(obj.team) ||
    obj.team < 0 ||
    !record(obj.boards) ||
    Object.keys(obj.boards).length !== 2 ||
    typeof obj.revision !== "string" ||
    !obj.revision ||
    obj.revision.length > 256
  )
    fail();
  for (const label of [obj.career, obj.name])
    if (
      typeof label !== "string" ||
      !label.trim() ||
      label !== label.trim() ||
      label.length > 60
    )
      fail();
  for (const lines of [obj.boards.NHL, obj.boards.AHL]) {
    if (!record(lines)) fail();
    for (const [s, k] of Object.entries(lines)) {
      if (!slots.includes(s) || typeof k !== "string" || k.length > 384)
        throw Error("Unknown slot or invalid player key.");
      const id = JSON.parse(k);
      if (
        !Array.isArray(id) ||
        id.length !== 3 ||
        !Number.isSafeInteger(id[0]) ||
        !id.slice(1).every((v) => v === null || typeof v === "string") ||
        (id[0] > 0 ? id[2] !== null : typeof id[2] !== "string") ||
        JSON.stringify(id) !== k
      )
        fail();
    }
  }
  return obj;
}
export function reconcile(d: League, draft: Draft) {
  const rows = depth(d),
    next = blank();
  for (const c of ["NHL", "AHL"] as const) {
    const ids = new Set(
      rows.filter((r) => r.group.startsWith(c)).map((r) => keyOf(r.p)),
    );
    for (const [slot, id] of Object.entries(draft.boards[c]))
      if (ids.has(id)) next[c][slot] = id;
  }
  return {
    next,
    changed: draft.revision !== d.version || draft.team !== d.controlledTeam,
  };
}

export const usd = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
export function commitments(players: Player[]) {
  return [0, 1, 2].map((year) => {
    let amount = 0,
      missing = 0;
    for (const p of players) {
      if (!(p.term > 0)) {
        missing++;
        continue;
      }
      if (p.term <= year) continue;
      if (Number.isFinite(p.salary) && p.salary > 0) amount += p.salary;
      else missing++;
    }
    return { amount, missing };
  });
}

export function tradeDelta(outgoing: Player[], incoming: Player[]) {
  const players = [...outgoing, ...incoming];
  if (new Set(players.map(keyOf)).size !== players.length)
    throw Error("Duplicate ownership");
  if (players.some((p) => !Number.isFinite(p.salary) || p.salary <= 0))
    return null;
  const sum = (rows: Player[]) => rows.reduce((v, p) => v + p.salary, 0);
  return sum(incoming) - sum(outgoing);
}

export function reviewBoards(d: League, boards: Boards) {
  const rows = depth(d),
    next = blank(),
    flags: {
      club: keyof Boards;
      slot: string;
      reason: string;
      name: string;
    }[] = [];
  const index = new Map<string, Player[]>();
  for (const p of d.players) {
    const k = keyOf(p);
    index.set(k, [...(index.get(k) ?? []), p]);
  }
  for (const club of ["NHL", "AHL"] as const) {
    const lines = boards[club],
      pool = rows.filter((r) => r.group.startsWith(club)).map((r) => r.p);
    const warnings = issues(pool, lines);
    for (const [i, slot] of slots.entries()) {
      const id = lines[slot],
        found = index.get(id) ?? [],
        p = found[0];
      const target = club === "NHL" ? d.controlledTeam : d.overview.affiliate;
      const reason = !id
        ? i < 20
          ? "Vacant"
          : ""
        : found.length > 1
          ? "Ambiguous identity"
          : !p
            ? "Unavailable"
            : target == null
              ? "Unverified club"
              : p.team !== target
                ? "Moved to " + (d.teams?.[p.team] ?? p.team)
                : !pool.includes(p)
                  ? "Unavailable contract or ownership"
                  : (warnings[slot] ?? "");
      if (reason)
        flags.push({
          club,
          slot,
          reason,
          name: p?.name ?? (id ? "Missing player" : "Vacancy"),
        });
      if (id && (!reason || (i >= 20 && i < 28 && reason === "Injured")))
        next[club][slot] = id;
    }
    const dressed = new Set(slots.slice(0, 18).map((s) => next[club][s]));
    for (const slot of slots.slice(28)) {
      const id = next[club][slot];
      if (id && !dressed.has(id)) {
        flags.push({
          club,
          slot,
          reason: "Requires dressed skater",
          name: index.get(id)?.[0]?.name ?? "Unknown",
        });
        delete next[club][slot];
      }
    }
    for (const unit of ["PP1", "PP2", "PK1", "PK2", "3-on-3"]) {
      const group = slots.filter((s) => s.startsWith(unit + " "));
      if (group.some((s) => next[club][s]))
        for (const slot of group)
          if (!next[club][slot])
            flags.push({
              club,
              slot,
              name: "Vacancy",
              reason: "Incomplete unit",
            });
    }
  }
  return { flags, next };
}
