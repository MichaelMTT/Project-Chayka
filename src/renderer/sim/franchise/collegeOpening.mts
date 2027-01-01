import type { CollegeRow } from "./college.mts";
// Reconfirm the local identity against the dated draft link and NHL club roster.
// https://records.nhl.com/{cgy,sjs,sea}/overview/roster
export const confirmed = [
  ["ncaa-bu-2026-3", "Caleb Malhotra", "VAN", 3, "2008-06-02", "Boston University"],
  ["27498", "Carson Carels", "CGY", 6, "2008-06-23", "University of North Dakota"],
  ["27583", "Keaton Verhoeff", "SJS", 9, "2008-06-19", "University of North Dakota"],
  ["29574", "Chase Reid", "SEA", 7, "2007-12-30", "Michigan State University"],
] as const;
// Independently verified facts. The optional private listing never seeds a career.
// https://goterriers.com/sports/mens-ice-hockey/roster/caleb-malhotra/27818
// https://www.nhl.com/canucks/news/vancouver-canucks-select-caleb-malhotra-and-adam-novotny-on-day-1-of-the-2026-nhl-entry-draft
// https://www.nhl.com/news/2026-nhl-draft-1st-round-pick-signings-tracker
export function openingCollege(): CollegeRow[] {
  return confirmed.map(([unsignedId, name, club, , birth, team]) => ({
    key: "opening/" + unsignedId,
    unsignedId,
    name,
    birth,
    team,
    school: club === "VAN" ? 1 : club === "SEA" ? 2 : 3,
    position: club === "VAN" ? "C" : "D",
    rights: { club, date: "2026-12-30" },
    year: "Unknown",
    gp: null,
    goals: null,
    assists: null,
    saves: null,
    against: null,
  }));
}
