// New supplied careers only. The Dec 27 base and past saves stay immutable.
// An assignment is the last verified destination, never a simulated transaction.
// Dates use the announcing club's local day. See docs/validation/opening-dec30.md.
import type { OpeningPlayer } from "./art.mts";

export const openingRefreshDate = "Dec 30, 2026";
export const assignmentChanges = [
  // Day in December, local player id + original birth, organization, destination.
  [27, "29390-2002-01-04", "PHI", "minors"],
  [27, "15202-1999-05-26", "VAN", "club"],
  [27, "15404-2000-01-02", "VAN", "club"],
  [28, "8673-1993-03-23", "ANA", "club"],
  [28, "22211-2001-06-25", "BOS", "minors"],
  [28, "24816-2002-09-19", "LA", "club"],
  [28, "23067-2003-04-01", "NJD", "minors"],
  [28, "8486136-2003-03-13", "NYI", "minors"],
  [28, "28784-2005-11-30", "SJ", "minors"],
  [28, "26184-2000-01-03", "SJ", "club"],
  [28, "23270-2005-07-06", "SJ", "minors"],
  [28, "10315-1994-02-07", "STL", "minors"],
  [28, "24870-2002-07-03", "TBL", "club"],
  [29, "21116-2003-01-05", "CGY", "minors"],
  [29, "9703-1995-07-12", "DAL", "minors"],
  [29, "25669-2004-06-27", "MTL", "club"],
  [29, "24932-2003-11-17", "MTL", "club"],
  [29, "31436-2002-06-20", "NSH", "club"],
  [29, "31163-2004-03-03", "PIT", "minors"],
  [29, "17765-2000-04-11", "PIT", "minors"],
  [29, "25192-1999-06-04", "TBL", "club"],
  [29, "17469-2001-03-07", "TBL", "club"],
  [29, "23683-2004-03-04", "WPG", "minors"],
  [30, "11912-1996-03-29", "DAL", "minors"],
  [30, "9847-1994-01-21", "EDM", "club"],
  [30, "24867-2002-09-09", "MTL", "minors"],
  [30, "30542-2002-06-06", "NJD", "club"],
  [30, "23924-2005-09-29", "OTT", "minors"],
] as const;

const destinations = new Map<string, (typeof assignmentChanges)[number]>(
  assignmentChanges.map((row) => [row[1], row]),
);
export function openingAssignment(key: string, club: string) {
  const row = destinations.get(key);
  return row && row[2] === club ? row[3] : undefined;
}

// Annual AHL pay on the last year of the active deal. The extension may have
// a different structure in each season. Keep these rates off contract.next.
// Sources in docs/validation/opening-dec30.md.
const affiliateRates = new Map<string, number>([
  ["ANA/22549-2004-01-12", 82_500],
  ["FLA/25482-2004-01-23", 82_500],
  ["BUF/27883-1998-10-19", 300_000],
  ["UT/29694-2004-04-08", 82_500],
  ["LA/31151-2002-11-22", 82_500],
  ["COL/31439-2002-08-12", 85_000],
]);
export function openingAffiliateRate(key: string, club: string, years: number) {
  return years === 1 ? affiliateRates.get(club + "/" + key) : undefined;
}

// Already under contract for 2026–27. Cap charge is distinct from cash pay.
// An extension belongs in openingExtensions2026, joined to the running deal.
export const additionsDec30: { club: string; player: OpeningPlayer }[] = [
  {
    club: "DAL",
    player: {
      name: "Cal Petersen",
      birth: "1994-10-19",
      number: 27,
      nation: "USA",
      position: "G",
      salary: 850000,
      minorSalary: 300000,
      years: 1,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "DET",
    player: {
      name: "Dylan James",
      birth: "2003-10-12",
      number: 70,
      nation: "CAN",
      position: "LW",
      salary: 1050000,
      minorSalary: 82500,
      rookieEligible: true,
      years: 2,
      depth: 0,
      assignment: "club",
    },
  },
  {
    club: "MIN",
    player: {
      name: "Rieger Lorenz",
      birth: "2004-03-30",
      number: 61,
      nation: "CAN",
      position: "LW",
      salary: 1013750,
      minorSalary: 82500,
      rookieEligible: true,
      years: 2,
      depth: 0,
      assignment: "club",
    },
  },
];
