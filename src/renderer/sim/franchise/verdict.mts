import { streak } from "./alerts.mts";
import { clubOf } from "./core.mts";
import { seriesOutcome } from "./events.mts";
import type { Recap } from "./recap.mts";
import { points } from "./records.mts";
import { roundName } from "./season.mts";
import { nth, theClub } from "./stakes.mts";
import { trophyWon, wonTitle, type Trophy } from "./trophies.mts";
import type { League } from "./types.mts";

/** How a stretch of games went, in a headline and a line below it */
export type Verdict = {
  tone: "great" | "good" | "even" | "bad" | "awful";
  title: string;
  text: string;
  /** Who stood out: the best of a good stretch, or the one player who held up in a bad one */
  star?: string;
  /** The score of a series that ended, in place of the record of these days */
  series?: string;
  /** What the series won */
  trophy?: Trophy;
};
const numbers = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const word = (n: number) => numbers[n] ?? String(n);
const nextRound = (l: League, round: number) => {
  const name = roundName(l, round + 1).toLowerCase();
  return name.startsWith("round") ? name : `the ${name}`;
};
export function verdictOf(l: League, r: Recap): Verdict | null {
  const n = r.games.length;
  if (n < 2) return null;
  const won = r.games.filter((g) => {
    const [home, away] = g.result!.score;
    return home !== away && home > away === (g.home === l.user);
  }).length;
  // Points won of the points there were. A playoff game is worth two or nothing.
  const share = ((r.regular?.pts ?? 0) + 2 * (r.playoffs?.[0] ?? 0)) / (2 * n);
  const tone =
    won === n
      ? "great"
      : won === 0 && share < 0.4
        ? "awful"
        : share >= 0.6
          ? "good"
          : share > 0.4
            ? "even"
            : "bad";
  const title = {
    great: n === 2 ? "Two games, two wins" : `Perfect: ${word(n)} for ${word(n)}`,
    good: "A strong stretch",
    even: "Treading water",
    bad: "A rough stretch",
    awful: `No wins in ${word(n)}`,
  }[tone];
  const text: string[] = [];
  if (r.place) {
    const [was, now] = r.place,
      cut = l.config.playoffClubs / 2,
      where = clubOf(l, l.user).conference;
    if (was > cut && now <= cut) text.push(`Up to ${nth(now)}, and into a playoff place.`);
    else if (was <= cut && now > cut)
      text.push(`Down to ${nth(now)}, and out of the playoff places.`);
    else if (was !== now)
      text.push(`${now < was ? "Up" : "Down"} from ${nth(was)} to ${nth(now)} in the ${where}.`);
    else text.push(`Still ${nth(now)} in the ${where}.`);
  }
  const run = l.phase === "Regular season" ? streak(l) : 0;
  if (Math.abs(run) >= 3 && Math.abs(run) !== n)
    text.push(run > 0 ? `${run} wins in a row now.` : `${-run} losses in a row now.`);
  const star = r.best[0];
  // A series that ended says more than the games in it.
  const end = seriesOutcome(l);
  if (end && r.games.some((g) => g.id === end.game.id)) {
    const won = end.tally[0] > end.tally[1],
      foe = theClub(l, end.opponent),
      trophy = trophyWon(l);
    return {
      tone: won ? "great" : "awful",
      series: end.tally.join("–"),
      title: won
        ? wonTitle(l, { clubs: [l.user, end.opponent], round: end.round }, foe)
        : "Your season is over",
      text: won
        ? end.title === "Champions"
          ? `You beat ${foe} in the final.`
          : `${trophy ? `You beat ${foe}. ` : ""}On to ${nextRound(l, end.round)}.`
        : `${foe[0].toUpperCase() + foe.slice(1)} win the series.`,
      ...(trophy && { trophy }),
      ...(star && { star: star.id }),
    };
  }
  return { tone, title, text: text.join(" "), ...(star && { star: star.id }) };
}
/** "4 goals and 3 assists in 4 games", without the parts that are zero */
export function didText(x: Recap["best"][number], goalie: boolean) {
  const games = `${x.gp} game${x.gp === 1 ? "" : "s"}`;
  if (goalie) return `Stopped ${x.sa - x.ga} of ${x.sa} shots in ${games}`;
  const parts = [
    ...(x.g ? [`${x.g} goal${x.g === 1 ? "" : "s"}`] : []),
    ...(x.a ? [`${x.a} assist${x.a === 1 ? "" : "s"}`] : []),
  ];
  return `${points(x) ? parts.join(" and ") : "No points"} in ${games}`;
}
