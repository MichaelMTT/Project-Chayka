import { validDomestic } from "./domesticSelection.mts";
import { validAppearances } from "./appearances.mts";
import { draftYear, firstDraft } from "./draftEligibility.mts";
import { validWatch } from "./worldWatch.mts";
import { validDatabase } from "./database.mts";
import { validHistory } from "./transactions.mts";
import { acceptInvitation } from "./season.mts";
import { validEmploymentFile } from "./jobTransfer.mts";
import { validPlacement } from "./abroad.mts";
import { legacySlot } from "./careerIdentity.mts";
import { careerSnapshot, isCareerSnapshot, type CareerSnapshot } from "./careerMetrics.mts";
export { newCareer } from "./careerIdentity.mts";
import { validPreseason } from "./preseason.mts";
import { validLineLocks } from "./lineLocks.mts";
import { validNotes } from "./agents.mts";
import { validAffiliate, validBenchLines } from "./affiliateCheck.mts";
import { validCoach } from "./coach.mts";
import { validOffers, validPay } from "./offers.mts";
import { validPastTrades } from "./pastTrades.mts";
import { validSecondCareers } from "./secondCareers.mts";
import { economy, hockeyOffice } from "./office.mts";
import { expired, makeBackup, type Backup, type BackupInfo } from "./backups.mts";
import { iceProblem } from "./iceTime.mts";
import { validTrades } from "./friends.mts";
import { validLeaders } from "./leaders.mts";
import { promiseNames } from "./promises.mts";
import type { Archive, League } from "./types.mts";
import { validMocks } from "./mocks.mts";
import { validPeaks } from "./peaks.mts";
import { validPlan } from "./plans.mts";
import { SCHEMA, upgrade } from "./upgrade.mts";

/**
 * Careers, watched games and backups live in IndexedDB, because a career outgrows localStorage
 * within a season. A write is one transaction: it happens in full or not at all.
 */
const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const r = indexedDB.open("project-chayka", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("careers", { keyPath: "id" });
      r.result.createObjectStore("games", { keyPath: "key" });
      r.result.createObjectStore("backups", { keyPath: "key" });
    };
    r.onsuccess = () => {
      void navigator.storage?.persist?.().catch(() => false);
      done(r.result);
    };
    r.onerror = () => fail(r.error);
  });
let db: Promise<IDBDatabase> | undefined;
const database = () =>
  (db ??= open().catch((e) => {
    db = undefined;
    throw e;
  }));
async function run<T>(
  store: string,
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const d = await database();
  return new Promise((done, fail) => {
    const t = d.transaction(store, mode);
    const r = work(t.objectStore(store));
    // Wait for the transaction, not the request, so a full disk is reported.
    t.oncomplete = () => done(r.result);
    t.onerror = t.onabort = () =>
      fail(t.error ?? r.error ?? new Error("The storage transaction was interrupted."));
  });
}
/** Only the opaque profile ID links careers. Never copy profile names or portraits. */
const profileId = (id: unknown) =>
  typeof id === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)
    ? id
    : undefined;
export type CareerEntry = {
  gmId?: string;
  id: string;
  snapshot: CareerSnapshot;
  status: "available" | "damaged" | "deleted";
  legacy: boolean;
};

// Reserved range in the existing key store. Backup keys always start with "bl-".
// Old builds can still open the same DB. No new store, backup scan or save migration.
const board = "my-career:";
const boardRange = () => IDBKeyRange.bound(board, board + "\uffff");
type Row = { key: string; version: 1; gmId?: string; snapshot?: CareerSnapshot };
const usable = (row: Row | undefined, id: string) =>
  row?.version === 1 && isCareerSnapshot(row.snapshot) && row.snapshot.careerId === id
    ? row.snapshot
    : undefined;

// A replacement file or rollback may tell a different story even at the same date.
// Do not carry evidence over from the timeline it replaces.
const replacements = new WeakSet<League>();
export function importedCareer(l: League): League {
  replacements.add(l);
  return l;
}

/** Commit both stores together. Even synchronous clone errors must roll the transaction back. */
async function editCareer(
  id: string,
  work: (slots: IDBObjectStore, index: IDBObjectStore, key: string) => void,
) {
  const d = await database();
  return new Promise<string>((done, fail) => {
    const t = d.transaction(["careers", "backups"], "readwrite");
    t.onabort = () => fail(t.error ?? new Error("The storage transaction was interrupted."));
    t.oncomplete = () => done(id);
    try {
      work(t.objectStore("careers"), t.objectStore("backups"), board + id);
    } catch (e) {
      t.abort();
      fail(e);
    }
  });
}

function checkpoint(index: IDBObjectStore, key: string, l: League, prior?: CareerSnapshot) {
  try {
    const snapshot = careerSnapshot(l, prior);
    index.put({ key, version: 1, gmId: profileId(l.gm?.id), snapshot } satisfies Row).onerror = (
      event,
    ) => {
      event.preventDefault();
      index.delete(key);
    };
  } catch {
    // A broken summary must not block saving or leave stale results.
    index.delete(key);
  }
}

/** Only the transfer transaction or an explicit import/restore may move a slot
 * between appointments. Keep this fence separate from resettable board entries. */
const fenceKey = (id: string) => "appointment:" + id;
export function appointment(l: League) {
  return JSON.stringify([
    l.id,
    l.gm?.id,
    l.user,
    l.employment?.jobs.appointments.at(-1)?.id ?? "initial-" + l.user,
  ]);
}

/** A strict transaction. A failed checkpoint, backup or stale invitation leaves
 * the original career in place. Nothing is published to the previous renderer. */
export async function commitInvitation(shown: League, offerId: string) {
  const source = JSON.stringify(shown);
  const next = checkLeague(acceptInvitation(shown, offerId));
  const id = shown.id;
  await editCareer(id, (slots, index, key) => {
    const stored = slots.get(id),
      old = index.get(key);
    old.onsuccess = () => {
      if (
        !stored.result ||
        JSON.stringify(stored.result) !== source ||
        JSON.stringify(shown) !== source
      ) {
        slots.transaction.abort();
        return;
      }
      const prior =
        old.result?.gmId === profileId(shown.gm?.id) ? usable(old.result, id) : undefined;
      const snapshot = careerSnapshot(next, prior);
      if (!isCareerSnapshot(snapshot) || snapshot.tenures == null) {
        slots.transaction.abort();
        return;
      }
      index.add(makeBackup(stored.result, "appointment", Date.now()));
      slots.put(next);
      index.put({ key, version: 1, gmId: profileId(next.gm?.id), snapshot } satisfies Row);
      index.put({ key: fenceKey(id), post: appointment(next) });
    };
  });
}

/** Replace one slot's summary, atomically with the save. Backups never add entries. */
export async function saveLeague(l: League) {
  const id = await editCareer(l.id, (slots, index, key) => {
    const fence = index.get(fenceKey(l.id));
    const previous = index.get(key);
    previous.onsuccess = () => {
      if (replacements.has(l)) index.put({ key: fenceKey(l.id), post: appointment(l) });
      else if (
        (fence.result && fence.result.post !== appointment(l)) ||
        (!fence.result && (l.employment?.starts.length ?? 0) > 1)
      ) {
        slots.transaction.abort();
        return;
      }
      slots.put(l);
      const same = !replacements.has(l) && previous.result?.gmId === profileId(l.gm?.id);
      checkpoint(index, key, l, same ? usable(previous.result, l.id) : undefined);
    };
  });
  replacements.delete(l);
  return id;
}

/** Called on board open with the menu's already loaded slots. Never reopen all careers. */
export async function listCareerIndex(saved: Saved[]): Promise<CareerEntry[]> {
  const rows = await run<Row[]>("backups", "readonly", (s) => s.getAll(boardRange()));
  const slots = new Map(saved.map((s) => [s.id, s.league]));
  const entries = new Map<string, CareerEntry>();
  const hidden = new Set<string>();
  let reset = false;
  for (const row of rows) {
    const id = row.key.slice(board.length);
    if (!id) {
      reset = true;
      continue;
    }
    if (row.version === 1 && !("snapshot" in row)) {
      hidden.add(id);
      continue;
    }
    const snapshot = usable(row, id);
    if (!snapshot) continue;
    const status = !slots.has(id) ? "deleted" : slots.get(id) ? "available" : "damaged";
    entries.set(id, { id, gmId: profileId(row.gmId), snapshot, status, legacy: legacySlot(id) });
  }
  for (const [id, l] of slots) {
    if (!l || hidden.has(id)) continue;
    const known = entries.get(id);
    if (
      known?.snapshot.date === l.date &&
      known.snapshot.clubId === l.user &&
      known.gmId === profileId(l.gm?.id)
    )
      continue;
    if (!known && reset) continue;
    // Older installations have no sidecar. Preview only, until the next actual save.
    entries.set(id, {
      id,
      gmId: profileId(l.gm?.id),
      snapshot: careerSnapshot(l),
      status: "available",
      legacy: legacySlot(id),
    });
  }
  return [...entries.values()];
}

/** A tombstone suppresses legacy backfill until the next successful save of this slot. */
export async function forgetCareer(id: string) {
  if (!/^bl-[\w-]+$/.test(id)) throw Error("Invalid career ID.");
  await run("backups", "readwrite", (s) => s.put({ key: board + id, version: 1 }));
}
export async function resetCareerIndex() {
  await run("backups", "readwrite", (s) => {
    s.delete(boardRange());
    return s.put({ key: board, version: 1 });
  });
}
export const deleteLeague = async (id: string) => {
  for (const g of await listGames(id)) await run("games", "readwrite", (s) => s.delete(g.key));
  for (const b of await listBackups(id)) await run("backups", "readwrite", (s) => s.delete(b.key));
  await editCareer(id, (slots, index, key) => {
    index.delete(fenceKey(id));
    const known = index.get(key);
    const reset = index.get(board);
    reset.onsuccess = () => {
      if (known.result || reset.result) {
        slots.delete(id);
        return;
      }
      // A legacy slot can be deleted before its first save or board visit.
      const old = slots.get(id);
      old.onsuccess = () => {
        if (old.result) {
          try {
            checkpoint(index, key, checkLeague(old.result));
          } catch {
            // A damaged slot can still be deleted.
          }
        }
        slots.delete(id);
      };
    };
  });
};
export type Saved = { id: string; league: League | null; error: string };
/** Every stored career. A damaged one is listed with its error, so its backups can be reached. */
export const listLeagues = async (): Promise<Saved[]> =>
  (await run<{ id: string }[]>("careers", "readonly", (s) => s.getAll())).map((v) => {
    try {
      return { id: v.id, league: checkLeague(v), error: "" };
    } catch (e) {
      return { id: v.id, league: null, error: e instanceof Error ? e.message : String(e) };
    }
  });
/**
 * Opens a career. One from an earlier version is converted, and kept as it was first. If that copy
 * cannot be written, the career does not open and nothing is lost.
 */
export async function loadLeague(id: string) {
  const stored = await run<League>("careers", "readonly", (s) => s.get(id));
  const l = checkLeague(stored);
  if (
    l !== stored &&
    !(await listBackups(id)).some((b) => b.why === "converted" && b.date === stored.date)
  )
    await backUp(stored, "converted");
  return l;
}

export const saveGame = (a: Archive) => run("games", "readwrite", (s) => s.put(a));
export const loadGame = (leagueId: string, gameId: string) =>
  run<Archive | undefined>("games", "readonly", (s) => s.get(leagueId + "/" + gameId));
export const listGames = (leagueId: string) =>
  run<Archive[]>("games", "readonly", (s) =>
    s.getAll(IDBKeyRange.bound(leagueId + "/", leagueId + "/\uffff")),
  );

const within = (id: string) => IDBKeyRange.bound(id + "/", id + "/\uffff");
/** Newest first */
export const listBackups = async (id: string): Promise<BackupInfo[]> =>
  (await run<Backup[]>("backups", "readonly", (s) => s.getAll(within(id))))
    .map(({ league: _, ...info }) => info)
    .sort((a, b) => b.made - a.made);
/** Keeps a copy of a career as it is now, and drops the copies that are no longer worth keeping. */
export async function backUp(l: League, why: Backup["why"] = "calendar") {
  await run("backups", "readwrite", (s) => s.put(makeBackup(l, why, Date.now())));
  for (const key of expired(await listBackups(l.id)))
    await run("backups", "readwrite", (s) => s.delete(key));
}
/** The career from a backup. The one it replaces is kept as a backup first. */
export async function restore(key: string): Promise<League> {
  const b = await run<Backup | undefined>("backups", "readonly", (s) => s.get(key));
  if (!b) throw Error("That backup no longer exists.");
  const league = checkLeague(b.league);
  const now = await run<unknown>("careers", "readonly", (s) => s.get(b.id));
  let current: League | undefined;
  try {
    if (now) current = checkLeague(now);
  } catch {
    // The stored career is damaged, which is why it is being replaced.
  }
  if (current) {
    try {
      await backUp(current, "restored");
    } catch (e) {
      throw new Error(
        "Restore stopped. The current career could not be backed up. " +
          (e instanceof Error ? e.message : String(e)),
      );
    }
  }
  await saveLeague(importedCareer(league));
  return league;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null &&
  typeof v === "object" &&
  [Object.prototype, null].includes(Object.getPrototypeOf(v));
const validDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\d$/.test(v)) return false;
  const time = Date.parse(v);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === v;
};
// A season already in progress on upgrade may have unassigned earlier games.
function validStints(line: import("./types.mts").SeasonLine, clubs: Set<string>) {
  if (line?.stints === undefined) return true;
  const a = line.stints;
  if (!Array.isArray(a) || !a.length || a.length > line.gp) return false;
  let previous = "",
    team = "";
  const totals = [0, 0, 0, 0, 0, 0];
  for (const row of a) {
    if (!Array.isArray(row) || row.length !== 9) return false;
    const [id, first, last, games, seconds, ...counts] = row;
    if (
      !clubs.has(id) ||
      (id === team && first === previous) ||
      !validDate(first) ||
      !validDate(last) ||
      first > last ||
      first < previous ||
      !Number.isSafeInteger(games) ||
      games < 1 ||
      !Number.isFinite(seconds) ||
      seconds <= 0 ||
      !counts.every((n) => Number.isSafeInteger(n) && n >= 0)
    )
      return false;
    previous = last;
    team = id;
    for (let i = 0; i < 6; i++) totals[i] += Number(row[i + 3]);
  }
  return (
    team === line.clubId &&
    [line.gp, line.toi, line.g, line.a, line.sa, line.ga].every((n, i) =>
      totals[0] === line.gp ? Math.abs(n - totals[i]) < 1e-5 : n >= totals[i] - 1e-5,
    )
  );
}
const validView = (v: unknown, today: string) => {
  if (!Array.isArray(v) || v.length !== 8) return false;
  const [watched, counted, now, peak, learns, looks, rating, coverage] = v;
  return (
    validDate(watched) &&
    validDate(counted) &&
    counted <= watched &&
    watched <= today &&
    [now, peak, learns, looks].every(Number.isSafeInteger) &&
    Math.abs(learns) <= 100 &&
    looks >= 1 &&
    Number.isFinite(rating) &&
    rating >= 0 &&
    rating <= 100 &&
    Number.isFinite(coverage) &&
    coverage >= 0 &&
    coverage <= 100
  );
};
const validDraftView = (v: unknown, today: string) => {
  if (!Array.isArray(v) || v.length !== 4) return false;
  const [date, low, high, confidence] = v;
  return (
    validDate(date) &&
    date <= today &&
    [low, high].every(Number.isSafeInteger) &&
    low >= 30 &&
    high <= 99 &&
    high > low &&
    ["Low", "Moderate", "High"].includes(confidence)
  );
};

/** Refuses anything that is not a complete career, so a bad file never replaces a good one. */
export function checkLeague(v: unknown): League {
  let l = upgrade(v) as League;
  const fail = (m: string): never => {
    throw Error("This is not a usable Project Chayka career. " + m);
  };
  if (!l || typeof l !== "object" || l.schema !== SCHEMA) fail("Unknown format.");
  if (!validHistory(l.moves) || (l.earlierMoves !== undefined && !validHistory(l.earlierMoves)))
    fail("Invalid transaction history.");
  if (l.worldWatch !== undefined && !validWatch(l.worldWatch)) fail("Invalid world watchlist.");
  if (l.database !== undefined && !validDatabase(l.database))
    fail("The choice of leagues is damaged.");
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
    (l.config.nhlRules !== undefined && typeof l.config.nhlRules !== "boolean") ||
    (l.config.clubIdentity !== undefined && typeof l.config.clubIdentity !== "boolean") ||
    l.clubs.some(
      (c) =>
        c?.openingAdjustment !== undefined &&
        (!Number.isSafeInteger(c.openingAdjustment) || Math.abs(c.openingAdjustment) > 400_000_000),
    ) ||
    Object.values(l.players).some(
      (p) => p?.estimatedRating !== undefined && typeof p.estimatedRating !== "boolean",
    ) ||
    Object.values(l.players).some(
      (p) =>
        (p?.height !== undefined &&
          (!Number.isInteger(p.height) || p.height < 60 || p.height > 84)) ||
        (p?.weight !== undefined &&
          (!Number.isInteger(p.weight) || p.weight < 120 || p.weight > 330)),
    ) ||
    Object.values(l.players).some(
      (p) =>
        p?.alternate !== undefined &&
        (p.position === "G" || !["C", "LW", "RW", "LD", "RD"].includes(p.alternate)),
    ) ||
    Object.values(l.players).some(
      (p) =>
        p?.contract?.openingHit !== undefined &&
        (!Number.isSafeInteger(p.contract.openingHit) || p.contract.openingHit < 0),
    ) ||
    Object.values(l.players).some((p) => {
      if (p?.status !== "affiliate") return p?.ahlDeal !== undefined;
      const a = p.ahlDeal;
      return (
        !a ||
        p.clubId !== null ||
        p.contract !== null ||
        !!p.abroad ||
        !l.clubs.some((c) => c.id === a.clubId) ||
        l.waivers.some((w) => w.playerId === p.id) ||
        (a.salary === undefined ? !p.real : !Number.isSafeInteger(a.salary) || a.salary <= 0) ||
        (a.through === undefined
          ? !p.real
          : !Number.isSafeInteger(a.through) || a.through < l.season)
      );
    }) ||
    !l.scouting ||
    !l.affiliate ||
    Object.values(l.players).some((p) => {
      const c = p?.contract;
      return !!c && (!validPay(c) || (!!c.next && !validPay(c.next)));
    }) ||
    !Number.isInteger(l.rng) ||
    !/^\d{4}-\d\d-\d\d$/.test(l.date)
  )
    fail("Data is missing.");
  if (
    Object.values(l.players).some(
      (p) => p?.away !== undefined && (!Number.isSafeInteger(p.away) || p.away < 0 || p.away > 366),
    )
  )
    fail("The days a player was hurt are damaged.");
  if (
    Object.values(l.players).some((p) => {
      const watch = p?.recoveryWatch;
      return (
        watch !== undefined &&
        (!isRecord(watch) ||
          typeof watch.clubId !== "string" ||
          !l.clubs.some((c) => c.id === watch.clubId) ||
          !validDate(watch.checked) ||
          watch.checked > l.date ||
          !Array.isArray(watch.window) ||
          watch.window.length !== 2 ||
          !watch.window.every(validDate) ||
          watch.window[0] > watch.window[1])
      );
    })
  )
    fail("A medical follow-up is damaged.");
  if (
    Object.values(l.players).some(
      (p) => p?.plan !== undefined && !validPlan(l, p, isRecord, validDate),
    )
  )
    fail("A development plan is damaged.");
  for (const p of Object.values(l.players)) {
    if (p && !validDomestic(l, p)) fail("Domestic player history is damaged.");
    if (!validAppearances(p?.appearances, l.season, l.date)) fail("Dated appearances are damaged.");
    const injury = p?.injury;
    if (!injury || injury.overlapping === undefined) continue;
    if (
      !Array.isArray(injury.overlapping) ||
      [injury, ...injury.overlapping].some(
        (x) =>
          !isRecord(x) ||
          typeof x.description !== "string" ||
          !x.description.trim() ||
          !validDate(x.until) ||
          x.until > injury.until ||
          (x.days !== undefined && (!Number.isSafeInteger(x.days) || x.days < 1)) ||
          (x.slipped !== undefined && typeof x.slipped !== "boolean") ||
          (x !== injury && "overlapping" in x),
      )
    )
      fail("A player's overlapping injuries are damaged.");
  }
  const story = l.prospectSpotlight;
  if (story !== undefined) {
    const player = story && l.players[story.playerId];
    if (
      !player ||
      player.real ||
      player.estimatedBirth ||
      player.id !== story.playerId ||
      !player.id.startsWith("cohort-" + story.draftYear + "-") ||
      player.worldOrigin ||
      !validDate(story.through) ||
      story.through > story.asOf ||
      story.through < l.season + "-07-01" ||
      player.position === "G" ||
      firstDraft(player.birth) !== story.draftYear ||
      story.draftYear !== l.season + 1 ||
      story.asOf !== story.draftYear + "-05-15" ||
      story.asOf > l.date ||
      story.publicRank !== 1 ||
      !Array.isArray(story.evidence) ||
      story.evidence.length !== 2 ||
      story.evidence.some(
        (line, i) =>
          !line ||
          line.season !== l.season - 1 + i ||
          typeof line.league !== "string" ||
          !line.league.trim() ||
          !Number.isSafeInteger(line.games) ||
          line.games < 24 ||
          !Number.isSafeInteger(line.points) ||
          line.points < 1 ||
          !Number.isSafeInteger(line.peers) ||
          line.peers < 12 ||
          !Number.isFinite(line.percentile) ||
          line.percentile < 98 ||
          line.percentile > 100,
      )
    )
      fail("The public prospect story is damaged.");
  }
  const visits = l.draftVisits;
  if (
    visits !== undefined &&
    (!isRecord(visits) ||
      visits.year !== draftYear(l) ||
      !validDate(visits.date) ||
      visits.date > l.date ||
      !isRecord(visits.clubs) ||
      Object.entries(visits.clubs).some(
        ([club, book]) =>
          !l.clubs.some((c) => c.id === club) ||
          !isRecord(book) ||
          !Number.isSafeInteger(book.cursor) ||
          book.cursor < 0 ||
          !isRecord(book.players) ||
          Object.entries(book.players).some(
            ([id, view]) => !Object.hasOwn(l.players, id) || !validView(view, visits.date),
          ),
      ))
  )
    fail("A club draft report is damaged.");
  const { views, drafted, peaks, mocks, secondOpinionScout, secondOpinionActivity } = l.scouting;
  if (
    secondOpinionScout !== undefined &&
    (!isRecord(secondOpinionScout) ||
      !l.clubs.some((c) => c.id === secondOpinionScout.clubId) ||
      typeof secondOpinionScout.scoutId !== "string" ||
      !secondOpinionScout.scoutId)
  )
    fail("A scouting permission is damaged.");
  if (
    secondOpinionActivity !== undefined &&
    (!isRecord(secondOpinionActivity) ||
      !l.clubs.some((c) => c.id === secondOpinionActivity.clubId) ||
      !Array.isArray(secondOpinionActivity.visits) ||
      secondOpinionActivity.visits.length > 7 ||
      secondOpinionActivity.visits.some(
        (v) =>
          !isRecord(v) ||
          !validDate(v.date) ||
          v.date > l.date ||
          typeof v.scoutId !== "string" ||
          !v.scoutId ||
          typeof v.playerId !== "string" ||
          !v.playerId,
      ) ||
      new Set(secondOpinionActivity.visits.map((v) => v.date)).size !==
        secondOpinionActivity.visits.length)
  )
    fail("Delegated scouting activity is damaged.");
  const routed = l.scouting.lastRouteDate;
  if (routed !== undefined && (!validDate(routed) || routed > l.date))
    fail("Invalid scouting route date.");
  const samples = l.scouting.proSamples;
  if (
    samples !== undefined &&
    (!isRecord(samples) ||
      Object.values(samples).some(
        (row) =>
          !isRecord(row) ||
          typeof row.club !== "string" ||
          !validDate(row.date) ||
          row.date > l.date ||
          !Number.isSafeInteger(row.season) ||
          !Number.isSafeInteger(row.games) ||
          row.games < 1 ||
          (row.repeated !== undefined &&
            (!Array.isArray(row.repeated) ||
              row.repeated.length > 3 ||
              new Set(row.repeated).size !== row.repeated.length ||
              row.repeated.some(
                (key: unknown) =>
                  (key !== "shots" && key !== "draws" && key !== "saves") || !row[key],
              ))) ||
          [row.shots, row.draws, row.saves].some(
            (pair) =>
              pair !== undefined &&
              (!Array.isArray(pair) ||
                pair.length !== 2 ||
                !pair.every(Number.isSafeInteger) ||
                pair[0] < 0 ||
                pair[1] < 1 ||
                pair[0] > pair[1]),
          ),
      ))
  )
    fail("A pro scouting sample is damaged.");
  if (mocks !== undefined && !validMocks(mocks, l)) fail("A mock draft is damaged.");
  if (
    views !== undefined &&
    (!isRecord(views) ||
      Object.entries(views).some(
        ([id, scouts]) =>
          !Object.hasOwn(l.players, id) ||
          !isRecord(scouts) ||
          Object.values(scouts).some((view) => !validView(view, l.date)),
      ))
  )
    fail("A scouting report is damaged.");
  if (
    drafted !== undefined &&
    (!isRecord(drafted) ||
      Object.entries(drafted).some(
        ([id, view]) => !Object.hasOwn(l.players, id) || !validDraftView(view, l.date),
      ))
  )
    fail("A draft-day scouting report is damaged.");
  if (
    peaks !== undefined &&
    (!isRecord(peaks) ||
      Object.entries(peaks).some(
        ([id, years]) => !Object.hasOwn(l.players, id) || !validPeaks(years, l.season),
      ))
  )
    fail("The development history is damaged.");
  for (const c of l.clubs)
    if (c.workload !== undefined && ![45, 55, 62, "own"].includes(c.workload))
      fail("A goalie workload is damaged.");
  for (const c of l.clubs) {
    if (c.goalieRest !== undefined && (c.goalieRest !== true || c.workload !== "own"))
      fail("A goalie coach permission is damaged.");
    const wrong = iceProblem(c.iceTime);
    if (wrong) fail(wrong);
  }
  if (l.assistant && (!Array.isArray(l.assistant.keep) || !Array.isArray(l.assistant.called)))
    fail("The assistant's list is damaged.");
  if (l.config.draftHorizon !== undefined && l.config.draftHorizon !== 4)
    fail("The draft horizon is damaged.");
  if (l.picks.some((k) => k?.openingHold !== undefined && k.openingHold !== true))
    fail("An opening draft pick hold is damaged.");
  if (l.config.draftHorizon) {
    const ids = new Set<string>(),
      clubs = new Set(l.clubs.map((c) => c.id));
    for (const k of l.picks) {
      if (
        !k ||
        !clubs.has(k.owner) ||
        !clubs.has(k.original) ||
        ids.has(k.id) ||
        k.id !== `${k.year}-${k.round}-${k.original}` ||
        !Number.isInteger(k.year) ||
        !Number.isInteger(k.round) ||
        k.round < 1 ||
        k.round > l.config.draftRounds
      )
        fail("A draft pick is damaged or duplicated.");
      ids.add(k.id);
    }
  }
  const o = l.office;
  if (l.config.officeVersion !== undefined && ![1, 2, 3].includes(l.config.officeVersion))
    fail("Unknown owner rules.");
  if (o && (l.config.officeVersion ?? 0) >= 2 && l.config.games > 40) {
    const a = o.owner,
      m = o.mandate;
    if (
      !a ||
      ![a.ambition, a.spending, a.involvement, a.patience].every(
        (v) => Number.isInteger(v) && v >= 1 && v <= 3,
      ) ||
      !["Development", "Attendance", "Results"].includes(a.priority) ||
      !Array.isArray(o.updates) ||
      o.updates.some(
        (u) =>
          !u ||
          typeof u.text !== "string" ||
          !Number.isInteger(u.season) ||
          !["Game 20", "Midseason", "Trade deadline", "Final"].includes(u.stage),
      ) ||
      !m ||
      !Number.isInteger(m.start) ||
      ![2, 3].includes(m.years) ||
      !["Open", "Accepted", "Countered"].includes(m.choice) ||
      !["Contending", "Building", "Rebuilding"].includes(m.plan) ||
      ![2, 3, 4].includes(m.cost)
    )
      fail("The owner agreement is damaged.");
  }
  if (o && l.config.officeVersion === 3 && l.config.games > 40) {
    const s = o.sales;
    if (
      !s ||
      !["Delegated", "Access", "Renewals", "Premium"].includes(s.mode) ||
      !Number.isInteger(s.sold) ||
      s.sold < 0 ||
      s.sold > economy.arena ||
      !Number.isInteger(s.dates) ||
      s.dates < 0 ||
      s.dates > l.config.games ||
      ![s.memberPrice, s.priceSum, s.approved, s.protectedStaff].every(
        (n) => Number.isFinite(n) && n >= 0,
      ) ||
      s.memberPrice === 0 ||
      s.priceSum > s.dates * 2 ||
      s.approved > l.config.cap ||
      s.protectedStaff > l.config.cap
    )
      fail("The business office record is damaged.");
  }
  if (o && l.config.officeVersion && (!Number.isSafeInteger(o.youthGames) || o.youthGames! < 0))
    fail("The record of games by young players is damaged.");
  if (
    o &&
    (!o.book?.in ||
      !o.book.out ||
      ![o.price, o.interest, o.trust, o.book.open].every(Number.isFinite) ||
      ![o.past, o.goals, o.reviews, o.home].every(Array.isArray))
  )
    fail("The finances are damaged.");
  if (l.recordBook) {
    const b = l.recordBook;
    const table = (x: unknown) => !!x && typeof x === "object" && !Array.isArray(x);
    if (
      !table(b.current) ||
      !table(b.career) ||
      !table(b.lists) ||
      [b.current, b.career].some((rows) =>
        Object.values(rows).some(
          (r) => !r || ![r.from, r.g, r.a, r.gp, r.so, r.w].every(Number.isInteger),
        ),
      ) ||
      !Number.isInteger(b.season) ||
      typeof b.start !== "string" ||
      !Array.isArray(b.events) ||
      b.events.some(
        (e) =>
          !e ||
          typeof e.text !== "string" ||
          !["club", "league"].includes(e.scope) ||
          !["broken", "tied", "milestone"].includes(e.kind) ||
          typeof e.playoffs !== "boolean" ||
          typeof e.gameId !== "string" ||
          typeof e.clubId !== "string" ||
          typeof e.playerId !== "string" ||
          typeof e.id !== "string" ||
          typeof e.date !== "string",
      ) ||
      Object.values(b.lists).some(
        (a) =>
          !Array.isArray(a) ||
          a.some((m) => !m || typeof m.id !== "string" || !Number.isFinite(m.value)),
      )
    )
      fail("The record book is damaged.");
  }
  if (l.legacy && (!l.legacy.records || !Array.isArray(l.legacy.numbers)))
    fail("The records are damaged.");
  if (
    Object.values(l.players).some(
      ({ promise: v }) =>
        v &&
        (!promiseNames.includes(v.kind) ||
          !Number.isInteger(v.season) ||
          !Array.isArray(v.log) ||
          !v.log.every(Number.isFinite)),
    )
  )
    fail("A promise to a player is damaged.");
  if (
    l.bids !== undefined &&
    (!Array.isArray(l.bids) ||
      l.bids.some(
        (b) =>
          !b ||
          !l.players[b.playerId] ||
          !l.clubs.some((c) => c.id === b.clubId) ||
          ![b.salary, b.years].every((n) => Number.isFinite(n) && n > 0) ||
          !/^\d{4}-\d\d-\d\d$/.test(b.until),
      ))
  )
    fail("Another club's offer is damaged.");
  if (l.world && (!l.world.stats || !l.world.table || !Number.isInteger(l.world.season)))
    fail("The prospect leagues are damaged.");
  if (l.cup && (!l.cup.teams || !l.cup.stats || !Array.isArray(l.cup.games)))
    fail("The world juniors are damaged.");
  const clubs = new Set(l.clubs.map((c) => c.id));
  if (
    l.lotteryWins !== undefined &&
    (!Array.isArray(l.lotteryWins) ||
      l.lotteryWins.some((w) => !w || !clubs.has(w.id) || !Number.isInteger(w.year)))
  )
    fail("The lottery history is damaged.");
  for (const book of [l.stats, l.playoffStats, l.affiliate?.stats, l.affiliate?.playoffStats])
    if (book && Object.values(book).some((line) => !validStints(line, clubs)))
      fail("Club appearance history is damaged.");
  if (!clubs.has(l.user)) fail("Your club is missing.");
  if (l.clubs.some((c) => c.leaders !== undefined && !validLeaders(c.leaders, l.date)))
    fail("The captains are damaged.");
  if (l.clubs.some((c) => c.trades !== undefined && !validTrades(c.trades, l.date)))
    fail("What the teams think of trades is damaged.");
  if (l.agents !== undefined && !validNotes(l.agents, l.date, clubs))
    fail("What the agents remember is damaged.");
  // Legacy notes had no source. Only the saved controlled club is known, even if the player moved.
  if (l.agents?.some((n) => n.clubId === undefined))
    l = {
      ...l,
      agents: l.agents.map((n) => (n.clubId === undefined ? { ...n, clubId: l.user } : n)),
    };
  if (l.pastOffers !== undefined && !validOffers(l.pastOffers, l.date))
    fail("The past contract offers are damaged.");
  if (!validCoach(l)) fail("The manager or legacy coach profile is damaged.");
  if (
    [...Object.values(l.players), ...l.staff].some((x) => x?.real !== undefined && x.real !== true)
  )
    fail("A mark for a real person is damaged.");
  if (
    Object.values(l.players).some(
      (p) => p?.estimatedBirth !== undefined && (p.estimatedBirth !== true || !p.real),
    )
  )
    fail("A mark for an estimated birthday is damaged.");
  if (!validSecondCareers(l)) fail("A former player on a staff is damaged.");
  if (!validEmploymentFile(l)) fail("The GM employment history is damaged.");
  for (const f of l.employment?.files ?? []) {
    if (
      f.drafted !== undefined &&
      (!isRecord(f.drafted) ||
        Object.entries(f.drafted).some(
          ([id, v]) => !Object.hasOwn(l.players, id) || !validDraftView(v, l.date),
        ))
    )
      fail("A former club draft report is damaged.");
    if (
      f.peaks !== undefined &&
      (!isRecord(f.peaks) ||
        Object.entries(f.peaks).some(
          ([id, v]) => !Object.hasOwn(l.players, id) || !validPeaks(v, l.season),
        ))
    )
      fail("A former club scouting report is damaged.");
  }
  if (l.pastTrades !== undefined && !validPastTrades(l.pastTrades, l.date))
    fail("The past trades are damaged.");
  if (l.clubs.some((c) => ![c.field, c.trim].every((x) => /^#[0-9a-f]{6}$/i.test(x))))
    fail("A club colour is invalid.");
  for (const [id, p] of Object.entries(l.players))
    if (
      p.id !== id ||
      !validPlacement(l, p) ||
      (p.firstDeal !== undefined &&
        (!p.firstDeal ||
          !Number.isInteger(p.firstDeal.age) ||
          p.firstDeal.age < 18 ||
          !Number.isInteger(p.firstDeal.season) ||
          (p.firstDeal.eleven !== undefined && !Number.isInteger(p.firstDeal.eleven)))) ||
      !p.ratings ||
      typeof p.name !== "string" ||
      !Array.isArray(p.career) ||
      !Array.isArray(p.minors ?? []) ||
      p.career.some((line) => !validStints(line, clubs)) ||
      p.minors?.some((line) => !validStints(line, clubs)) ||
      (p.clubId !== null && !clubs.has(p.clubId))
    )
      fail("A player record is damaged.");
  if (
    l.clubs.some(
      (c) =>
        c.prospectReviewSeason !== undefined &&
        (!Number.isSafeInteger(c.prospectReviewSeason) ||
          c.prospectReviewSeason < l.config.startYear ||
          c.prospectReviewSeason > l.season),
    )
  )
    fail("The assistant review season is damaged.");
  if (l.clubs.some((c) => c.lines != null && !validBenchLines(c.lines)))
    fail("The saved lineup is damaged.");
  if (l.clubs.some((c) => !validLineLocks(l, c))) fail("The line locks are damaged.");
  if (l.level !== undefined || !validAffiliate(l, isRecord)) fail("The AHL season is damaged.");
  if (l.schedule.some((g) => !clubs.has(g.home) || !clubs.has(g.away)))
    fail("The schedule names an unknown club.");
  if (!validPreseason(l)) fail("The preseason calendar or statistics are damaged.");
  return hockeyOffice(l);
}
