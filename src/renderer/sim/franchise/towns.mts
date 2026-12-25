/** Which NHL club a player grew up near. Only towns clearly in one club's area are listed. */
const areas: Record<string, string> = {
  TOR: "Toronto, Mississauga, Oakville, Markham, Newmarket, Aurora, Brampton, Richmond Hill, Etobicoke, Scarborough, Whitby, Oshawa, Woodbridge, Vaughan, Ajax, Pickering, Caledon, King City, Keswick, Nobleton, Bolton, Milton, Barrie, North York, Thornhill, Courtice",
  CGY: "Calgary, Canmore, Cochrane, Okotoks, Lethbridge, Airdrie",
  EDM: "Edmonton, Sherwood Park, St. Albert, Fort Saskatchewan, Beaumont, Camrose, Leduc, Spruce Grove",
  WPG: "Winnipeg, Brandon, Oakbank, Souris, Strathclair",
  OTT: "Ottawa, Gatineau, Orleans, Nepean, Kanata, Brockville",
  MTL: "Montréal, Montreal, Laval, Chambly, La Salle, Lasalle, Varennes, Blainville, Beaconsfield, L'île-Bizard, Mascouche, Joliette, Saint-Jerome, Longueuil, Terrebonne",
  VAN: "Vancouver, Coquitlam, Langley, Surrey, North Vancouver, West Vancouver, Burnaby, Delta, Abbotsford, Port Moody, Victoria, Mission, Chilliwack",
  BUF: "Buffalo, Amherst, Rochester, Williamsville",
  PIT: "Pittsburgh",
  BOS: "Boston, Andover, Scituate, Woburn, North Reading, Stoneham, Boxford, Haverhill, Melrose, Bridgewater",
  MIN: "Minneapolis, St. Paul, Lakeville, Edina, Eden Prairie, Elk River, Chanhassen, Minnetonka, Stillwater, Burnsville, Delano, Wayzata, Rogers, Hermantown, Roseville",
  DET: "Detroit, Ann Arbor, Northville, Westland, Dearborn, Pinckney, Clinton Township, Ypsilanti",
  STL: "St. Louis, Chesterfield",
  COL: "Denver, Littleton",
  DAL: "Plano, Dallas, Frisco",
  LAK: "Los Angeles, Manhattan Beach, Long Beach",
  ANA: "Newport Beach, Tustin, Irvine, Anaheim",
  SJS: "San Jose, Los Gatos",
  CHI: "Chicago, North Barrington, Wilmette",
  WSH: "Washington, Arlington",
  NYI: "Smithtown, Hauppauge, Huntington, Sound Beach",
  NYR: "New York, Greenwich",
  NJD: "Basking Ridge",
  PHI: "Philadelphia, Voorhees, Bellmawr",
  FLA: "Parkland, Margate",
  CBJ: "Columbus",
  UTA: "Salt Lake City",
};
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
const byTown = new Map(
  Object.entries(areas).flatMap(([club, towns]) =>
    towns.split(", ").map((t): [string, string] => [plain(t), club]),
  ),
);
export const nearClub = (town: string | null | undefined, nation: string | null | undefined) =>
  nation === "Canada" || nation === "United States" ? byTown.get(plain(town ?? "")) : undefined;
