import type { EngineInfo, GameState, MatchEvent, Side, TeamStat } from "../engine/contract.mts";
import { isShot } from "./derive.mts";

export const outcomes = ["goal", "saved", "missed", "blocked", "unknown"] as const;
type Outcome = (typeof outcomes)[number];
export type AnalyticsEngine = Pick<EngineInfo, "id" | "version">;
export type ShotAttempt = {
  event: MatchEvent;
  outcome: Outcome;
  xg: number | null;
  danger: "High danger" | "Normal danger" | null;
  strength: string | null;
  spot: { x: number; y: number } | null;
};

import { isDraw } from "../engine/drawPreview.mts";
const liveRules = (engine?: AnalyticsEngine) => {
  if (engine?.id !== "blue-line-live") return null;
  // Draw204 also alternates ends and charges HDSA on goalie shots at xG >= .12.
  if (isDraw(engine)) return 35;
  const minor = Number(/^0\.(\d+)\.0$/.exec(engine.version)?.[1]);
  // Recorded live engines through 0.35 alternate ends. The first used a different danger rule.
  return minor >= 2 && minor <= 35 ? minor : null;
};

// These include legal in-flight pass crossings, not necessarily retained possession.
const confirmedEntrySplit = (engine?: AnalyticsEngine) =>
  isDraw(engine) ||
  (engine?.id === "blue-line-live" &&
    ["0.31.0", "0.32.0", "0.33.0", "0.34.0", "0.35.0"].includes(engine.version));

function strengthOf(event: MatchEvent) {
  if (!event.side) return null;
  const counts = /^([3-6])\s*(?:v|on)\s*([3-6])$/.exec(event.strength ?? "");
  if (!counts) return null;
  const [, home, away] = counts;
  // The recording writes the home count first, even for an away attempt.
  return event.side === "home" ? home + " on " + away : away + " on " + home;
}

function releaseSpot(event: MatchEvent, outcome: Outcome, knownDirection: boolean) {
  const { x, y, side, to, period } = event;
  if (
    !side ||
    x === undefined ||
    y === undefined ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    Math.abs(x) > 100 ||
    Math.abs(y) > 42.5
  )
    return null;
  if (knownDirection) {
    // Verified engines switch ends each period. A blocker's location does not identify the net.
    const turn = period % 2 ? 1 : -1;
    return { x: x * turn, y: y * turn };
  }
  // Older recordings can identify direction by a near-net endpoint for certain outcomes.
  if (
    !to ||
    !Number.isFinite(to.x) ||
    Math.abs(to.x) < 75 ||
    outcome === "blocked" ||
    outcome === "unknown"
  )
    return null;
  const turn = Math.sign(to.x) === (side === "home" ? 1 : -1) ? 1 : -1;
  return { x: x * turn, y: y * turn };
}

export function shotAttempts(
  events: MatchEvent[],
  until: number,
  playoff: boolean,
  goalies: ReadonlySet<string>,
  engine?: AnalyticsEngine,
): ShotAttempt[] {
  const live = liveRules(engine);
  const preview = engine?.id === "blue-line-preview" && engine.version === "1";
  return events
    .filter((event) => event.t <= until && (playoff || event.period <= 4) && isShot(event))
    .map((event) => {
      const outcome =
        event.type === "goal"
          ? "goal"
          : (outcomes.find((kind) => kind === event.outcome) ?? "unknown");
      const xg = typeof event.xg === "number" && event.xg >= 0 && event.xg <= 1 ? event.xg : null;
      const onNet = outcome === "goal" || outcome === "saved";
      const danger =
        (live !== null || preview) &&
        xg !== null &&
        onNet &&
        event.other &&
        goalies.has(event.other)
          ? (live === 2 ? xg > 0.075 : xg >= (preview ? 0.15 : 0.12))
            ? "High danger"
            : "Normal danger"
          : null;
      return {
        event,
        outcome,
        xg,
        danger,
        strength: strengthOf(event),
        spot: releaseSpot(event, outcome, live !== null || preview),
      };
    });
}

export function shotTotals(shots: ShotAttempt[], side: Side) {
  let attempts = 0;
  let onGoal = 0;
  let goals = 0;
  let blocked = 0;
  let unknownOutcome = 0;
  let known = 0;
  let xg = 0;
  for (const shot of shots) {
    if (shot.event.side !== side) continue;
    attempts++;
    if (shot.outcome === "goal" || shot.outcome === "saved") onGoal++;
    if (shot.outcome === "goal") goals++;
    if (shot.outcome === "blocked") blocked++;
    if (shot.outcome === "unknown") unknownOutcome++;
    if (shot.xg !== null) {
      xg += shot.xg;
      known++;
    }
  }
  return { attempts, onGoal, goals, blocked, unknownOutcome, known, xg };
}

const flowStats = [
  ["possession", "Puck possession"],
  ["zone", "Offensive-zone possession"],
  ["entries", "Zone entries"],
  ["entriesCarried", "Controlled entries"],
  ["dumpIns", "Dump-ins"],
  ["giveaways", "Giveaways"],
  ["takeaways", "Takeaways"],
] as const;

export function flowRows(state: GameState | undefined, until: number, engine?: AnalyticsEngine) {
  if (!state || state.t > until) return [];
  const split = confirmedEntrySplit(engine);
  const value = (team: TeamStat, key: (typeof flowStats)[number][0]): number | null => {
    const read = (field: keyof TeamStat) =>
      Number.isFinite(team[field]) && team[field]! >= 0 ? team[field] : null;
    if (key !== "dumpIns" && key !== "entriesCarried") return read(key);
    // Preview includes failed carries in the remainder, so that split is unavailable there.
    if (!split) return null;
    const entries = read("entries");
    const controlled = read("entriesCarried");
    if (entries === null || controlled === null || controlled > entries) return null;
    return key === "dumpIns" ? entries - controlled : controlled;
  };
  return flowStats.map(([key, label]) => ({
    key,
    label: key === "entries" && engine?.id === "blue-line-preview" ? "Entry attempts" : label,
    home: value(state.teams[0], key),
    away: value(state.teams[1], key),
    seconds: key === "possession" || key === "zone",
  }));
}
