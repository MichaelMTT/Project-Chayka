import type { MatchEvent, Side } from "../engine/contract.mts";
import { skaters } from "../analytics/derive.mts";
import { goalNumber } from "./playback.mts";

export type CardKind =
  "goal" | "hat-trick" | "penalty" | "save" | "injury" | "goalie" | "pulled" | "shootout";
export type Card = {
  kind: CardKind;
  /** More than one only for penalties called together */
  events: MatchEvent[];
  /** The club the card is about. A save belongs to the goalie's. */
  side: Side;
  /** The scorer's goals in this game, this one included */
  count: number;
  /** The end of the ice where nothing happened, so the card does not cover the play */
  free: "left" | "right";
};
/** Real seconds a card stays when nothing replays it. The most important kind comes first. */
const stays: [CardKind, number][] = [
  ["penalty", 4],
  ["injury", 4],
  ["shootout", 3],
  ["goalie", 3.5],
  ["pulled", 3.5],
  ["save", 2.6],
];
/** A save on a chance this good gets a card: two or three in a game. */
const BIG = 0.15;
/** Faster than this only goals and penalties can still be read. */
const READABLE = 8;
const other = (s: Side): Side => (s === "home" ? "away" : "home");

function kindOf(e: MatchEvent): CardKind | null {
  if (e.type === "goal") return "goal";
  if (e.type === "penalty") return "penalty";
  if (e.type === "injury") return "injury";
  // One event stands for three things, and only its sentence tells them apart. A goalie who returns
  // to an empty net is no news.
  if (e.type === "goalie-change")
    return /comes in/.test(e.text) ? "goalie" : /extra attacker/.test(e.text) ? "pulled" : null;
  if (e.type === "shootout") return "shootout";
  if (e.type === "shot" && e.outcome === "saved" && e.other) return "save";
  return null;
}
function card(events: readonly MatchEvent[], e: MatchEvent, kind: CardKind): Card | null {
  if (!e.side) return null;
  const count = kind === "goal" ? goalNumber(events, e) : 0;
  return {
    kind: count === 3 ? "hat-trick" : kind,
    events:
      kind === "penalty"
        ? events.filter((x) => x.type === "penalty" && Math.abs(x.t - e.t) < 1).slice(-2)
        : [e],
    side: kind === "save" ? other(e.side) : e.side,
    count,
    free: (e.to?.x ?? e.x ?? 1) < 0 ? "right" : "left",
  };
}
/**
 * The card to show. `events` are the ones up to the playhead: a card must never tell what the viewer
 * has not seen, even when the tape goes on.
 */
export function cardAt(
  events: readonly MatchEvent[],
  now: { time: number; speed: number; replayed?: MatchEvent; goal?: MatchEvent },
): Card | null {
  const { time, speed, replayed, goal } = now;
  if (replayed) {
    const seen = events.find((e) => e.id === replayed.id && e.t <= time);
    const kind = seen && kindOf(seen);
    return kind ? card(events, seen, kind) : null;
  }
  if (goal) return goal.t <= time ? card(events, goal, "goal") : null;
  for (const [kind, seconds] of stays) {
    if (speed > READABLE && kind !== "penalty") continue;
    for (let i = events.length - 1; i >= 0 && events[i].t > time - seconds * speed; i--) {
      const e = events[i];
      if (e.t > time || kindOf(e) !== kind) continue;
      if (kind === "save" && (e.xg ?? 0) < BIG) continue;
      return card(events, e, kind);
    }
  }
  return null;
}
/** Goals in this game by the same player, oldest first, up to and with this one */
export const goalsBy = (events: readonly MatchEvent[], goal: MatchEvent) =>
  events.filter(
    (e) => e.type === "goal" && e.side === goal.side && e.player === goal.player && e.id <= goal.id,
  );
/** The engine writes home first. The scoreboard places the visitors on the left.
 * Show the actual counts without inferring a power play from a pulled goalie. */
export function clockStrength(strength: string, home: string, away: string) {
  const text = skaters(strength);
  const counts = /^([3-6]) on ([3-6])$/.exec(text);
  if (!counts || counts[1] === counts[2]) return text;
  return `${away} ${counts[2]}v${counts[1]} ${home}`;
}

export function shootoutAttempts(goals: number, attempts: number) {
  return `${goals} ${goals === 1 ? "goal" : "goals"} in ${attempts} ${attempts === 1 ? "attempt" : "attempts"}`;
}

/** What kind of goal it was, from the scorer's side. Empty at five on five. */
export function manpower(strength: string | undefined, side: Side) {
  const [, h, a] = /^(\d)v(\d)$/.exec(strength ?? "") ?? [];
  if (!h) return "";
  const [us, them] = side === "home" ? [+h, +a] : [+a, +h];
  if (us === them) return us === 5 ? "" : `${us} on ${them}`;
  if (us > 5 || them > 5) return us > them ? "Extra attacker" : "Into the empty net";
  return us > them ? "Power play" : "Shorthanded";
}
