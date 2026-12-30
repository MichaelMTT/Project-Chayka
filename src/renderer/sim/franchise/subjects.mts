import { clubName } from "./core.mts";
import type { Club, League, News, Player } from "./types.mts";

/** What a message is about: a player, or a page and its tab. The inbox opens it. */
export type Subject =
  { kind: "player"; id: string; label: string } | { kind: "page"; page: string; tab?: string };

const page = (name: string, tab?: string): Subject => ({
  kind: "page",
  page: name,
  ...(tab && { tab }),
});
/** Titles of messages without a player, or with something to decide. The first match counts. */
const titles: [RegExp, (l: League) => Subject][] = [
  [/^(The owner|Owner agreement|Owner review)/, () => page("Front office", "Owner")],
  [
    /('s contract is over| joins .+|^Staff contracts run out|^Former players look for staff jobs)$/,
    () => page("Front office", "Staff"),
  ],
  [
    /^(Player development|Player abilities|Surprises at camp)$/,
    () => page("Roster", "Development"),
  ],
  [/^(Training camp|Ratings are spread wider)$/, () => page("Roster", "Players")],
  [/^(Trade completed|A condition is settled)$/, () => page("Trades", "Log")],
  [/^Free agency is open$/, () => page("Free agents", "Available")],
  [/^Trade deadline$/, () => page("Trades", "Offers")],
  [/^New salary cap$/, () => page("Contracts", "League caps")],
  [/^Opening night$/, () => page("Calendar")],
  // The bracket is cleared at camp. After that the season is in the history.
  [
    /^(The playoffs are set|Series won|Out of the playoffs)$/,
    (l) => page("League", l.series.length ? "Playoffs" : "History"),
  ],
  [/( are champions|^Award winners improve)$/, () => page("League", "History")],
  [/^Retire number \d+\?$/, () => page("League", "History")],
  [/^Breakout players$/, () => page("League", "Clubs")],
  [/^Retirements$/, () => page("Statistics", "Leaders")],
  [/^(You have no captain|Your staff named a captain)$/, () => page("Coaching", "Captains")],
  [/^How the team takes the trade$/, () => page("Roster", "Players")],
  [/^New mock drafts$/, () => page("Draft", "Mocks")],
  [/^Draft day$/, (l) => (l.draft ? page("Draft") : page("Contracts", "Unsigned picks"))],
];
/** For a message nobody thought of yet */
const usual: Record<News["kind"], Subject> = {
  Club: page("Roster"),
  League: page("League"),
  Trade: page("Trades"),
  Injury: page("Roster", "Injuries"),
  Contract: page("Contracts"),
  Scouting: page("Draft"),
};

export function subjectOf(l: League, n: News): Subject {
  const p = n.playerId ? l.players[n.playerId] : undefined;
  // The message about the winners carries the top scorer, but it is about the tournament.
  if (/world juniors( begin)?$/.test(n.title)) return page("League", "Other leagues/World juniors");
  if (p) {
    // While there is something to answer, the message opens the place to answer it.
    if (l.offers.some((o) => o.players[1].includes(p.id)) && / make an offer$/.test(n.title))
      return page("Trades", "Offers");
    if (
      (l.sheets.some((s) => s.playerId === p.id && s.from === l.user) ||
        l.hearings.some((h) => h.playerId === p.id && h.clubId === l.user)) &&
      /^(Offer sheet for|Award for)|files for arbitration$/.test(n.title)
    )
      return page("Contracts", "Restricted");
    return { kind: "player", id: p.id, label: p.name };
  }
  return titles.find(([title]) => title.test(n.title))?.[1](l) ?? usual[n.kind] ?? page("Home");
}

/** News about other clubs and the league, and not about the user's club */
export const aroundLeague = (n: News) =>
  n.kind === "League" ||
  / asks .+ for a trade$/.test(n.title) ||
  /( win the world juniors|^The world juniors begin)$/.test(n.title);

/** Players a message names. A name two players share is left out, since the text does not say who. */
export function named(l: League, n: News): Player[] {
  const text = `${n.title} ${n.body}`,
    found = new Map<string, Player[]>();
  for (const p of Object.values(l.players))
    if (text.includes(p.name)) found.set(p.name, [...(found.get(p.name) ?? []), p]);
  const at = (p: Player) => text.indexOf(p.name);
  const list = [...found.values()].filter((same) => same.length === 1).map(([p]) => p);
  const about = n.playerId ? l.players[n.playerId] : undefined;
  if (about && !list.includes(about)) list.push(about);
  return list.sort((a, b) => at(a) - at(b));
}
/** Clubs a message names in full or by their letters, in the order of the text */
export function namedClubs(l: League, n: Pick<News, "title" | "body">): Club[] {
  const text = `${n.title} ${n.body}`;
  const at = (c: Club) => {
    const full = text.indexOf(clubName(c));
    return full >= 0 ? full : text.search(new RegExp(`\\b${c.short}\\b`));
  };
  return l.clubs.filter((c) => at(c) >= 0).sort((a, b) => at(a) - at(b));
}
