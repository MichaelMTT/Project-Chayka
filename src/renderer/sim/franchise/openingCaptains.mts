import type { League } from "./types.mts";
import { canLead } from "./leaders.mts";

// Opening-day appointments per NHL.com, 29 September 2026.
// https://www.nhl.com/news/nhl-list-of-captains-335526652
// Three vacancies. Only the matched 2026 opening roster uses these defaults.
const captains: Record<string, string> = {
  ANA: "Mikael Granlund",
  BOS: "David Pastrnak",
  BUF: "Rasmus Dahlin",
  CGY: "Mikael Backlund",
  CAR: "Jordan Staal",
  CHI: "Connor Bedard",
  COL: "Gabriel Landeskog",
  DAL: "Jamie Benn",
  EDM: "Connor McDavid",
  FLA: "Aleksander Barkov",
  LA: "Drew Doughty",
  MIN: "Jared Spurgeon",
  MTL: "Nick Suzuki",
  NSH: "Roman Josi",
  NJD: "Nico Hischier",
  NYI: "Bo Horvat",
  NYR: "J.T. Miller",
  OTT: "Thomas Chabot",
  PHI: "Sean Couturier",
  PIT: "Sidney Crosby",
  SJ: "Macklin Celebrini",
  SEA: "Jordan Eberle",
  STL: "Robert Thomas",
  TBL: "Victor Hedman",
  TOR: "Auston Matthews",
  UT: "Clayton Keller",
  VGK: "Mark Stone",
  WSH: "Alex Ovechkin",
  WPG: "Adam Lowry",
};
const normalized = (name: string) => name.normalize("NFD").replace(/[.\p{M}]/gu, "");
export function openingCaptains(l: League) {
  const players = Object.values(l.players);
  for (const c of l.clubs) {
    const name = captains[c.short];
    if (!name || c.leaders?.captain !== undefined) continue;
    const matches = players.filter(
      (p) => p.real && canLead(p, c.id) && normalized(p.name) === normalized(name),
    );
    if (matches.length === 1) c.leaders = { captain: matches[0].id, alternates: [] };
  }
}
