import { sweater } from "./cardModel.mts";

type Stripe = [color: string, height: number];
export type Kit = {
  body: string;
  yoke?: string;
  sleeve?: string;
  /** Bands from the bottom edge upward. The first can repeat the body colour as a gap. */
  hem: Stripe[];
  cuff?: Stripe[];
  collar: string;
  ink: string;
  outline: string;
  /** Band across the body, behind the number. */
  chest?: Stripe[];
  peaks?: string;
};
const W = "#f7f7f5", K = "#131416";

/** Simplified home sweaters, drawn from each club's real colour order. */
const kits: Record<string, Kit> = {
  "Anaheim Ducks": { body: "#e8591c", hem: [[K, 26], ["#b9975b", 5], [W, 4]], collar: K, ink: W, outline: K },
  "Boston Bruins": { body: K, hem: [[K, 8], ["#fcb514", 9], [K, 6], ["#fcb514", 9]], cuff: [[K, 14], ["#fcb514", 9], [W, 7], ["#fcb514", 9]], collar: "#fcb514", ink: W, outline: "#fcb514" },
  "Buffalo Sabres": { body: "#003087", hem: [["#003087", 8], [W, 6], ["#ffb81c", 10], [W, 6]], collar: W, ink: W, outline: "#ffb81c" },
  "Calgary Flames": { body: "#c8102e", hem: [["#c8102e", 8], [W, 6], ["#f1be48", 11], [W, 6]], collar: "#f1be48", ink: W, outline: "#f1be48" },
  "Carolina Hurricanes": { body: "#c8102e", hem: [[K, 22], [W, 5]], cuff: [[K, 30], [W, 5]], collar: K, ink: W, outline: K },
  "Chicago Blackhawks": { body: "#c8102e", hem: [[K, 12], [W, 9], [K, 12]], cuff: [["#c8102e", 12], [K, 10], [W, 10], [K, 10]], collar: W, ink: W, outline: K },
  "Colorado Avalanche": { body: "#6f263d", yoke: K, hem: [["#236192", 20], ["#a2aaad", 4]], cuff: [["#236192", 26], ["#a2aaad", 4]], collar: K, ink: W, outline: "#236192", peaks: "#236192" },
  "Columbus Blue Jackets": { body: "#0a1f44", hem: [["#ce1126", 14], [W, 6]], cuff: [["#0a1f44", 14], ["#ce1126", 15], [W, 6]], collar: "#ce1126", ink: W, outline: "#ce1126" },
  "Dallas Stars": { body: "#006341", hem: [[K, 16], [W, 7]], cuff: [[K, 24], [W, 7]], collar: K, ink: W, outline: K },
  "Detroit Red Wings": { body: "#c8102e", hem: [["#c8102e", 8], [W, 20]], cuff: [["#c8102e", 14], [W, 22]], collar: W, ink: W, outline: "#c8102e" },
  "Edmonton Oilers": { body: "#04237a", yoke: "#ff4c00", hem: [["#04237a", 7], ["#ff4c00", 8], [W, 7], ["#ff4c00", 8]], collar: "#ff4c00", ink: W, outline: "#ff4c00" },
  "Florida Panthers": { body: "#b9112d", hem: [["#041e42", 18], ["#b9975b", 5]], collar: "#041e42", ink: W, outline: "#041e42", chest: [["#041e42", 32], ["#b9975b", 5]] },
  "Los Angeles Kings": { body: K, hem: [["#a2aaad", 14], [K, 5], [W, 6]], cuff: [["#a2aaad", 26], [W, 6]], collar: "#a2aaad", ink: W, outline: "#a2aaad" },
  "Minnesota Wild": { body: "#154734", yoke: "#154734", hem: [["#154734", 8], ["#ddcba4", 5], ["#af1e2d", 12], ["#ddcba4", 5]], collar: "#ddcba4", ink: "#f3ead2", outline: "#af1e2d" },
  "Montreal Canadiens": { body: "#af1e2d", hem: [["#192168", 10], [W, 6]], cuff: [["#af1e2d", 14], [W, 6], ["#192168", 11], [W, 6]], collar: "#192168", ink: W, outline: "#192168", chest: [[W, 7], ["#192168", 50], [W, 7]] },
  "Nashville Predators": { body: "#ffb81c", yoke: "#ffb81c", hem: [["#041e42", 20], [W, 4]], cuff: [["#041e42", 34], [W, 4]], collar: "#041e42", ink: "#041e42", outline: W },
  "New Jersey Devils": { body: "#c8102e", hem: [[K, 11], [W, 9], [K, 11]], cuff: [["#c8102e", 10], [K, 10], [W, 9], [K, 10]], collar: K, ink: W, outline: K },
  "New York Islanders": { body: "#00468b", hem: [["#00468b", 7], ["#f47d30", 10], [W, 8], ["#f47d30", 10]], collar: "#f47d30", ink: W, outline: "#f47d30" },
  "New York Rangers": { body: "#0038a8", hem: [["#ce1126", 10], [W, 8], ["#ce1126", 10]], cuff: [["#0038a8", 12], ["#ce1126", 9], [W, 8], ["#ce1126", 9]], collar: "#ce1126", ink: W, outline: "#ce1126" },
  "Ottawa Senators": { body: K, hem: [[K, 7], [W, 6], ["#c8102e", 16], [W, 6]], cuff: [[K, 12], [W, 6], ["#c8102e", 18], [W, 6]], collar: "#c8102e", ink: W, outline: "#c8102e" },
  "Philadelphia Flyers": { body: "#e2530f", yoke: K, sleeve: W, hem: [[K, 14], [W, 7]], cuff: [[K, 26]], collar: K, ink: W, outline: K },
  "Pittsburgh Penguins": { body: K, hem: [["#fcb514", 10], [W, 8], ["#fcb514", 5]], cuff: [[K, 12], ["#fcb514", 12], [W, 8], ["#fcb514", 5]], collar: "#fcb514", ink: W, outline: "#fcb514" },
  "San Jose Sharks": { body: "#006272", hem: [[K, 12], [W, 6], ["#ea7200", 4]], cuff: [[K, 24], [W, 6], ["#ea7200", 4]], collar: K, ink: W, outline: K },
  "Seattle Kraken": { body: "#001628", yoke: "#001628", hem: [["#355464", 12], ["#99d9d9", 6]], cuff: [["#001628", 12], ["#99d9d9", 6], ["#355464", 14], ["#99d9d9", 6]], collar: "#99d9d9", ink: W, outline: "#99d9d9" },
  "St. Louis Blues": { body: "#0b3fa8", yoke: "#0b3fa8", hem: [["#041e42", 12], ["#fcb514", 7], [W, 5]], cuff: [["#0b3fa8", 10], ["#041e42", 12], ["#fcb514", 7], [W, 5]], collar: "#fcb514", ink: W, outline: "#041e42" },
  "Tampa Bay Lightning": { body: "#00287a", hem: [["#00287a", 9], [W, 18]], cuff: [["#00287a", 16], [W, 18]], collar: W, ink: W, outline: "#00287a" },
  "Toronto Maple Leafs": { body: "#00266b", hem: [["#00266b", 9], [W, 8], ["#00266b", 7], [W, 8]], cuff: [["#00266b", 14], [W, 8], ["#00266b", 7], [W, 8]], collar: W, ink: W, outline: "#00266b" },
  "Utah Mammoth": { body: K, yoke: K, hem: [["#6cace4", 14], [W, 6]], cuff: [[K, 12], ["#6cace4", 16], [W, 6]], collar: "#6cace4", ink: W, outline: "#6cace4", peaks: "#28323c" },
  "Vancouver Canucks": { body: "#00205b", hem: [["#00843d", 15], [W, 6]], cuff: [["#00205b", 12], ["#00843d", 17], [W, 6]], collar: "#00843d", ink: W, outline: "#00843d" },
  "Vegas Golden Knights": { body: "#b4975a", yoke: "#b4975a", hem: [["#333f42", 16], ["#c8102e", 4], [W, 4]], cuff: [["#333f42", 34], ["#c8102e", 4], [W, 4]], collar: "#333f42", ink: W, outline: "#333f42" },
  "Washington Capitals": { body: "#c8102e", hem: [["#041e42", 12], [W, 9]], cuff: [["#041e42", 26], [W, 8]], collar: "#041e42", ink: W, outline: "#041e42", yoke: "#c8102e" },
  "Winnipeg Jets": { body: "#041e42", yoke: "#041e42", hem: [["#041e42", 7], ["#7b9fc7", 9], [W, 6], ["#7b9fc7", 9]], cuff: [["#041e42", 12], ["#7b9fc7", 10], [W, 7], ["#7b9fc7", 10]], collar: "#7b9fc7", ink: W, outline: "#7b9fc7" },
};

/** Clubs without a drawn sweater get one of four cuts in their own colours, always the same one. */
export function kitFor(club: string): Kit {
  if (Object.hasOwn(kits, club)) return kits[club];
  const { base, trim, ink } = sweater(club);
  const common = { body: base, collar: trim, ink, outline: trim };
  const cuts: Kit[] = [
    { ...common, hem: [[base, 7], [W, 6], [trim, 14], [W, 6]] },
    { ...common, yoke: trim, hem: [[trim, 12], [W, 6]], cuff: [[base, 12], [trim, 14], [W, 6]] },
    { ...common, hem: [[trim, 20], [W, 5]], cuff: [[trim, 32], [W, 5]] },
    { ...common, hem: [[base, 8], [trim, 8], [base, 6], [trim, 8]] },
  ];
  return cuts[[...club].reduce((n, c) => n + c.charCodeAt(0), 0) % cuts.length];
}
export const drawnClubs = Object.keys(kits);
