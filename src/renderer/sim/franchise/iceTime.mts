import {
  iceLimits,
  iceShares,
  lineShares,
  minutesOf,
  pairShares,
  situationMinutes,
  unitShares,
  type Shares,
} from "../../engine/minutes.mts";
import type { IceTime, Instruction, Lines } from "../engine/contract.mts";
import { clubOf } from "./core.mts";
import type { Club, League, Player } from "./types.mts";

export { iceLimits, situationMinutes };
/** Games the actual minutes on the page are an average of */
export const RECENT = 10;
const percent = (list: readonly number[]) => list.map((v) => Math.round(v * 1000) / 10);
/** What the club asks of its lines and pairs, or the usual split when it asks for nothing */
export const iceTimeOf = (club: Club): IceTime => ({
  forwards: percent(lineShares(club.iceTime)),
  defence: percent(pairShares(club.iceTime)),
  powerPlay: Math.round(unitShares(club.iceTime)[0] * 100),
});
/** Gives one line or pair a new share. The others make room for it in proportion, within the limits. */
export function withShare(
  list: readonly number[],
  k: number,
  to: number,
  [low, high]: readonly [number, number],
): number[] {
  const others = list.map((_, i) => i).filter((i) => i !== k);
  const next = [...list];
  next[k] = Math.min(high, Math.max(low, 100 - others.length * high, to));
  next[k] = Math.min(next[k], 100 - others.length * low);
  let left = 100 - next[k],
    open = others;
  while (open.length) {
    const total = open.reduce((n, i) => n + list[i], 0);
    const want = new Map(open.map((i) => [i, (list[i] / total) * left]));
    const out = open.filter((i) => want.get(i)! < low || want.get(i)! > high);
    if (!out.length) {
      for (const i of open) next[i] = want.get(i)!;
      break;
    }
    // One at a time, because stopping one at a limit moves the rest.
    const i = out[0];
    next[i] = want.get(i)! < low ? low : high;
    left -= next[i];
    open = open.filter((o) => o !== i);
  }
  return next.map((v) => Math.round(v * 10) / 10);
}
export type IceRow = {
  p: Player;
  /** Line or pair, such as "Line 2" */
  unit: string;
  shares: Shares;
  target: number;
  /** Average of the last games, or null before the first one */
  actual: number | null;
  games: number;
};
export function iceRows(l: League, club: Club, lines: Lines): IceRow[] {
  const shares = iceShares(lines, club.iceTime, club.instructions);
  const row = (id: string, unit: string): IceRow => {
    const last = club.recentIce?.[id] ?? [];
    return {
      p: l.players[id],
      unit,
      shares: shares.get(id)!,
      target: minutesOf(shares.get(id)!),
      actual: last.length ? last.reduce((a, b) => a + b, 0) / last.length / 60 : null,
      games: last.length,
    };
  };
  return [
    ...lines.forwards.flatMap((u, k) => u.map((id) => row(id, `Line ${k + 1}`))),
    ...lines.defence.flatMap((u, k) => u.map((id) => row(id, `Pair ${k + 1}`))),
  ];
}
/** Keeps the seconds of the last games of everyone on the user's club */
export function rememberIce(l: League, players: Record<string, { toi: number }>) {
  const club = clubOf(l, l.user),
    old = club.recentIce ?? {},
    next: Record<string, number[]> = {};
  for (const [id, p] of Object.entries(l.players)) {
    if (p.clubId !== club.id || p.position === "G") continue;
    const toi = players[id]?.toi;
    const list = toi ? [...(old[id] ?? []), Math.round(toi)].slice(-RECENT) : old[id];
    if (list?.length) next[id] = list;
  }
  club.recentIce = next;
}
/** Starts the averages again, because the games before a change say nothing about it */
export function forgetIce(club: Club) {
  delete club.recentIce;
}
export function iceProblem(t: IceTime | undefined): string | null {
  if (t === undefined) return null;
  const good = (list: unknown, n: number, [low, high]: readonly [number, number]) =>
    Array.isArray(list) && list.length === n && list.every((v) => v >= low - 1 && v <= high + 1);
  return t &&
    good(t.forwards, 4, iceLimits.forwards) &&
    good(t.defence, 3, iceLimits.defence) &&
    good([t.powerPlay], 1, iceLimits.powerPlay)
    ? null
    : "The ice time of a club is damaged.";
}
export const iceOrders = [
  "evenStrength",
  "powerPlay",
  "penaltyKill",
] as const satisfies readonly (keyof Instruction)[];
