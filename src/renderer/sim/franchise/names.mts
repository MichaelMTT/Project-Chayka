/** Original clubs and name lists. No real league, club or player data. */
export const clubSeeds: [
  city: string,
  nickname: string,
  short: string,
  field: string,
  trim: string,
][] = [
  ["Northport", "Aurora", "NOR", "#0f5f92", "#6fc7f2"],
  ["Harbour City", "Wolves", "HAR", "#5b1240", "#e08fbe"],
  ["Cedar Valley", "Stags", "CED", "#1f5b43", "#d9c58a"],
  ["Ashford", "Comets", "ASH", "#a33d0d", "#ffb37a"],
  ["Lakehaven", "Frost", "LAK", "#4a3d9c", "#b9aefa"],
  ["Ridge City", "Forge", "RID", "#9c2327", "#f0a65b"],
  ["Port Sterling", "Mariners", "PTS", "#14456b", "#f2c14e"],
  ["Granite Falls", "Rams", "GRA", "#3c4650", "#c9d3dc"],
  ["Westbrook", "Chargers", "WES", "#8a5a00", "#ffd166"],
  ["Silver Bay", "Herons", "SIL", "#2c5d66", "#a5dbe2"],
  ["Kingsmoor", "Royals", "KIN", "#4c1d78", "#e4c25b"],
  ["Redwater", "Bison", "RED", "#7a1f16", "#e9b79a"],
  ["Pinecrest", "Owls", "PIN", "#33502a", "#c5d98f"],
  ["Stonegate", "Sentinels", "STO", "#2d3b54", "#9db7e0"],
  ["Millbrook", "Mustangs", "MIL", "#6a3b1c", "#e6b887"],
  ["Coldwater", "Kodiaks", "COL", "#123f4f", "#69c9c1"],
  ["Fairmont", "Falcons", "FAI", "#1c3f8f", "#f4f1e6"],
  ["Black Harbor", "Ravens", "BLH", "#26262b", "#b9a3e3"],
  ["Eastmere", "Lancers", "EAS", "#a11d4b", "#f7c6d5"],
  ["Copperton", "Miners", "COP", "#7d4318", "#f0a35e"],
  ["Brightwater", "Pike", "BRI", "#006b66", "#8ee3d2"],
  ["Summit", "Yetis", "SUM", "#355c8a", "#e7f2ff"],
  ["Ironwood", "Badgers", "IRO", "#4a4032", "#e0cba2"],
  ["Glenrock", "Highlanders", "GLE", "#1f4d2b", "#e4b93c"],
  ["Port Vance", "Tide", "PTV", "#0b4f8a", "#7fd6e8"],
  ["Marlow", "Monarchs", "MAR", "#5c2a7e", "#f0b84c"],
  ["Thornbury", "Hawks", "THO", "#8c2f12", "#f3d3a4"],
  ["Lost River", "Otters", "LOS", "#285a4d", "#f0c987"],
  ["Halewood", "Blades", "HAL", "#1f2f4a", "#ef6a5a"],
  ["Winterfield", "Storm", "WIN", "#38445c", "#8fd0ff"],
  ["Beacon Point", "Lights", "BEA", "#94321f", "#ffd98a"],
  ["Sable Creek", "Lynx", "SAB", "#4b3a2c", "#f29f58"],
];
export const divisions = ["Atlantic Shore", "Great Lakes", "High Plains", "Pacific Ridge"];
export const conferences = ["Eastern", "Eastern", "Western", "Western"];
const people: [nation: string, weight: number, first: string, last: string][] = [
  [
    "CAN",
    42,
    "Aiden Blake Brady Carter Cole Connor Dylan Ethan Evan Gavin Hudson Jack Jacob Jordan Kyle Liam Logan Lucas Mason Mathieu Nathan Noah Owen Riley Ryan Samuel Tanner Tristan Tyler Zach",
    "Abernethy Arsenault Beaulieu Boucher Caldwell Carruthers Chartrand Desrosiers Dunmore Fairley Fontaine Gagne Galbraith Haldane Hartwick Kendrick Lachance Lamothe MacInnis McAllister McTavish Morrissey Ouellet Paquin Pelletier Prescott Rutherford Sinclair Thibodeau Turnbull Vandermeer Whitlock",
  ],
  [
    "USA",
    28,
    "Austin Ben Brock Caleb Chase Cody Drew Garrett Grant Hunter Jake Jared Joel Kevin Luke Matt Max Nick Parker Quinn Reid Shane Trevor Will Wyatt",
    "Anders Bancroft Brennan Callahan Coughlin Decker Donnelly Ellsworth Fitzgerald Garrity Hollis Kowalczyk Lindgren Maddox Novak Pruitt Ramsey Rourke Schaefer Sheridan Strand Sutter Tierney Wexler Whitaker",
  ],
  [
    "SWE",
    11,
    "Albin Anton Axel Emil Filip Gustav Hugo Isak Jesper Linus Ludvig Mattias Oskar Rasmus Viktor",
    "Ahlberg Bergqvist Dahlstrom Edlund Engstrom Forsman Hallberg Holmgren Lindahl Lundqvist Nyberg Oberg Sandell Sjogren Wikstrom",
  ],
  [
    "FIN",
    8,
    "Aleksi Antti Eetu Jere Joonas Juuso Lauri Miika Niko Olli Rasmus Santeri Teemu Ville",
    "Aaltonen Heikkinen Hietala Jokela Karjala Kettunen Lahtinen Makela Nieminen Rantala Salonen Tuominen Virtala",
  ],
  [
    "CZE",
    6,
    "Adam Dominik Filip Jakub Jan Lukas Marek Martin Matej Ondrej Tomas Vojtech",
    "Benes Cermak Dolezal Fiala Hruska Kadlec Kolar Moravec Pokorny Sedlak Urban Zelenka",
  ],
  [
    "SVK",
    5,
    "Adam Andrej Boris Daniel Juraj Marek Martin Matus Peter Samuel Simon",
    "Balaz Cernak Durica Halko Kovac Lesko Mihalik Ondrus Sykora Toth Valko",
  ],
];
const pool = people.map(([nation, weight, f, s]) => ({
  nation,
  weight,
  first: f.split(" "),
  last: s.split(" "),
}));
export const nations = pool.map((p) => p.nation);
// Give each formation slot a disjoint slice of the regional name pool.
// A surviving player never rerolls when a different slot changes cohort.
export function depthName(nation: string, seed: number, slot: number, size: number) {
  const region = pool.find((p) => p.nation === nation)!;
  const { first, last } = region;
  const combinations = first.length * last.length;
  const index = slot + size * (seed % Math.floor(combinations / size));
  return first[index % first.length] + " " + last[Math.floor(index / first.length)];
}
export function person(random: () => number, nation?: string) {
  let n = random() * pool.reduce((sum, p) => sum + p.weight, 0);
  const from = pool.find((p) => (nation ? p.nation === nation : (n -= p.weight) < 0)) ?? pool[0];
  return {
    nation: from.nation,
    name:
      from.first[Math.floor(random() * from.first.length)] +
      " " +
      from.last[Math.floor(random() * from.last.length)],
  };
}
