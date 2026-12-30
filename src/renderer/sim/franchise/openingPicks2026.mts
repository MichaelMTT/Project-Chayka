import type { League } from "./types.mts";

// December 27, 2026. Draft year, round, original club, confirmed owner, transaction date.
// The year ledger and evidence for exceptions are in docs/validation/M51.md.
export const openingPickTransfers = [
  [2027, 1, "FLA", "CHI", "2025-03-01"],
  [2027, 2, "BOS", "NYR", "2026-07-01"],
  [2027, 2, "BUF", "WPG", "2026-03-05"],
  [2027, 2, "DAL", "VAN", "2026-03-04"],
  [2027, 2, "DET", "ANA", "2025-06-28"],
  [2027, 2, "FLA", "OTT", "2026-06-21"],
  [2027, 2, "MTL", "DET", "2026-11-22"],
  [2027, 2, "NSH", "DAL", "2026-07-01"],
  [2027, 2, "NYR", "PIT", "2024-07-01"],
  [2027, 2, "SJ", "VAN", "2026-01-19"],
  [2027, 2, "STL", "ANA", "2024-12-14"],
  [2027, 2, "VAN", "CHI", "2024-06-26"],
  [2027, 2, "VGK", "MTL", "2026-10-09"],
  [2027, 3, "ANA", "WSH", "2026-03-05"],
  [2027, 3, "BOS", "CBJ", "2024-03-08"],
  [2027, 3, "CBJ", "COL", "2026-06-25"],
  [2027, 3, "DAL", "CAR", "2025-03-07"],
  [2027, 3, "DET", "MTL", "2026-11-22"],
  [2027, 3, "EDM", "NSH", "2025-12-12"],
  [2027, 3, "LA", "PHI", "2025-03-07"],
  [2027, 3, "MIN", "CGY", "2026-07-02"],
  [2027, 3, "MTL", "VGK", "2026-06-26"],
  [2027, 3, "NJD", "PIT", "2025-03-07"],
  [2027, 3, "PIT", "WSH", "2026-06-25"],
  [2027, 3, "SJ", "BUF", "2026-06-24"],
  [2027, 3, "TBL", "CHI", "2026-06-01"],
  [2027, 3, "WSH", "CBJ", "2025-12-29"],
  [2027, 4, "ANA", "STL", "2024-12-14"],
  [2027, 4, "CGY", "COL", "2026-03-06"],
  [2027, 4, "EDM", "UT", "2025-05-07"],
  [2027, 4, "FLA", "LA", "2026-12-12"],
  [2027, 4, "NJD", "WSH", "2026-06-25"],
  [2027, 4, "NYR", "NSH", "2024-11-25"],
  [2027, 4, "PIT", "VAN", "2025-07-13"],
  [2027, 4, "TOR", "TBL", "2026-07-01"],
  [2027, 4, "WPG", "BOS", "2026-06-27"],
  [2027, 5, "BOS", "EDM", "2025-07-01"],
  [2027, 5, "CHI", "SJ", "2026-01-16"],
  [2027, 5, "COL", "NSH", "2026-03-04"],
  [2027, 5, "LA", "PHI", "2026-12-12"],
  [2027, 5, "OTT", "VAN", "2026-06-27"],
  [2027, 5, "SJ", "COL", "2024-12-09"],
  [2027, 5, "TBL", "UT", "2025-05-07"],
  [2027, 6, "NJD", "NYI", "2026-01-27"],
  [2027, 6, "OTT", "CHI", "2026-06-26"],
  [2027, 6, "PHI", "TOR", "2025-03-07"],
  [2027, 6, "WSH", "FLA", "2025-06-26"],
  [2027, 7, "CGY", "ANA", "2026-03-06"],
  [2027, 7, "DET", "VGK", "2026-07-01"],
  [2027, 7, "LA", "MTL", "2026-06-27"],
  [2027, 7, "NJD", "WPG", "2026-10-23"],
  [2027, 7, "OTT", "WSH", "2025-06-28"],
  [2027, 7, "SJ", "FLA", "2025-03-06"],
  [2027, 7, "VGK", "DET", "2026-06-27"],
  [2027, 7, "WSH", "NJD", "2026-11-01"],
  [2028, 1, "FLA", "UT", "2026-06-26"],
  [2028, 2, "CBJ", "VAN", "2026-03-05"],
  [2028, 2, "COL", "PIT", "2026-02-24"],
  [2028, 2, "DAL", "PIT", "2025-07-10"],
  [2028, 2, "DET", "MTL", "2026-11-22"],
  [2028, 2, "EDM", "CHI", "2026-03-02"],
  [2028, 2, "MIN", "NSH", "2026-03-03"],
  [2028, 2, "NJD", "NSH", "2026-09-01"],
  [2028, 2, "TBL", "LA", "2026-03-06"],
  [2028, 2, "VGK", "CGY", "2026-01-18"],
  [2028, 3, "EDM", "BUF", "2026-07-01"],
  [2028, 3, "FLA", "VGK", "2026-06-29"],
  [2028, 3, "SJ", "PIT", "2025-07-01"],
  [2028, 3, "STL", "EDM", "2024-08-20"],
  [2028, 3, "TOR", "TBL", "2026-07-01"],
  [2028, 3, "VGK", "DAL", "2026-07-01"],
  [2028, 4, "MIN", "CGY", "2026-07-02"],
  [2028, 4, "MTL", "DET", "2026-11-22"],
  [2028, 4, "NYR", "BOS", "2026-07-01"],
  [2028, 4, "PIT", "TOR", "2026-07-01"],
  [2028, 4, "SJ", "CHI", "2026-01-08"],
  [2028, 4, "TOR", "VAN", "2025-07-17"],
  [2028, 5, "CBJ", "COL", "2026-06-25"],
  [2028, 5, "PIT", "NSH", "2026-06-27"],
  [2028, 5, "SJ", "CBJ", "2026-06-27"],
  [2028, 7, "BUF", "EDM", "2026-07-01"],
  [2028, 7, "CGY", "PHI", "2025-01-31"],
  [2028, 7, "CHI", "SJ", "2026-01-08"],
  [2029, 2, "EDM", "PIT", "2025-12-12"],
  [2029, 2, "MIN", "CGY", "2026-07-02"],
  [2029, 2, "NJD", "WPG", "2026-10-23"],
  [2029, 2, "VGK", "WSH", "2026-03-05"],
  [2029, 3, "COL", "VAN", "2026-06-29"],
  [2029, 3, "DET", "VGK", "2026-07-01"],
  [2029, 4, "DAL", "VAN", "2026-03-04"],
  [2029, 4, "NYR", "VAN", "2026-11-20"],
] as const;

// Draft year, original club, recipient, protected places, transaction date.
export const openingPickProtections = [
  [2027, "MTL", "DET", 10, "2026-11-22"],
  [2027, "VGK", "NJD", 10, "2026-06-23"],
  [2028, "DAL", "CAR", 10, "2025-03-07"],
  [2028, "NYR", "VGK", 10, "2026-06-26"],
  [2029, "FLA", "OTT", 10, "2026-06-21"],
  [2029, "MTL", "DET", 10, "2026-11-22"],
  [2030, "NYR", "VAN", 10, "2026-07-01"],
] as const;

// Draft year, round, original club, last verified owner, date of the unresolved obligation.
export const openingPickHolds = [
  [2027, 1, "COL", "COL", "2026-03-05"],
  [2027, 1, "EDM", "EDM", "2026-03-04"],
  [2027, 1, "TBL", "TBL", "2025-03-05"],
  [2027, 1, "TOR", "TOR", "2025-03-07"],
  [2027, 2, "CBJ", "SEA", "2026-09-28"],
  [2027, 2, "COL", "COL", "2026-03-06"],
  [2027, 2, "MIN", "COL", "2026-03-06"],
  [2027, 2, "WPG", "SEA", "2026-09-28"],
  [2027, 3, "TOR", "UT", "2026-07-01"],
  [2027, 3, "UT", "UT", "2026-07-01"],
  [2027, 5, "NYR", "NYR", "2026-12-16"],
  [2027, 6, "NYR", "NYR", "2026-12-16"],
  [2028, 1, "COL", "COL", "2026-09-01"],
  [2028, 1, "EDM", "EDM", "2026-03-04"],
  [2028, 1, "TBL", "TBL", "2025-03-05"],
  [2028, 1, "TOR", "TOR", "2025-03-07"],
  [2028, 2, "BOS", "BOS", "2026-07-01"],
  [2028, 3, "BOS", "BOS", "2026-07-01"],
  [2028, 3, "TBL", "TBL", "2025-03-05"],
  [2029, 1, "COL", "COL", "2026-09-01"],
] as const;

/** Apply the dated pick inventory only when creating the supplied 2026 NHL career. */
export function seedOpeningPicks(l: League) {
  const clubs = new Map(l.clubs.map((club) => [club.short, club.id]));
  const picks = new Map(l.picks.map((pick) => [pick.id, pick]));
  for (const [year, round, original, owner] of openingPickTransfers) {
    const pick = picks.get(pickId(year, round, clubs.get(original)));
    const to = clubs.get(owner);
    if (pick && to) pick.owner = to;
  }
  for (const [year, round, original, owner] of openingPickHolds) {
    const pick = picks.get(pickId(year, round, clubs.get(original)));
    const to = clubs.get(owner);
    if (pick && to) {
      pick.owner = to;
      pick.openingHold = true;
    }
  }
  for (const [year, original, recipient, target] of openingPickProtections) {
    const from = clubs.get(original);
    const to = clubs.get(recipient);
    if (!from || !to) continue;
    const pick = pickId(year, 1, from);
    const otherwise = pickId(year + 1, 1, from);
    l.conditions.push({
      id: "opening-" + pick,
      kind: "lottery",
      subject: from,
      target,
      from,
      to,
      pick,
      otherwise,
      season: year - 1,
    });
  }
}

const pickId = (year: number, round: number, club: string | undefined) =>
  `${year}-${round}-${club}`;
