import type { Archive, League } from "./types.mts";
import { SCHEMA, upgrade } from "./upgrade.mts";

/** Careers and watched games live in IndexedDB. A career outgrows localStorage within a season. */
const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const r = indexedDB.open("blue-line-franchise", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("careers", { keyPath: "id" });
      r.result.createObjectStore("games", { keyPath: "key" });
    };
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
  });
let db: Promise<IDBDatabase> | undefined;
async function run<T>(
  store: string,
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const d = await (db ??= open().catch((e) => {
    db = undefined;
    throw e;
  }));
  return new Promise((done, fail) => {
    const t = d.transaction(store, mode);
    const r = work(t.objectStore(store));
    // Wait for the transaction, not the request, so a full disk is reported.
    t.oncomplete = () => done(r.result);
    t.onerror = t.onabort = () => fail(t.error ?? r.error);
  });
}
export const saveLeague = (l: League) => run("careers", "readwrite", (s) => s.put(l));
export const deleteLeague = async (id: string) => {
  for (const g of await listGames(id)) await run("games", "readwrite", (s) => s.delete(g.key));
  await run("careers", "readwrite", (s) => s.delete(id));
};
export const listLeagues = () => run<League[]>("careers", "readonly", (s) => s.getAll());
export const loadLeague = async (id: string) =>
  checkLeague(await run<unknown>("careers", "readonly", (s) => s.get(id)));

export const saveGame = (a: Archive) => run("games", "readwrite", (s) => s.put(a));
export const loadGame = (leagueId: string, gameId: string) =>
  run<Archive | undefined>("games", "readonly", (s) => s.get(leagueId + "/" + gameId));
export const listGames = (leagueId: string) =>
  run<Archive[]>("games", "readonly", (s) =>
    s.getAll(IDBKeyRange.bound(leagueId + "/", leagueId + "/\uffff")),
  );

/** Refuses anything that is not a complete career, so a bad file never replaces a good one. */
export function checkLeague(v: unknown): League {
  const l = upgrade(v) as League;
  const fail = (m: string): never => {
    throw Error("This is not a usable Blue Line career. " + m);
  };
  if (!l || typeof l !== "object" || l.schema !== SCHEMA) fail("Unknown format.");
  if (typeof l.id !== "string" || !/^bl-[\w-]+$/.test(l.id)) fail("The career id is invalid.");
  for (const k of [
    "clubs",
    "staff",
    "schedule",
    "series",
    "picks",
    "news",
    "history",
    "moves",
    "offers",
    "waivers",
    "waives",
    "block",
    "dead",
    "hearings",
    "sheets",
    "conditions",
  ] as const)
    if (!Array.isArray(l[k])) fail(`${k} is missing.`);
  if (
    !l.players ||
    !l.stats ||
    !l.config ||
    !l.scouting ||
    !l.affiliate ||
    !Number.isInteger(l.rng) ||
    !/^\d{4}-\d\d-\d\d$/.test(l.date)
  )
    fail("Data is missing.");
  const clubs = new Set(l.clubs.map((c) => c.id));
  if (!clubs.has(l.user)) fail("Your club is missing.");
  if (l.clubs.some((c) => ![c.field, c.trim].every((x) => /^#[0-9a-f]{6}$/i.test(x))))
    fail("A club colour is invalid.");
  for (const [id, p] of Object.entries(l.players))
    if (
      p.id !== id ||
      !p.ratings ||
      typeof p.name !== "string" ||
      (p.clubId !== null && !clubs.has(p.clubId))
    )
      fail("A player record is damaged.");
  if (l.schedule.some((g) => !clubs.has(g.home) || !clubs.has(g.away)))
    fail("The schedule names an unknown club.");
  return l;
}
