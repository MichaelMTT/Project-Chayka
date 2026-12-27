import { ageOf, clubName, clubOf, roster, seasonLabel, tell } from "./core.mts";
import { trait } from "./form.mts";
import { strength } from "./lift.mts";
import type { Config, League } from "./types.mts";

export type Scenario = {
  id: string;
  name: string;
  /** How it starts */
  start: string;
  goal: "semifinal" | "title" | "trust";
  /** Seasons to reach the goal */
  seasons: number;
  /** League rules that differ from a normal career */
  rules?: Partial<Config>;
  /** A season whose rules it follows. Its clubs and players are always invented. */
  era?: boolean;
};
/** The owner's trust at the start of Impatient owner, and the trust it asks for */
export const ownerTrust = { start: 25, goal: 75 };
/**
 * Starts with a goal. Most play by today's rules. The two eras take the number of clubs and games,
 * the playoffs and the rule for level games from a real season, and nothing else.
 */
export const scenarios: Scenario[] = [
  {
    id: "bottom",
    name: "From the bottom",
    start: "You take over the weakest club in the league.",
    goal: "semifinal",
    seasons: 3,
  },
  {
    id: "last-run",
    name: "One last run",
    start:
      "You take over the oldest of the eight best clubs. Its first-round picks for the next three years belong to others.",
    goal: "title",
    seasons: 2,
  },
  {
    id: "eight",
    name: "Eight clubs",
    start: "A league of eight clubs, four in the playoffs. You take over the third weakest.",
    goal: "title",
    seasons: 3,
    rules: { clubs: 8, playoffClubs: 4 },
  },
  {
    id: "owner",
    name: "Impatient owner",
    start: `You take over the eighth weakest club. The owner's trust in you is ${ownerTrust.start} of 100, so there is little money for staff.`,
    goal: "trust",
    seasons: 3,
  },
  {
    id: "1972",
    name: "1972–73 rules",
    start:
      "16 clubs play 78 games and eight reach the playoffs. A game tied after 60 minutes ends that way. You take over the third weakest club.",
    goal: "title",
    seasons: 3,
    rules: { startYear: 1972, clubs: 16, games: 78, playoffClubs: 8, overtime: "tie" },
    era: true,
  },
  {
    id: "1992",
    name: "1992–93 rules",
    start:
      "24 clubs play 84 games and 16 reach the playoffs. A game tied after 60 minutes goes to five minutes of 5 on 5, and then it is a tie. You take over the weakest club.",
    goal: "title",
    seasons: 3,
    rules: { startYear: 1992, clubs: 24, games: 84, playoffClubs: 16, overtime: "5v5-tie" },
    era: true,
  },
];
const goals = {
  semifinal: "Reach the conference finals",
  title: "Win the championship",
  trust: `Raise the owner's trust to ${ownerTrust.goal}`,
};
const numbers = ["", "one season", "two seasons", "three seasons"];
export const goalOf = (s: Scenario) => `${goals[s.goal]} within ${numbers[s.seasons]}`;

/** Clubs from the strongest to the weakest */
export const ranked = (l: League) =>
  l.clubs
    .map((c) => ({ id: c.id, v: strength(l, c.id) }))
    .sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1))
    .map((c) => c.id);
const age = (l: League, id: string) => {
  const own = roster(l, id);
  return own.reduce((n, p) => n + ageOf(l, p), 0) / Math.max(1, own.length);
};
function clubFor(l: League, s: Scenario): string {
  const order = ranked(l);
  if (s.id === "bottom" || s.id === "1992") return order.at(-1)!;
  if (s.id === "last-run")
    return order.slice(0, 8).reduce((a, b) => (age(l, b) > age(l, a) ? b : a));
  return order.at(s.id === "owner" ? -8 : -3)!;
}
/**
 * A new career in a scenario. `make` builds the league the usual way for a club. The league is the
 * same for every club, so it is built once to choose the club and once for that club.
 */
export function startScenario(
  id: string,
  config: Config,
  make: (config: Config, user?: string) => League,
): League {
  const s = scenarios.find((x) => x.id === id);
  if (!s) throw Error("This scenario does not exist.");
  const rules = { ...config, ...s.rules };
  const l = make(rules, clubFor(make(rules), s));
  if (s.id === "last-run") {
    const others = l.clubs.map((c) => c.id).filter((c) => c !== l.user);
    for (const p of l.picks)
      if (p.round === 1 && p.owner === l.user)
        p.owner = others[Math.floor(trait(l.id + p.year, 97) * others.length)];
  }
  if (s.goal === "trust" && l.office) l.office.trust = ownerTrust.start;
  l.scenario = { id: s.id, until: l.season + s.seasons - 1 };
  tell(
    l,
    "Club",
    s.name,
    `${s.start} ${goalOf(s)}, by the end of ${seasonLabel(l.scenario.until)}.`,
  );
  return l;
}
/** The scenario of a career, or null. One this version does not know counts as none. */
export function scenarioOf(l: League) {
  const s = scenarios.find((x) => x.id === l.scenario?.id);
  return s && l.scenario && Number.isInteger(l.scenario.until) ? { ...s, ...l.scenario } : null;
}
/** After the final and the owner's review, once a season until the goal is met or the time is up. The career goes on. */
export function judgeScenario(l: League, champion: string) {
  const s = scenarioOf(l);
  if (!s || s.result) return;
  const met =
    s.goal === "title"
      ? champion === l.user
      : s.goal === "trust"
        ? (l.office?.trust ?? 0) >= ownerTrust.goal
        : l.series.some(
            (x) => x.round === Math.log2(l.config.playoffClubs) - 1 && x.clubs.includes(l.user),
          );
  if (!met && l.season < s.until) return;
  l.scenario!.result = { season: l.season, met };
  tell(
    l,
    "Club",
    met ? `${s.name}: goal met` : `${s.name}: time is up`,
    `${goalOf(s)}. ${clubName(clubOf(l, l.user))} ${met ? "did it" : "did not"} by the end of ${seasonLabel(l.season)}. You can play on.`,
  );
}
/** Where the goal stands, for the Home page */
export function scenarioText(l: League): string {
  const s = scenarioOf(l);
  if (!s) return "";
  if (s.result)
    return `${goalOf(s)}: ${s.result.met ? "met" : "not met"} in ${seasonLabel(s.result.season)}.`;
  // After the final the next chance is next season.
  const over =
    l.phase !== "Training camp" && l.phase !== "Regular season" && l.phase !== "Playoffs";
  const left = s.until - l.season + (over ? 0 : 1);
  return `${goalOf(s)}. ${left === 1 ? "This is the last season" : `${left} seasons left`}, until the end of ${seasonLabel(s.until)}.`;
}
