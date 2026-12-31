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
// NHL playing roster, 2026–27. The comment is the game number in
// https://www.nhl.com/scores/htmlreports/20262027/RO02####.HTM.
// These are observed assignments, not season-long guarantees. Where several players
// rotate or an injured captain sat, keep a legal pair alongside the appointed captain.
const alternates: Record<string, string[]> = {
  ANA: ["Jackson LaCombe", "Alex Killorn"], // 0618
  BOS: ["Hampus Lindholm", "Charlie McAvoy"], // 0429
  BUF: ["Mattias Samuelsson", "Tage Thompson"], // 0455
  CGY: ["Jonathan Huberdeau", "Zach Whitecloud"], // 0568
  CAR: ["Jordan Martinook", "Jaccob Slavin"], // 0589
  CHI: ["Tyler Bertuzzi", "Alex Vlasic"], // 0479
  COL: ["Cale Makar", "Nathan MacKinnon"], // 0618
  CBJ: ["Charlie Coyle", "Zach Werenski", "Sean Monahan"], // 0587
  DAL: ["Miro Heiskanen", "Tyler Seguin"], // 0442
  DET: ["Lucas Raymond", "Moritz Seider", "Alex DeBrincat"], // 0629
  EDM: ["Evan Bouchard", "Leon Draisaitl"], // 0479
  FLA: ["Aaron Ekblad", "Matthew Tkachuk"], // 0568
  LA: ["Adrian Kempe", "Artemi Panarin"], // 0525
  MIN: ["Marcus Foligno", "Kirill Kaprizov"], // 0608
  MTL: ["Josh Anderson", "Jake Evans"], // 0445
  NSH: ["Filip Forsberg", "Steven Stamkos"], // 0466
  NJD: ["Jesper Bratt", "Jack Hughes"], // 0603
  NYI: ["Jean-Gabriel Pageau", "Matthew Schaefer"], // 0482
  NYR: ["Adam Fox", "Mika Zibanejad"], // 0629
  OTT: ["Tim Stutzle", "Jake Sanderson"], // 0520
  PHI: ["Travis Sanheim", "Travis Konecny"], // 0587
  PIT: ["Kris Letang", "Evgeni Malkin"], // 0467
  SJ: ["Alexander Wennberg", "Barclay Goodrow"], // 0611
  SEA: ["Adam Larsson", "Matty Beniers"], // 0442
  STL: ["Philip Broberg", "Jake Neighbours"], // 0530
  TBL: ["Brayden Point", "Ryan McDonagh"], // 0530
  TOR: ["Morgan Rielly", "John Tavares"], // 0553
  UT: ["Lawson Crouse", "Anders Lee"], // 0458
  VAN: ["Brock Boeser", "Zeev Buium", "Filip Hronek"], // 0429
  VGK: ["Jack Eichel", "William Karlsson"], // 0611
  WSH: ["Dylan Strome", "Tom Wilson"], // 0439
  WPG: ["Josh Morrissey", "Mark Scheifele"], // 0608
};
const vacancies = new Set(["CBJ", "DET", "VAN"]);
const normalized = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[.\p{M}]/gu, "")
    .toLowerCase();
export function openingCaptains(l: League) {
  const players = Object.values(l.players);
  for (const c of l.clubs) {
    if (c.leaders || !Object.hasOwn(alternates, c.short)) continue;
    const skaters = players.filter((p) => p.real && canLead(p, c.id));
    const resolve = (name: string) => {
      const matches = skaters.filter((p) => normalized(p.name) === normalized(name));
      return matches.length === 1 ? matches[0].id : undefined;
    };
    // null means intentionally vacant. An unknown captain must not be treated as a vacancy.
    const captain = vacancies.has(c.short) ? null : resolve(captains[c.short]);
    if (captain === undefined) continue;
    c.leaders = {
      captain,
      alternates: alternates[c.short]
        .map(resolve)
        .filter((id): id is string => !!id && id !== captain),
    };
  }
}
