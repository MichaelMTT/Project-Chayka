import type { Player, League } from "../types";
export const years = (rows: Player[]) =>
  [
    ...new Set(
      rows
        .map((p) => p.prospectYear)
        .filter(
          (y): y is number =>
            y != null && Number.isInteger(y) && y >= 1900 && y <= 9999,
        ),
    ),
  ].sort((a, b) => a - b);
export const pool = (rows: Player[], year: number) =>
  rows
    .filter((p) => p.prospectYear === year)
    .sort(
      (a, b) =>
        (b.bio.overall ?? -1) - (a.bio.overall ?? -1) ||
        a.name.localeCompare(b.name),
    );
export function ageOn(p: Player, now: string | null) {
  const b = p.bio.birth;
  return !now || !b || b > now
    ? null
    : Number(now.slice(0, 4)) -
        Number(b.slice(0, 4)) -
        Number(now.slice(5) < b.slice(5));
}

export const prospectKey = (p: Player) =>
  JSON.stringify([p.playerId ?? 0, p.bio.birth ?? null, p.name]);
export function indexClass(players: Player[]) {
  const index = new Map<string, Player | null>();
  for (const p of players) {
    const id = prospectKey(p);
    index.set(id, index.has(id) ? null : p);
  }
  return index;
}
export const states = ["Assigned", "Watched", "Reviewed", "Passed"];
export type Entry = {
  id: string;
  status: string;
  notes: string;
  priority: number;
  due: string;
  pin: boolean;
};
export type Board = {
  schema: 1;
  career: string;
  year: number;
  name: string;
  revision: string;
  entries: Entry[];
  order: string[];
  picks: string[];
};
export const prefix = "blue-scout-v1/";
export const storageKey = (b: Pick<Board, "career" | "year" | "name">) =>
  prefix + JSON.stringify([b.career, b.year, b.name]);
export const overdue = (e: Entry, day: string | null) =>
  !!day && !!e.due && e.due < day && states.slice(0, 2).includes(e.status);
export const maxBytes = 1024 * 1024;
export function parseBoard(raw: string): Board {
  const fail = () => {
    throw Error("Invalid or oversized scouting board.");
  };
  if (new TextEncoder().encode(raw).length > maxBytes) fail();
  const b = JSON.parse(raw);
  const label = (s: unknown) =>
    typeof s === "string" && !!s.trim() && s.trim() === s && s.length <= 60;
  if (
    !b ||
    b.schema !== 1 ||
    Object.keys(b).length !== 8 ||
    !label(b.career) ||
    !label(b.name) ||
    typeof b.revision !== "string" ||
    !b.revision ||
    b.revision.length > 256 ||
    !Number.isInteger(b.year) ||
    b.year < 1900 ||
    b.year > 9999 ||
    ![b.entries, b.order, b.picks].every(Array.isArray) ||
    b.order.length > 1000 ||
    !b.order.every(label) ||
    b.picks.length > b.order.length
  )
    fail();
  for (const e of b.entries) {
    if (
      !e ||
      Object.keys(e).length !== 6 ||
      !states.includes(e.status) ||
      typeof e.notes !== "string" ||
      e.notes.length > 2000 ||
      typeof e.pin !== "boolean" ||
      ![1, 2, 3].includes(e.priority) ||
      typeof e.due !== "string" ||
      (e.due &&
        (!/^\d{4}-\d\d-\d\d$/.test(e.due) ||
          isNaN(Date.parse(e.due)) ||
          new Date(e.due).toISOString().slice(0, 10) !== e.due))
    )
      fail();
  }
  for (const ids of [b.entries.map((e: Entry) => e.id), b.picks]) {
    if (new Set(ids).size !== ids.length) fail();
    for (const key of ids) {
      if (typeof key !== "string" || key.length > 512) fail();
      const id = JSON.parse(key);
      if (
        !Array.isArray(id) ||
        id.length !== 3 ||
        !Number.isSafeInteger(id[0]) ||
        !(
          id[1] === null ||
          (typeof id[1] === "string" &&
            /^\d{4}-\d\d-\d\d$/.test(id[1]) &&
            !isNaN(Date.parse(id[1])) &&
            new Date(id[1]).toISOString().slice(0, 10) === id[1])
        ) ||
        typeof id[2] !== "string" ||
        !id[2].trim() ||
        JSON.stringify(id) !== key
      )
        fail();
    }
  }
  return b;
}
export function boards() {
  const result: Board[] = [];
  let keys: string[];
  try {
    keys = Object.keys(localStorage);
  } catch {
    return result;
  }
  for (const key of keys.filter((k) => k.startsWith(prefix))) {
    try {
      const board = parseBoard(localStorage.getItem(key)!);
      if (storageKey(board) === key) result.push(board);
    } catch {
      /* Preserve unreadable originals. */
    }
  }
  return result;
}

export function pick(b: Board, id: string, index: Map<string, Player | null>) {
  if (
    !index.get(id) ||
    b.picks.includes(id) ||
    b.picks.length >= b.order.length
  )
    throw Error("Unavailable selection");
  return { ...b, picks: [...b.picks, id] };
}
export const undoPick = (b: Board) => ({ ...b, picks: b.picks.slice(0, -1) });

export function observed(d: League) {
  const clubs = [d.controlledTeam, d.overview.affiliate]
    .filter((id): id is number => id != null)
    .map((id) => d.teams[id]);
  return Array.from(
    new Map(
      d.moves
        .filter((m) => clubs.includes(m.before) || clubs.includes(m.after))
        .map((m) => [
          JSON.stringify([m.name, m.before, m.after, m.observed]),
          m,
        ]),
    ).values(),
  );
}
export const alertKey = (career: string, id: string) =>
  "blue-inbox-v1/" + JSON.stringify([career, id]);

export function projection(before: Player[], after: Player[]) {
  const pay = (pool: Player[], i: number) => {
    let amount = 0,
      missing = 0;
    for (const p of pool) {
      if (!(p.term > 0)) {
        missing++;
        continue;
      }
      if (p.term <= i) continue;
      if (!Number.isFinite(p.salary) || p.salary <= 0) missing++;
      else amount += p.salary;
    }
    return { amount, missing };
  };
  return [0, 1, 2].map((i) => {
    const a = pay(before, i),
      b = pay(after, i);
    return {
      before: a,
      after: b,
      delta: a.missing || b.missing ? null : b.amount - a.amount,
    };
  });
}
export function positionNeeds(pool: Player[]) {
  return Object.entries({ LW: 4, C: 4, RW: 4, LD: 3, RD: 3, G: 2 }).map(
    ([position, target]) => {
      const count = pool.filter(
        (p) => !p.injury && p.position === position,
      ).length;
      return { position, count, need: Math.max(0, target - count) };
    },
  );
}

export function reassociate(
  b: Board,
  old: string,
  id: string,
  index: Map<string, Player | null>,
) {
  if (
    index.get(old) ||
    !index.get(id) ||
    !b.entries.some((e) => e.id === old) ||
    b.entries.some((e) => e.id === id) ||
    (b.picks.includes(old) && b.picks.includes(id))
  )
    throw Error("Conflicting or unavailable prospect.");
  return {
    ...b,
    entries: b.entries.map((e) => (e.id === old ? { ...e, id } : e)),
    picks: b.picks.map((k) => (k === old ? id : k)),
  };
}
