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

// Documented AHL-only deals, duplicate identities and departures. Keep the original
// match requirement, but don't synthesize an NHL deal or release these players to FA.
// See docs/validation/opening-dec30.md. Positive matches only.
const affiliateDeals = new Set([
  "BOS/23021-2003-03-12",
  "BOS/31117-1998-10-22",
  "DAL/12117-1991-02-22",
  "DAL/25150-1997-06-24",
  "DAL/7608-1992-07-25",
  "NYI/11571-1996-02-27",
  "NYI/21154-2003-11-28",
  "NYI/25982-1999-10-03",
  "NYI/26130-2002-06-02",
  "NYI/26154-2000-01-18",
  "NYI/28444-1998-08-08",
  "NYI/29457-2001-03-26",
  "OTT/23755-2004-01-29",
  "OTT/7415-1993-03-10",
  "WSH/15944-2000-03-21",
  "WSH/18294-2002-05-28",
  "WSH/19204-2002-10-17",
  "WSH/19737-2002-03-05",
  "WSH/19796-2002-06-28",
  "WSH/21214-2003-10-05",
  "WSH/21638-2003-08-10",
  "WSH/22872-1998-08-27",
  "WSH/27801-1998-07-19",
  "WSH/31490-2001-03-25",
  "WSH/7510-1992-06-30",
]);
const excludedDepth = new Set([
  ...affiliateDeals,
  ...[
    "BOS/23354-2003-01-28",
    "BOS/27743-1998-10-22",
    "DAL/13611-1998-10-16",
    "DAL/21625-2002-01-01",
    "DAL/22777-2003-01-08",
    "DAL/26156-1998-12-18",
    "NYI/26987-2004-12-27",
    "OTT/22782-2004-03-09",
    "WSH/26689-1998-06-15",
  ],
]);
export const verifiedAhl = (key: string, club: string) => affiliateDeals.has(club + "/" + key);
export function skipOpeningDepth(key: string, club: string, salary: number) {
  return salary === 0 && excludedDepth.has(club + "/" + key);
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
      entrySeason: 2026,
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
      entrySeason: 2026,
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
  {
    club: "DAL",
    player: {
      name: "Jack Anderson",
      birth: "2002-11-14",
      number: 18,
      nation: "USA",
      position: "LD",
      salary: 1050000,
      minorSalary: 85000,
      years: 2,
      entrySeason: 2026,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "DAL",
    player: {
      name: "Christian Fitzgerald",
      birth: "2002-05-31",
      number: 21,
      nation: "CAN",
      position: "C",
      salary: 952500,
      minorSalary: 85000,
      years: 1,
      entrySeason: 2026,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "DAL",
    player: {
      name: "Emil Hemming",
      birth: "2006-06-27",
      number: 39,
      nation: "FIN",
      position: "RW",
      salary: 941667,
      minorSalary: 85000,
      years: 3,
      entrySeason: 2024,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "DAL",
    player: {
      name: "Angus MacDonell",
      birth: "2005-05-11",
      number: 28,
      nation: "CAN",
      position: "C",
      salary: 950000,
      minorSalary: 82500,
      years: 2,
      entrySeason: 2025,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "DAL",
    player: {
      name: "Aram Minnetian",
      birth: "2005-03-19",
      number: 15,
      nation: "USA",
      position: "RD",
      salary: 1075000,
      minorSalary: 82500,
      years: 3,
      entrySeason: 2026,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "OTT",
    player: {
      name: "Matthew Andonovski",
      birth: "2005-03-14",
      number: 2,
      nation: "CAN",
      position: "LD",
      salary: 924166,
      minorSalary: 82500,
      years: 2,
      entrySeason: 2024,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "OTT",
    player: {
      name: "Blake Montgomery",
      birth: "2005-05-04",
      number: 47,
      nation: "USA",
      position: "LW",
      salary: 1075000,
      minorSalary: 85000,
      years: 3,
      entrySeason: 2026,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "OTT",
    player: {
      name: "Hoyt Stanley",
      birth: "2005-02-04",
      number: 5,
      nation: "CAN",
      position: "RD",
      salary: 1075000,
      minorSalary: 82500,
      years: 3,
      entrySeason: 2026,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "NYI",
    player: {
      name: "Kashawn Aitcheson",
      birth: "2006-09-21",
      number: 7,
      nation: "CAN",
      position: "LD",
      salary: 1075000,
      minorSalary: 85000,
      years: 3,
      entrySeason: 2026,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "NYI",
    player: {
      name: "Cole Eiserman",
      birth: "2006-08-26",
      number: 34,
      nation: "USA",
      position: "LW",
      salary: 1075000,
      minorSalary: 85000,
      years: 3,
      entrySeason: 2026,
      depth: 2,
      assignment: "minors",
    },
  },
  {
    club: "BOS",
    player: {
      name: "Attilio Biasca",
      birth: "2003-03-18",
      number: 94,
      nation: "SUI",
      position: "RW",
      salary: 980000,
      minorSalary: 85000,
      years: 2,
      entrySeason: 2026,
      depth: 2,
      assignment: "minors",
    },
  },
];
