import { clock } from "./records.mts";
import { isShot, unitRows } from "../analytics/derive.mts";
import {
  sideIndex,
  type GameState,
  type MatchEvent,
  type MatchSetup,
  type Side,
} from "../engine/contract.mts";

/** What one number of a game was, and how far that is from a usual game */
export type Measure = { key: string; value: number; text: string; look?: Look };
/** The Roster tab where the coach can do something about it */
export type Look = "Lines" | "Tactics" | "Instructions";
export type Note = Measure & { /** Standard deviations from a usual game */ unusual: number };
/**
 * Mean and standard deviation over 480 games of engine 0.7.0: node scripts/feedbacklab.mjs
 * They only decide what is worth saying. They change nothing in the game.
 */
export const usual: Record<string, [mean: number, sd: number]> = {
  chances: [0, 1.21],
  finishing: [-0.12, 1.59],
  goalie: [0.12, 1.58],
  powerPlay: [0, 0.66],
  penaltyKill: [0, 0.66],
  faceoffs: [0.5, 0.07],
  penalties: [0, 2.51],
  entries: [0.65, 0.14],
  giveaways: [0, 4.63],
  period: [0, 0.61],
  line: [0, 0.39],
  pair: [0, 0.47],
};
const UNUSUAL = 0.8,
  MOST = 3,
  // A unit needs this many seconds together before it is judged.
  LINE = 300,
  PAIR = 420;
const times = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const pct = (v: number) => Math.round(v * 100) + "%";

// Use only a change the bench actually announced. The late-game pressure plan
// isn't recorded. A team's opening system can also differ from later manual orders.
function systemContext(setup: MatchSetup, events: MatchEvent[], side: Side, period: number) {
  const benches: Side[] = [side, side === "home" ? "away" : "home"];
  for (const who of benches) {
    const i = sideIndex(who);
    const sheet = setup.teams[i];
    const prefix = sheet.name + " change their system: ";
    const event = events.find(
      (e) =>
        e.period === period &&
        e.type === "coaching" &&
        e.side === who &&
        e.text.startsWith(prefix) &&
        e.text.slice(prefix.length).includes(" forecheck"),
    );
    if (!event) continue;
    const [ours, theirs] = [event.score[i], event.score[1 - i]];
    const bench = who === side ? "Your bench" : "Their bench";
    const change = event.text.slice(prefix.length);
    const situation = ours === theirs ? "Tied" : ours > theirs ? "Leading" : "Trailing";
    return ` ${bench} planned a ${sheet.tactics.forecheck} forecheck. ${situation} ${ours}-${theirs} with ${clock(event.clock)} left, they switched to a ${change}`;
  }
  return "";
}

/** Every measure of a finished game for one bench. Above usual is always better. */
export function measures(
  setup: MatchSetup,
  states: GameState[],
  events: MatchEvent[],
  side: Side,
): Measure[] {
  const i = sideIndex(side),
    end = states.at(-1)!,
    us = end.teams[i],
    them = end.teams[1 - i],
    out: Measure[] = [];
  const add = (key: string, value: number, text: string, look?: Look) =>
    out.push({ key, value, text, look });
  const goals = (s: boolean) =>
    events.filter((e) => e.type === "goal" && (e.side === side) === s).length;
  const name = new Map(setup.teams[i].players.map((p) => [p.id, p.name]));
  const last = (id: string) => name.get(id)?.split(" ").slice(1).join(" ") || name.get(id) || "";

  if (us.xg !== null && them.xg !== null) {
    add(
      "chances",
      us.xg - them.xg,
      `Chances were worth ${us.xg.toFixed(1)} goals for you and ${them.xg.toFixed(1)} for them.`,
      "Tactics",
    );
    const scored = goals(true);
    add(
      "finishing",
      scored - us.xg,
      `You scored ${times(scored, "goal")} from chances worth ${us.xg.toFixed(1)}.`,
    );
    const periods = [1, 2, 3].map((period) => {
      const xg = (ours: boolean) =>
        events
          .filter((e) => isShot(e) && e.period === period && (e.side === side) === ours)
          .reduce((a, e) => a + (e.xg ?? 0), 0);
      return { period, for: xg(true), against: xg(false) };
    });
    for (const p of periods)
      add(
        "period",
        p.for - p.against,
        `Period ${p.period}: your chances were worth ${p.for.toFixed(1)} goals, theirs ${p.against.toFixed(1)}.` +
          systemContext(setup, events, side, p.period),
      );
  }
  const keepers = setup.teams[i].players
    .filter((p) => p.position === "G")
    .map((p) => ({ p, s: end.players[p.id] }))
    .filter(({ s }) => s?.toi);
  if (keepers.length && keepers.every(({ s }) => s.xga !== null)) {
    const ga = keepers.reduce((a, { s }) => a + s.ga, 0),
      xga = keepers.reduce((a, { s }) => a + s.xga!, 0);
    add(
      "goalie",
      xga - ga,
      `${keepers.map(({ p }) => last(p.id)).join(" and ")} let in ${times(ga, "goal")} from shots worth ${xga.toFixed(1)}.`,
    );
  }
  if (us.ppChances)
    add(
      "powerPlay",
      us.ppGoals - us.ppChances * 0.19,
      `Your power play scored ${times(us.ppGoals, "goal")} on ${times(us.ppChances, "power play")}.`,
      "Lines",
    );
  if (them.ppChances)
    add(
      "penaltyKill",
      them.ppChances * 0.19 - them.ppGoals,
      `Your penalty kill allowed ${times(them.ppGoals, "goal")} on ${times(them.ppChances, "power play")}.`,
      "Lines",
    );
  add(
    "penalties",
    us.ppChances - them.ppChances,
    `You got ${times(us.ppChances, "power play")} and gave them ${them.ppChances}.`,
    "Instructions",
  );
  if (us.fow + them.fow) {
    const won = us.fow / (us.fow + them.fow);
    add(
      "faceoffs",
      won,
      `You won ${pct(won)} of the faceoffs, ${us.fow} of ${us.fow + them.fow}.`,
      "Lines",
    );
  }
  if (us.entries) {
    const carried = us.entriesCarried / us.entries;
    add(
      "entries",
      carried,
      `You carried the puck in on ${pct(carried)} of your zone entries.`,
      "Tactics",
    );
  }
  add(
    "giveaways",
    them.giveaways - us.giveaways,
    `You gave the puck away ${times(us.giveaways, "time")}, they did ${times(them.giveaways, "time")}.`,
    "Instructions",
  );
  // Units are counted by their place in the lines, so new lines would mix up who was out.
  const changed =
    events.find((e) => e.type === "coaching" && e.side === side && e.text === "New lines are out.")
      ?.t ?? Infinity;
  const until = <T extends { t: number }>(list: T[]) => list.filter((x) => x.t < changed);
  for (const [unit, key, least] of [
    ["forwards", "line", LINE],
    ["defence", "pair", PAIR],
  ] as const)
    for (const r of unitRows(until(states), until(events), setup, side, unit))
      if (r.toi >= least && r.xgf !== null && r.xga !== null)
        add(
          key,
          r.xgf - r.xga,
          `${r.players.map(last).join(", ")}: at five on five, chances worth ${r.xgf.toFixed(1)} goals for and ${r.xga.toFixed(1)} against.`,
          "Lines",
        );
  return out;
}

/** What stood out in a game, best and worst first. A quiet game can have little to say. */
export function feedback(...game: Parameters<typeof measures>) {
  const notes = measures(...game).map((m): Note => {
    const [mean, sd] = usual[m.key];
    return { ...m, unusual: (m.value - mean) / sd };
  });
  const pick = (sign: 1 | -1) => {
    const seen = new Set<string>();
    return notes
      .filter((n) => n.unusual * sign >= UNUSUAL)
      .sort((a, b) => (b.unusual - a.unusual) * sign)
      .filter((n) => !seen.has(n.key) && seen.add(n.key))
      .slice(0, MOST);
  };
  return { good: pick(1), bad: pick(-1) };
}
