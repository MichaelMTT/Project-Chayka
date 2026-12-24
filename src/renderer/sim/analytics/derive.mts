/**
 * Groups and counts what the engine reported. Nothing here estimates a value the engine did not
 * send: a missing expected-goals figure stays missing.
 */
import type { Frame, GameState, MatchEvent, MatchSetup, Side } from "../engine/contract.mts";

/**
 * One entry per attempt. Engines may report a goal as one "goal" event carrying xg, or as a "shot"
 * followed by a "goal" without it. The second kind must not be counted twice.
 */
export const isShot = (e: MatchEvent) =>
  e.type === "shot" || (e.type === "goal" && e.xg !== undefined);
export type Spot = { e: MatchEvent; side: Side; x: number; y: number };
/** Shots turned so the home club always attacks right and the away club left. */
export function shotSpots(events: MatchEvent[]): Spot[] {
  return events
    .filter((e) => isShot(e) && e.side && e.x !== undefined && e.y !== undefined && e.to)
    .map((e) => {
      const want = e.side === "home" ? 1 : -1;
      const turn = Math.sign(e.to!.x) === want ? 1 : -1;
      return { e, side: e.side!, x: e.x! * turn, y: e.y! * turn };
    });
}
export type Grid = { cols: number; rows: number; cells: number[]; max: number; total: number };
/** Time spent in each area while the clock runs, in seconds. Turned like the shot map. */
export function heat(
  frames: Frame[],
  setup: MatchSetup,
  who: { side: Side; player?: string } | "puck",
  until = Infinity,
): Grid {
  const cols = 40,
    rows = 17,
    cells = new Array<number>(cols * rows).fill(0);
  const index = who !== "puck" && who.side === "away" ? 1 : 0;
  const ids =
    who === "puck"
      ? null
      : new Set(
          who.player
            ? [who.player]
            : setup.teams[index].players.filter((p) => p.position !== "G").map((p) => p.id),
        );
  let total = 0;
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i];
    if (f.t > until) break;
    if (!f.running) continue;
    const dt = Math.min(0.5, f.t - frames[i - 1].t);
    const turn = f.period % 2 ? 1 : -1;
    const add = (x: number, y: number) => {
      const c = Math.min(cols - 1, Math.max(0, Math.floor(((x * turn + 100) / 200) * cols))),
        r = Math.min(rows - 1, Math.max(0, Math.floor(((y * turn + 42.5) / 85) * rows)));
      cells[r * cols + c] += dt;
      total += dt;
    };
    if (!ids) add(f.puck.x, f.puck.y);
    else f.onIce.forEach((id, k) => ids.has(id) && add(f.motion[k * 4], f.motion[k * 4 + 1]));
  }
  // The brightest cell would otherwise hide everything else.
  const sorted = [...cells].sort((a, b) => a - b);
  return {
    cols,
    rows,
    cells,
    max: sorted[Math.floor(sorted.length * 0.98)] || sorted.at(-1) || 1,
    total,
  };
}
export type Link = { from: string; to: string; made: number; tried: number };
export function passLinks(events: MatchEvent[], side: Side): Link[] {
  const map = new Map<string, Link>();
  for (const e of events) {
    if (e.type !== "pass" || e.side !== side || !e.player || !e.other) continue;
    const key = e.player + ">" + e.other;
    const l = map.get(key) ?? { from: e.player, to: e.other, made: 0, tried: 0 };
    l.tried++;
    if (e.outcome === "complete") l.made++;
    map.set(key, l);
  }
  return [...map.values()].sort((a, b) => b.made - a.made);
}
/** Seconds of play before a moment, for charts across periods. */
export const elapsed = (e: { period: number; clock: number }, overtime = 300) =>
  e.period <= 3
    ? (e.period - 1) * 1200 + 1200 - e.clock
    : 3600 + (e.period - 4) * overtime + overtime - e.clock;
export type Step = { at: number; home: number; away: number };
/** Running expected goals. null when the engine has no model. */
export function xgSteps(events: MatchEvent[]): Step[] | null {
  const shots = events.filter(isShot);
  if (shots.some((e) => e.xg === undefined) || (shots.length && shots.every((e) => e.xg === null)))
    return null;
  const out: Step[] = [{ at: 0, home: 0, away: 0 }];
  for (const e of shots) {
    const last = out.at(-1)!;
    out.push({
      at: elapsed(e),
      home: last.home + (e.side === "home" ? (e.xg ?? 0) : 0),
      away: last.away + (e.side === "away" ? (e.xg ?? 0) : 0),
    });
  }
  return out;
}
/** Shot attempts per club in each two-minute block. */
export function pressure(events: MatchEvent[], until: number, width = 120): Step[] {
  const n = Math.max(1, Math.ceil(until / width));
  const out = Array.from({ length: n }, (_, i): Step => ({ at: i * width, home: 0, away: 0 }));
  for (const e of events)
    if (isShot(e) && e.side) out[Math.min(n - 1, Math.floor(elapsed(e) / width))][e.side]++;
  return out;
}
/** Engines write strength as "5v5" or "5 on 5". The interface always shows the second. */
export const skaters = (strength: string) => strength.replace(/^(\d)v(\d)$/, "$1 on $2");
export type UnitRow = {
  key: string;
  players: string[];
  toi: number;
  cf: number;
  ca: number;
  xgf: number | null;
  xga: number | null;
  gf: number;
  ga: number;
};
/** Forward lines and pairs at five on five, from the units the engine says were out. */
export function unitRows(
  states: GameState[],
  events: MatchEvent[],
  setup: MatchSetup,
  side: Side,
  unit: "forwards" | "defence",
): UnitRow[] {
  const i = side === "home" ? 0 : 1;
  const rows = setup.teams[i].lines[unit].map((players, k): UnitRow => ({
    key: unit + k,
    players: [...players],
    toi: 0,
    cf: 0,
    ca: 0,
    xgf: 0,
    xga: 0,
    gf: 0,
    ga: 0,
  }));
  const even = (s: GameState) => skaters(s.strength) === "5 on 5";
  for (let k = 1; k < states.length; k++) {
    const a = states[k - 1],
      b = states[k];
    if (even(a) && a.period === b.period)
      rows[a.units[i].forwards] && (rows[a.units[i][unit]].toi += Math.max(0, a.clock - b.clock));
  }
  let at = 0;
  for (const e of events) {
    if (!isShot(e)) continue;
    while (at + 1 < states.length && states[at + 1].t < e.t) at++;
    const s = states[at];
    if (!s || !even(s)) continue;
    const r = rows[s.units[i][unit]];
    const ours = e.side === side;
    if (ours) r.cf++;
    else r.ca++;
    const xg = e.xg ?? (e.outcome === "blocked" ? 0 : null);
    if (ours) r.xgf = r.xgf === null || xg === null ? null : r.xgf + xg;
    else r.xga = r.xga === null || xg === null ? null : r.xga + xg;
    if (e.outcome === "goal") ours ? r.gf++ : r.ga++;
  }
  return rows;
}
