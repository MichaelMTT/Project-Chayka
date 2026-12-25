/** Leagues outside the main one, where prospects play. Every name is invented. */
export type WorldLeague = {
  id: string;
  name: string;
  about: string;
  games: number;
  /** Where its players come from */
  nations: string[];
  /** Town and nickname. An even number of clubs. */
  clubs: string[];
};
export const worldLeagues: WorldLeague[] = [
  {
    id: "njl",
    name: "Northland Junior League",
    about: "Junior, Canada",
    games: 60,
    nations: ["CAN"],
    clubs: [
      "Birch Landing Voyageurs",
      "Caribou Flats Trappers",
      "Dunmore Bay Colts",
      "Elk Crossing Rangers",
      "Fort Merrow Cadets",
      "Greywater Pilots",
      "Hollis Lake Loons",
      "Kettle Narrows Kings",
      "Larkspur Lumberjacks",
      "Maple Junction Express",
      "Norwick Generals",
      "Old Mission Saints",
      "Prairie Gate Broncos",
      "Quarry Hill Blasters",
      "Saint Aubry Chevaliers",
      "Spruce Point Eagles",
      "Tamarack Timberwolves",
      "Upper Fenn Foxes",
      "Val Montcalm Titans",
      "Whitefish Cove Whalers",
    ],
  },
  {
    id: "uca",
    name: "United College Association",
    about: "College, United States",
    games: 36,
    nations: ["USA"],
    clubs: [
      "Alder State",
      "Bramwell College",
      "Carver Tech",
      "Dalton University",
      "East Lakes State",
      "Fallow Hills College",
      "Garrison University",
      "Hartsfield State",
      "Iron Range Tech",
      "Kenmore College",
      "Mercer Valley State",
      "North Shoals University",
      "Pemberley College",
      "Stockton Ridge State",
    ],
  },
  {
    id: "nju",
    name: "Nordic Junior League",
    about: "Junior, Sweden and Finland",
    games: 44,
    nations: ["SWE", "FIN"],
    clubs: [
      "Bjorkvik IK",
      "Granholmen HK",
      "Isfors IF",
      "Kallarna HC",
      "Koivuranta Kiekko",
      "Lumijoki HT",
      "Norrskog BK",
      "Pohjanlinna Karhut",
      "Silverdal HK",
      "Talvisaari Ketut",
    ],
  },
  {
    id: "cju",
    name: "Central Junior League",
    about: "Junior, Czechia and Slovakia",
    games: 40,
    nations: ["CZE", "SVK"],
    clubs: [
      "HC Bystrany Rysi",
      "HC Dubovec",
      "HK Horna Skala",
      "HC Jeleni Brod",
      "HK Kamenica Orli",
      "HC Lipnik Vlci",
      "HK Sokolany",
      "HC Zimohrad",
    ],
  },
];
