import type { League } from "./types.mts";

/** Earlier copies of a career, made on their own as the calendar moves. */
export type Backup = {
  key: string;
  id: string;
  /** Date in the career */
  date: string;
  season: number;
  phase: League["phase"];
  /** When the copy was made, in milliseconds */
  made: number;
  /** `converted` is the career as an earlier version left it. */
  why: "calendar" | "replaced" | "restored" | "converted" | "appointment";
  league: League;
};
export type BackupInfo = Omit<Backup, "league">;
/** A copy is due when the career enters a new month or phase. */
export const backupDue = (last: Pick<BackupInfo, "date" | "phase"> | undefined, l: League) =>
  !last || last.date.slice(0, 7) !== l.date.slice(0, 7) || last.phase !== l.phase;
export const makeBackup = (l: League, why: Backup["why"], made: number): Backup => ({
  key: `${l.id}/${String(made).padStart(15, "0")}`,
  id: l.id,
  date: l.date,
  season: l.season,
  phase: l.phase,
  made,
  why,
  league: l,
});
/**
 * Copies to delete: all but the newest six and the last one of each of the four seasons before. A copy
 * made before a conversion always stays.
 */
export function expired(list: BackupInfo[]): string[] {
  const sorted = list.filter((b) => b.why !== "converted").sort((a, b) => b.made - a.made),
    newest = sorted.slice(0, 6);
  const keep = new Set(newest.map((b) => b.key)),
    seasons = new Set(newest.map((b) => b.season));
  let more = 4;
  for (const b of sorted.slice(6))
    if (more && !seasons.has(b.season)) {
      seasons.add(b.season);
      keep.add(b.key);
      more--;
    }
  return sorted.filter((b) => !keep.has(b.key)).map((b) => b.key);
}
