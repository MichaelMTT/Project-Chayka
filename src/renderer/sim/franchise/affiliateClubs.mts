import { clubName } from "./core.mts";
import type { Club, League } from "./types.mts";

type Identity = Pick<Club, "city" | "nickname" | "short" | "field" | "trim">;
type Entry = [city: string, nickname: string, short: string, field: string, trim: string];
/**
 * The AHL club of each NHL club in 2026-27. Names and colours only. A logo shows when the player's own
 * picture folder has a club with the same name.
 */
const real: Record<string, Entry> = {
  "Anaheim Ducks": ["San Diego", "Gulls", "SD", "#244aac", "#f47a38"],
  "Boston Bruins": ["Providence", "Bruins", "PRO", "#4a3a08", "#fcbb39"],
  "Buffalo Sabres": ["Rochester", "Americans", "ROC", "#1d4f9c", "#f0a3a3"],
  "Calgary Flames": ["Calgary", "Wranglers", "CGY", "#9a1a13", "#f1be48"],
  "Carolina Hurricanes": ["Chicago", "Wolves", "CHI", "#7e173d", "#f4b92f"],
  "Chicago Blackhawks": ["Rockford", "IceHogs", "RFD", "#a00a10", "#e3d3a8"],
  "Colorado Avalanche": ["Colorado", "Eagles", "COL", "#004387", "#f0d249"],
  "Columbus Blue Jackets": ["Cleveland", "Monsters", "CLE", "#1b4b93", "#a9c8ee"],
  "Dallas Stars": ["Texas", "Stars", "TEX", "#0f6443", "#d1b321"],
  "Detroit Red Wings": ["Grand Rapids", "Griffins", "GR", "#213349", "#ef6a6e"],
  "Edmonton Oilers": ["Bakersfield", "Condors", "BAK", "#0a2d65", "#f28a4b"],
  "Florida Panthers": ["Charlotte", "Checkers", "CLT", "#a0181c", "#d8d8d8"],
  "Los Angeles Kings": ["Ontario", "Reign", "ONT", "#3d3d42", "#c9c9d2"],
  "Minnesota Wild": ["Iowa", "Wild", "IA", "#0c5738", "#e8d5a4"],
  "Montreal Canadiens": ["Laval", "Rocket", "LAV", "#0b4a87", "#f08b8f"],
  "Nashville Predators": ["Milwaukee", "Admirals", "MIL", "#24476b", "#8dbcd8"],
  "New Jersey Devils": ["Utica", "Comets", "UTC", "#8f1f26", "#d9d9d9"],
  "New York Islanders": ["Hamilton", "Hammers", "HAM", "#213349", "#f0793a"],
  "New York Rangers": ["Hartford", "Wolf Pack", "HFD", "#0d4ca9", "#f29aa8"],
  "Ottawa Senators": ["Belleville", "Senators", "BEL", "#a01c30", "#dbb016"],
  "Philadelphia Flyers": ["Lehigh Valley", "Phantoms", "LV", "#a8430f", "#f7a072"],
  "Pittsburgh Penguins": ["Wilkes-Barre/Scranton", "Penguins", "WBS", "#4a4020", "#feb61b"],
  "San Jose Sharks": ["San Jose", "Barracuda", "SJ", "#0d5f6c", "#f2a23c"],
  "Seattle Kraken": ["Coachella Valley", "Firebirds", "CV", "#273a66", "#f37f34"],
  "St. Louis Blues": ["Springfield", "Thunderbirds", "SPR", "#003d8b", "#f2c14e"],
  "Tampa Bay Lightning": ["Syracuse", "Crunch", "SYR", "#0b4f8f", "#c4d8ee"],
  "Toronto Maple Leafs": ["Toronto", "Marlies", "TOR", "#0b4c93", "#cfe0f5"],
  "Utah Mammoth": ["Tucson", "Roadrunners", "TUC", "#7d1713", "#e6c9a0"],
  "Vancouver Canucks": ["Abbotsford", "Canucks", "ABB", "#004995", "#7fd0a5"],
  "Vegas Golden Knights": ["Henderson", "Silver Knights", "HSK", "#3f4a55", "#c4ccd2"],
  "Washington Capitals": ["Hershey", "Bears", "HER", "#5a231e", "#d9b48a"],
  "Winnipeg Jets": ["Manitoba", "Moose", "MB", "#0a3a68", "#8fc3ea"],
};
export const knownNhl = (name: string) => Object.hasOwn(real, name);
export const knownAhl = (name: string) =>
  Object.values(real).some(([city, nickname]) => name === city + " " + nickname);
export const knownAffiliates = (clubs: Club[]) =>
  clubs.length === 32 &&
  new Set(clubs.map(clubName)).size === 32 &&
  clubs.every((c) => Object.hasOwn(real, clubName(c)));
/** For clubs that are not in the NHL. The affiliate wears the colours of its parent. */
const invented: [city: string, nickname: string, short: string][] = [
  ["Alder Creek", "Sparrows", "ALD"],
  ["Birchmont", "Jacks", "BIR"],
  ["Canal Point", "Bargemen", "CAN"],
  ["Dunmere", "Terriers", "DUN"],
  ["Elk Crossing", "Drovers", "ELK"],
  ["Farrow", "Foxes", "FAR"],
  ["Gannet Bay", "Gannets", "GAN"],
  ["Hollis Mills", "Weavers", "HOL"],
  ["Inverdale", "Pipers", "INV"],
  ["Juniper", "Jays", "JUN"],
  ["Kestrel Heights", "Kestrels", "KES"],
  ["Larkfield", "Larks", "LRK"],
  ["Maple Landing", "Voyageurs", "MPL"],
  ["Nettleton", "Hornets", "NET"],
  ["Orchard Park", "Pickers", "ORC"],
  ["Prairie Junction", "Express", "PRA"],
  ["Quarry Hill", "Stonecutters", "QUA"],
  ["Rosemount", "Rovers", "ROS"],
  ["Saltmarsh", "Seals", "SAL"],
  ["Timberline", "Sawyers", "TIM"],
  ["Upper Falls", "Rapids", "UPP"],
  ["Vale River", "Vipers", "VAL"],
  ["Wrenfield", "Wrens", "WRE"],
  ["Yarrow", "Yaks", "YAR"],
  ["Zephyr Cove", "Gales", "ZEP"],
  ["Ambleside", "Archers", "AMB"],
  ["Briar Glen", "Boars", "BRG"],
  ["Cobalt", "Engines", "COB"],
  ["Driftwood", "Anglers", "DRI"],
  ["Ember Lake", "Embers", "EMB"],
  ["Foxglove", "Hounds", "FOX"],
  ["Granger", "Threshers", "GRG"],
];
/** What the affiliate of a club is called and wears */
export function affiliateIdentity(l: League, club: Club): Identity {
  const known = real[clubName(club)];
  if (known) {
    const [city, nickname, short, field, trim] = known;
    return { city, nickname, short, field, trim };
  }
  const [city, nickname, short] = invented[l.clubs.indexOf(club) % invented.length];
  return { city, nickname, short, field: club.field, trim: club.trim };
}
export const affiliateName = (l: League, club: Club) => {
  const { city, nickname } = affiliateIdentity(l, club);
  return `${city} ${nickname}`;
};
