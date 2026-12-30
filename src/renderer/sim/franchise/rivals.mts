import { agentsOf } from "./agents.mts";
import { clubTradeReports } from "./clubHistory.mts";
import { trait } from "./form.mts";
import { youthBias } from "./market.mts";
import { person } from "./names.mts";
import type { League, PastTrade } from "./types.mts";

/**
 * The general managers of the other clubs. All of them are invented. Name and style follow from the seed
 * and the club and are not saved. The style puts into words what the club already does in trades
 * (youthBias), and nothing here changes an answer.
 */
export type Leaning = "young" | "proven" | "none";
export type Rival = { clubId: string; name: string; leaning: Leaning };

/** From here on a preference is worth telling. About a third of the clubs have each one. */
const CLEAR = 1 / 3;
const names = new Map<string, Map<string, string>>();
function namesOf(l: League) {
  const key = [l.config.seed, ...l.clubs.map((c) => c.id)].join(" ");
  const known = names.get(key);
  if (known) return known;
  const taken = new Set(agentsOf(l).map((a) => a.name)),
    out = new Map<string, string>();
  for (const c of l.clubs) {
    let n = 0,
      name = "";
    do name = person(() => trait(`${l.config.seed} manager ${c.id}`, ++n)).name;
    while (taken.has(name) && n < 300);
    taken.add(name);
    out.set(c.id, name);
  }
  names.set(key, out);
  return out;
}
/** Who runs a club. Null for the user's own. */
export function rivalOf(l: League, clubId: string): Rival | null {
  const name = clubId === l.user ? undefined : namesOf(l).get(clubId);
  if (!name) return null;
  const by = youthBias(l, clubId);
  return { clubId, name, leaning: by > CLEAR ? "young" : by < -CLEAR ? "proven" : "none" };
}
const likes: Record<Leaning, string> = {
  young: "prefers young players and draft picks",
  proven: "prefers proven players",
  none: "has no clear preference in trades",
};
export const rivalText = (r: Rival) => `General manager ${r.name} ${likes[r.leaning]}`;

/** The user's trades with a club, oldest first. Trades from before they were kept are not in it. */
export const tradesWith = (l: League, clubId: string): PastTrade[] =>
  clubTradeReports(l).filter((t) => t.clubs[1] === clubId);
