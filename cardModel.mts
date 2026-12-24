import type { League, Player } from "./main";
const skater = {
  Skating: ["Speed", "Acceleration", "Agility", "Balance", "Endurance"],
  Shooting: [
    "Wrist shot accuracy",
    "Wrist shot power",
    "Slap shot accuracy",
    "Slap shot power",
  ],
  "Puck skills": ["Passing", "Deking", "Hand eye", "Puck control"],
  Senses: ["Offensive awareness", "Poise", "Discipline"],
  Defence: [
    "Defensive awareness",
    "Shot blocking",
    "Stick checking",
    "Faceoffs",
  ],
  Physical: [
    "Strength",
    "Body checking",
    "Durability",
    "Aggressiveness",
    "Fighting skill",
  ],
};
const netminder = {
  Reflexes: ["Glove high", "Glove low", "Stick high", "Stick low", "Five hole"],
  Mobility: ["Speed", "Agility", "Recovery"],
  Positioning: ["Angles", "Vision", "Breakaways"],
  Control: ["Rebound control", "Poke check"],
  "Puck play": ["Passing", "Puck play frequency"],
  Physical: ["Endurance", "Durability", "Aggressiveness", "Poise"],
};
export function groups(attributes: Record<string, number>, goalie: boolean) {
  const used = new Set<string>();
  function group(label: string, keys: string[]) {
    const rows = keys
      .filter(
        (k) =>
          Number.isFinite(attributes[k]) &&
          attributes[k] >= 0 &&
          attributes[k] <= 99,
      )
      .map((k) => {
        used.add(k);
        return { name: k, value: attributes[k] };
      });
    return {
      label,
      rows,
      average: rows.length
        ? Math.round(rows.reduce((sum, r) => sum + r.value, 0) / rows.length)
        : null,
    };
  }
  const axes = Object.entries(goalie ? netminder : skater).map(
    ([label, keys]) => group(label, keys),
  );
  return {
    axes,
    other: group(
      "Other",
      Object.keys(attributes).filter((k) => !used.has(k)),
    ),
  };
}
export function ratingColor(n: number) {
  const ramp = [
    [0, 234, 78, 96],
    [60, 255, 109, 113],
    [70, 255, 162, 88],
    [78, 251, 213, 89],
    [83, 193, 226, 97],
    [88, 91, 224, 147],
    [99, 38, 219, 167],
  ];
  const i = Math.max(
      1,
      ramp.findIndex(([v]) => n <= v),
    ),
    a = ramp[i - 1],
    b = ramp[i];
  const t = (n - a[0]) / (b[0] - a[0]);
  return (
    "rgb(" +
    [1, 2, 3].map((j) => Math.round(a[j] + (b[j] - a[j]) * t)).join(",") +
    ")"
  );
}
export function surname(name: string) {
  const parts = name
    .trim()
    .replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/i, "")
    .split(/\s+/);
  return parts
    .slice(/^(van|de|del|le|la|du|st\.?)$/i.test(parts.at(-2) ?? "") ? -2 : -1)
    .join(" ")
    .toUpperCase();
}
// Stylized home palettes, matched by name so relocated teams never inherit a previous club's colors.
const colors: Record<string, string> = {
  "Anaheim Ducks": "ef5819 18191b",
  "Winnipeg Jets": "082b52 397bae",
  "Boston Bruins": "18181b ffb81c",
  "Buffalo Sabres": "0046a0 ffb81c",
  "Calgary Flames": "ce1126 fbc02d",
  "Carolina Hurricanes": "c8102e 151619",
  "Chicago Blackhawks": "cf102d 131416",
  "Colorado Avalanche": "771b43 28618b",
  "Columbus Blue Jackets": "072947 d4203b",
  "Dallas Stars": "006e52 111111",
  "Detroit Red Wings": "ce1126 ffffff",
  "Edmonton Oilers": "063c95 ff5b12",
  "Florida Panthers": "c8102e 041e42",
  "Los Angeles Kings": "161619 bdc1c6",
  "Minnesota Wild": "104432 b72337",
  "Montreal Canadiens": "af1e2d 192e63",
  "Nashville Predators": "ffb81c 041e42",
  "New Jersey Devils": "ce1126 161616",
  "New York Islanders": "00539b f47d30",
  "New York Rangers": "0038a8 ce1126",
  "Ottawa Senators": "171719 c52032",
  "Philadelphia Flyers": "ee4b11 171719",
  "Utah Mammoth": "121821 72b9e7",
  "Pittsburgh Penguins": "15161a ffb81c",
  "St. Louis Blues": "0646ad ffb81c",
  "San Jose Sharks": "006d75 101820",
  "Tampa Bay Lightning": "002f87 ffffff",
  "Toronto Maple Leafs": "073478 ffffff",
  "Vancouver Canucks": "002d62 00843d",
  "Washington Capitals": "c8102e 041e42",
  "Vegas Golden Knights": "bb9955 30363b",
  "Seattle Kraken": "001f32 78d3cf",
  "Abbotsford Canucks": "007a48 00205b",
  "Bakersfield Condors": "052e62 f47735",
  "Belleville Senators": "16181d c52032",
  "Hamilton Hammers": "434d5e b1b8c3",
  "Charlotte Checkers": "c8102e 191c23",
  "Chicago Wolves": "621932 d4ac54",
  "Cleveland Monsters": "66132b e7b56e",
  "Colorado Eagles": "134883 e12a36",
  "Grand Rapids Griffins": "b51f30 242d37",
  "Hartford Wolf Pack": "073581 e41c36",
  "Henderson Silver Knights": "444954 b6bec8",
  "Hershey Bears": "4d291e dcc4a7",
  "Iowa Wild": "124632 ddbb83",
  "Laval Rocket": "003e7c c8102e",
  "Lehigh Valley Phantoms": "1b1b24 f06c24",
  "Manitoba Moose": "092b4c 376995",
  "Milwaukee Admirals": "112744 57a4dc",
  "Ontario Reign": "17191f bac2cd",
  "Providence Bruins": "17191f ffb81c",
  "Rochester Americans": "123979 c82037",
  "Rockford IceHogs": "ba192a 111111",
  "San Jose Barracuda": "006b74 161922",
  "Springfield Thunderbirds": "b92039 15294e",
  "Calgary Wranglers": "c91026 ffb81c",
  "Syracuse Crunch": "083a78 b2b6bd",
  "Texas Stars": "006a4e 151619",
  "Toronto Marlies": "0b3980 ffffff",
  "Tucson Roadrunners": "862534 e5cca2",
  "Utica Comets": "15191d c51c2c",
  "Wilkes-Barre/Scranton Penguins": "15161a ffb81c",
  "Coachella Valley Firebirds": "062943 db5a2d",
  "San Diego Gulls": "102044 f05c23",
};
export function sweater(team: string) {
  const [base, trim] = (
    Object.hasOwn(colors, team) ? colors[team] : "304665 91abc7"
  ).split(" ");
  return {
    base: "#" + base,
    trim: "#" + trim,
    ink: ["ffb81c", "bb9955"].includes(base) ? "#0a2038" : "#fff",
  };
}

export function radarRadius(value: number) {
  return Math.min(1, Math.max(0, (value - 50) / 49));
}
export function accuracy(code: number | undefined, age: number | null) {
  if (code == null || !Number.isInteger(code) || code < 0 || code > 5)
    return null;
  const stored = code === 0 ? "High" : code <= 3 ? "Medium" : "Low";
  return { stored, estimatedExact: age != null && age >= 27 };
}
export function filterStats<T extends { year: number; game_type: number }>(
  rows: T[],
  year: string,
  stage: string,
) {
  return rows.filter(
    (r) =>
      (!year || String(r.year) === year) &&
      (!stage || String(r.game_type) === stage),
  );
}
export const countries: Record<string, string> = {
  Canada: "ca",
  "United States": "us",
  Denmark: "dk",
  Finland: "fi",
  Norway: "no",
  Sweden: "se",
  Belarus: "by",
  Estonia: "ee",
  Kazakhstan: "kz",
  Latvia: "lv",
  Lithuania: "lt",
  Russia: "ru",
  Ukraine: "ua",
  Austria: "at",
  Belgium: "be",
  Croatia: "hr",
  Czechia: "cz",
  "Great Britain": "gb",
  France: "fr",
  Germany: "de",
  Hungary: "hu",
  Italy: "it",
  Netherlands: "nl",
  Poland: "pl",
  Slovakia: "sk",
  Slovenia: "si",
  Switzerland: "ch",
  Australia: "au",
  China: "cn",
  Japan: "jp",
  "South Korea": "kr",
};

export function clubGames(d: League, lines: Player["stats"]) {
  const eligible = lines.filter(
    (s) =>
      s.year === d.overview.year &&
      s.league === 0 &&
      (s.game_type === 0 || s.game_type === 9),
  );
  const games = d.overview.season.games
    .filter(
      (g) =>
        g.result &&
        (!d.overview.simulationDate || g.day <= d.overview.simulationDate) &&
        eligible.some(
          (s) =>
            s.game_type === (g.preseason ? 9 : 0) && g.teams.includes(s.team),
        ),
    )
    .sort((a, b) => b.day.localeCompare(a.day));

  return games;
}
export function savedDetails(
  fields: Record<string, { value: number; choices?: Record<number, string> }>,
) {
  const edge = fields.elite_edges_tier;
  return {
    precision: fields.precision?.value,
    edge: edge?.choices?.[edge.value],
  };
}
