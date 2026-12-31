import { plain } from "./art.mts";
import {
  backgroundIndex,
  type BackgroundSource,
  type BackgroundClub,
  type BackgroundLeague,
} from "./backgroundIndex.mts";
import { clubNames, verifiedName } from "./realLeagues.mts";

const events = new Map([
  ["Champions Hockey League", "TXT_CHAMPIONS_LEAGUE"],
  ["Spengler Cup", "TXT_SPENGLER_CUP"],
  ["IIHF World Junior Championship", "TXT_WORLD_JUNIORS"],
  ["IIHF World Championship", "TXT_WORLD_CHAMPIONSHIPS"],
  ["IIHF Women's World Championship", "TXT_W_WORLD_CHAMPIONSHIPS"],
  ["International", "TXT_INTERNATIONAL"],
]);
export const eventMark = (name: string) => events.get(name);
export const kindOf = (name: string) =>
  name === "International"
    ? "Exhibition group"
    : events.has(name)
      ? "Tournament sample"
      : "Background league";
export const directoryOnly = ["NCAA", "USHL", "Mestis"];
export function unofficialIndex(source: BackgroundSource) {
  const data = backgroundIndex(source, [...events.keys()]);
  const leagues: BackgroundLeague[] = [];
  for (const w of data.leagues) {
    if (events.has(w.name)) {
      leagues.push(w);
      continue;
    }
    const clubs: BackgroundClub[] = [];
    const used = new Set<string>();
    for (const c of w.clubs) {
      const name = verifiedName(w.name, c.name);
      if (!name || used.has(name)) continue;
      used.add(name);
      clubs.push({ ...c, name, localName: c.name });
    }
    if (clubs.length >= 2 || directoryOnly.includes(w.name)) leagues.push({ ...w, clubs });
  }
  for (const name of directoryOnly) {
    let w = leagues.find((t) => t.name === name);
    if (!w) {
      w = { id: plain(name), name, clubs: [] };
      leagues.push(w);
    }
    for (const club of clubNames(name))
      if (!w.clubs.some((c) => c.name === club))
        w.clubs.push({ name: club, id: "team/" + plain(name) + ":" + plain(club), players: [] });
  }
  // Short synthetic series, independent of published schedules. Odd fields need a full rotation for equal byes.
  for (const w of leagues) {
    if (w.name === "NCAA" && w.clubs.length === 62) w.simulatedGames = 34;
    if (events.has(w.name))
      w.simulatedGames =
        w.clubs.length % 2 ? w.clubs.length - 1 : Math.min(6, 2 * (w.clubs.length - 1));
  }
  return { leagues, rejected: data.rejected };
}
