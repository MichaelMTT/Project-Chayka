import { clubOf, group, healthy, overall } from "./core.mts";
import { repairLines } from "./lines.mts";
import { payroll } from "./market.mts";
import { medical } from "./medical.mts";
import type { Lines } from "../engine/contract.mts";
import type { League, Player } from "./types.mts";

/** What an injury changes for the user's club, and who could help. Read from the career, not saved. */
export type Absence = {
  /** Games the club plays without the player, at the least and at the most */
  games: [number, number];
  /** Where the player would play when healthy, such as "line 1" */
  place: string;
  /** Who dresses instead */
  into?: Player;
  /** The best healthy players of the same position with the affiliate */
  calls: Player[];
  /** No spot is open for one of them */
  full: boolean;
};
const dressed = (x: Lines) => [...x.forwards.flat(), ...x.defence.flat(), ...x.goalies];
function placeIn(x: Lines, id: string) {
  const line = x.forwards.findIndex((u) => u.includes(id)),
    pair = x.defence.findIndex((u) => u.includes(id)),
    net = x.goalies.indexOf(id);
  if (line >= 0) return `line ${line + 1}`;
  if (pair >= 0) return `pair ${pair + 1}`;
  return net < 0 ? "" : net ? "the backup spot" : "the net";
}
export function absence(l: League, p: Player): Absence | null {
  if (l.level || p.clubId !== l.user || p.status !== "club" || healthy(l, p)) return null;
  const m = medical(l, p);
  if (!m) return null;
  const club = clubOf(l, l.user);
  const fit: Player = { ...p, injury: null };
  const whole = repairLines({ ...l, players: { ...l.players, [p.id]: fit } }, club).lines,
    now = repairLines(l, club).lines;
  const was = new Set(whole ? dressed(whole) : []);
  const mine = l.schedule.filter((g) => !g.result && [g.home, g.away].includes(l.user));
  const until = (day: string) => mine.filter((g) => g.date < day).length;
  const into =
    now && was.has(p.id)
      ? dressed(now)
          .filter((id) => !was.has(id))
          .map((id) => l.players[id])
          .find((q) => group(q.position) === group(p.position))
      : undefined;
  return {
    games: [until(m.main.window[0]), until(m.main.window[1])],
    place: whole ? placeIn(whole, p.id) : "",
    ...(into && { into }),
    calls: Object.values(l.players)
      .filter(
        (q) =>
          q.clubId === l.user &&
          q.status === "minors" &&
          healthy(l, q) &&
          group(q.position) === group(p.position),
      )
      .sort((a, b) => overall(b) - overall(a) || a.id.localeCompare(b.id))
      .slice(0, 2),
    full: payroll(l, l.user).count >= l.config.roster,
  };
}
