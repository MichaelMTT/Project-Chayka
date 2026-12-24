/** Static identity for the 32 NHL clubs. Saves store names, not divisions or colors. */
export type Club = {
  nickname: string;
  abbreviation: string;
  division: number;
  /** Background that stays readable under white text. */
  field: string;
  trim: string;
};

export const divisionNames = ["Atlantic", "Metropolitan", "Central", "Pacific"];

const rows: [nickname: string, abbreviation: string, field: string, trim: string][][] = [
  [
    ["Bruins", "BOS", "#25282b", "#ffb81c"],
    ["Sabres", "BUF", "#003087", "#ffb81c"],
    ["Red Wings", "DET", "#c00e22", "#ffffff"],
    ["Panthers", "FLA", "#b50f2b", "#b9975b"],
    ["Canadiens", "MTL", "#a6192e", "#3d58c4"],
    ["Senators", "OTT", "#b81d2c", "#c69214"],
    ["Lightning", "TBL", "#00287a", "#ffffff"],
    ["Maple Leafs", "TOR", "#0b2f7a", "#ffffff"],
  ],
  [
    ["Hurricanes", "CAR", "#b8102a", "#a2aaad"],
    ["Blue Jackets", "CBJ", "#0a2a5e", "#ce1126"],
    ["Devils", "NJD", "#b90f24", "#ffffff"],
    ["Islanders", "NYI", "#00498c", "#f47d30"],
    ["Rangers", "NYR", "#0a3a9f", "#ce1126"],
    ["Flyers", "PHI", "#c23c06", "#ffffff"],
    ["Penguins", "PIT", "#25282b", "#fcb514"],
    ["Capitals", "WSH", "#b30f29", "#5a7fc4"],
  ],
  [
    ["Blackhawks", "CHI", "#b80a27", "#ffd100"],
    ["Avalanche", "COL", "#6f263d", "#4f94c9"],
    ["Stars", "DAL", "#006341", "#a7a8a9"],
    ["Wild", "MIN", "#154f36", "#ddcba4"],
    ["Predators", "NSH", "#0a2350", "#ffb81c"],
    ["Blues", "STL", "#0a3691", "#fcb514"],
    ["Mammoth", "UTA", "#2b333b", "#6cace4"],
    ["Jets", "WPG", "#0b2a57", "#7b9fc7"],
  ],
  [
    ["Ducks", "ANA", "#bb4312", "#b5985a"],
    ["Flames", "CGY", "#bd0f2b", "#f1be48"],
    ["Oilers", "EDM", "#0b2c66", "#ff5a14"],
    ["Kings", "LAK", "#30363c", "#a2aaad"],
    ["Sharks", "SJS", "#00616a", "#ea7200"],
    ["Kraken", "SEA", "#0d3a52", "#99d9d9"],
    ["Canucks", "VAN", "#0a3370", "#1f9e5a"],
    ["Golden Knights", "VGK", "#3a4347", "#c9a85c"],
  ],
];

const clubs: Club[] = rows.flatMap((division, index) =>
  division.map(([nickname, abbreviation, field, trim]) => ({
    nickname,
    abbreviation,
    field,
    trim,
    division: index,
  })),
);

export const clubNamed = (name: string | undefined) =>
  clubs.find((club) => name?.endsWith(club.nickname));

/** Splits "Ottawa Senators" into the place and the nickname used on scoreboards. */
export function nameParts(name = "") {
  const nickname = clubNamed(name)?.nickname ?? name.split(" ").at(-1) ?? "";
  return { place: name.slice(0, name.length - nickname.length).trim(), nickname };
}

const channels = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

function hsl(hex: string) {
  const [r, g, b] = channels(hex);
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const l = (high + low) / 2;
  const range = high - low;
  if (!range) return { h: 0, s: 0, l };
  const h =
    high === r ? ((g - b) / range + 6) % 6 : high === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return { h: h * 60, s: range / (1 - Math.abs(2 * l - 1)), l };
}

function fromHsl(h: number, s: number, l: number) {
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, "0");
  };
  return "#" + channel(0) + channel(8) + channel(4);
}

/** The club color, lightened only as far as text on the app background needs. */
export function accentFor(club: Club, background = "#101419") {
  const source = hsl(club.field).s < 0.25 ? club.trim : club.field;
  const { h, s } = hsl(source);
  let { l } = hsl(source);
  let color = source;
  while (contrast(color, background) < 5 && l < 1) color = fromHsl(h, s, (l += 0.01));
  return color;
}

const neutral = { field: "#2c353e", trim: "#a9b6c3" };

/** Colors for two clubs shown side by side. The away club steps back if they would blend. */
export function matchColors(away: string | undefined, home: string | undefined) {
  const [a, h] = [clubNamed(away), clubNamed(home)].map((club) => ({
    field: club?.field ?? neutral.field,
    trim: club?.trim ?? neutral.trim,
  }));
  const distance = Math.hypot(
    ...channels(a.field).map((value, i) => value - channels(h.field)[i]),
  );
  return { away: distance < 0.2 ? { ...a, field: neutral.field } : a, home: h };
}
