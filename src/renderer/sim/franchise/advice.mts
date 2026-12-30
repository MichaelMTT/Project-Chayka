import { isYou } from "./coach.mts";
import { iceShares, minutesOf } from "../../engine/minutes.mts";
import type { Lines } from "../engine/contract.mts";
import { addDays, ageOf, available, clubOf, healthy, overall, roster } from "./core.mts";
import { usualWorkload } from "./goalies.mts";
import { affiliateTeaches, LEARNS_BY_PLAYING, minutesTeach, startsTeach } from "./growth.mts";
import { bestLines } from "./lines.mts";
import { type Kind, kindOf, shortOf } from "./market.mts";
import { doubt, medical } from "./medical.mts";
import { lessons, skillAt, specialOf } from "./specialities.mts";
import type { League, Player, Staff, StaffRole } from "./types.mts";

/**
 * What the user's staff think of a recall. Each looks at one thing: the head coach at the next games,
 * the assistant or goalie coach at how the player develops, the trainer at who can play. So they can
 * disagree. It is advice only. Nothing is saved, and every number comes from the rules it is about.
 */
export type Advice = {
  staff: Staff;
  yes: boolean;
  /** What they base it on */
  why: string;
  /** What they cannot know */
  unsure: string;
  /** The day to look at it again */
  again: string;
};
type View = Omit<Advice, "staff">;
/** Club games until the head coach and the teachers look again */
const COACH = 5,
  TEACHER = 10;
/** Days until anyone looks again when no games are left, and the trainer when nobody is hurt */
const PAUSE = 14;
/** Healthy players the trainer wants: those who dress and one more, but only two goalies */
const wanted = { G: 2, D: 7, F: 13 } as const;
/** Days. An absence no longer than this needs no replacement. */
const SOON = 7;
const FULL = 82;
const many: Record<Kind, string> = { G: "goalies", D: "defensemen", F: "forwards", C: "centres" };

export const dressed = (x: Lines) => [...x.forwards.flat(), ...x.defence.flat(), ...x.goalies];

/** The even-strength spot, including the order of the goalies. */
export function lineupSpot(lines: Lines | null, id: string) {
  if (!lines) return undefined;
  for (const unit of ["goalies", "forwards", "defence"] as const) {
    const rows = unit === "goalies" ? lines.goalies.map((goalie) => [goalie]) : lines[unit];
    const row = rows.findIndex((players) => players.includes(id));
    if (row >= 0) return { unit, row, slot: rows[row].indexOf(id) };
  }
}

/** Judge the named players as fit while leaving the rest of the roster as it is. */
export function fitForLineup(l: League, players: Player[]): League {
  const absent = players.filter((p) => p.injury || p.suspension);
  if (!absent.length) return l;
  return {
    ...l,
    players: {
      ...l.players,
      ...Object.fromEntries(absent.map((p) => [p.id, { ...p, injury: null, suspension: null }])),
    },
  };
}
const time = (minutes: number) => {
  const s = Math.round(minutes * 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Where the player would be in the best lines, and who would sit out for it */
function spotOf(l: League, p: Player) {
  const club = clubOf(l, l.user),
    now = bestLines(l, club);
  const after = { ...l, players: { ...l.players, [p.id]: { ...p, status: "club" as const } } };
  const lines = bestLines(after, club);
  const spot = {
    now,
    plays: !!lines && dressed(lines).includes(p.id),
    out: undefined as Player | undefined,
    place: "",
    minutes: 0,
    /** Share of the starts */
    starts: 0,
  };
  if (!lines || !spot.plays) return spot;
  const stay = new Set(dressed(lines));
  spot.out = l.players[(now ? dressed(now) : []).find((id) => !stay.has(id)) ?? ""];
  const where = lineupSpot(lines, p.id)!;
  if (p.position === "G") {
    const first = where.row === 0,
      set = club.workload;
    const load =
      set === "own" ? FULL : typeof set === "number" ? set : usualWorkload(after, lines.goalies);
    spot.place = first ? "start" : "be the backup";
    spot.starts = (first ? load : FULL - load) / FULL;
    return spot;
  }
  spot.place = `play on ${where.unit === "forwards" ? "line" : "pair"} ${where.row + 1}`;
  spot.minutes = minutesOf(iceShares(lines, club.iceTime, club.instructions).get(p.id)!);
  return spot;
}
type Spot = ReturnType<typeof spotOf>;

/** Whether the development coach would favor a recall, regardless of who holds the post. */
export function recallHelpsDevelopment(l: League, p: Player, spot?: Spot): boolean {
  if (!available(l, p)) return false;
  if (ageOf(l, p) > LEARNS_BY_PLAYING) return true;
  const role = spot ?? spotOf(l, p);
  return (
    role.plays &&
    (p.position === "G" ? startsTeach(role.starts) : minutesTeach(p, role.minutes)) >=
      affiliateTeaches
  );
}

/** The date of the user's game that many games from now */
function gamesOn(l: League, n: number) {
  const left = l.schedule
    .filter((g) => !g.result && g.date > l.date && [g.home, g.away].includes(l.user))
    .map((g) => g.date)
    .sort();
  return left[n - 1] ?? left.at(-1) ?? addDays(l.date, PAUSE);
}
/** Whether the club has too few at the player's position to dress a team */
function shortAt(l: League, p: Player) {
  const fit = roster(l, l.user).filter((x) => available(l, x)),
    short = shortOf(fit);
  // Goalies are counted first, so a lack of defensemen can hide behind them.
  const same = shortOf([...fit, p]);
  return (
    !!short && (short !== same || short === kindOf(p) || (short === "C" && p.position === "C"))
  );
}
function headCoach(l: League, p: Player, spot: Spot): View {
  const kind = kindOf(p),
    mine = overall(p);
  const say = (yes: boolean, why: string): View => ({
    yes,
    why,
    unsure: "This goes by ratings and your best lines. Your own lines may leave less room.",
    again: gamesOn(l, COACH),
  });
  // Someone has to play, however good.
  if (shortAt(l, p)) return say(true, `You are short of ${many[kind]} who can play.`);
  if (!spot.now) return say(false, `You cannot dress a team, but not for want of ${many[kind]}.`);
  if (spot.plays && (!spot.out || mine > overall(spot.out)))
    return say(
      true,
      `Rated ${mine} and would ${spot.place}` +
        (spot.out ? `. ${spot.out.name} (${overall(spot.out)}) would sit out.` : "."),
    );
  const last = dressed(spot.now)
    .map((id) => l.players[id])
    .filter((x) => kindOf(x) === kind)
    .sort((a, b) => overall(a) - overall(b))[0];
  return say(
    false,
    `Rated ${mine} and would not make your lineup better. The lowest rated of your ${many[kind]} who dress is ${last.name} (${overall(last)}${overall(last) < mine ? ", at another position" : ""}).`,
  );
}
/** The assistant coach, or the goalie coach for a goalie */
function teacher(l: League, p: Player, spot: Spot, s: Staff): View {
  const again = gamesOn(l, TEACHER),
    age = ageOf(l, p),
    goalie = p.position === "G",
    yes = recallHelpsDevelopment(l, p, spot);
  if (age > LEARNS_BY_PLAYING)
    return {
      yes,
      why: `At ${age}, growth no longer depends on where a player plays. A recall holds nothing back.`,
      unsure: "This says nothing about whether it helps you win.",
      again,
    };
  const farm = l.affiliate.stats[p.id],
    { weak } = specialOf(l, s);
  const here = !spot.plays
    ? "would sit out"
    : goalie
      ? `would start about ${Math.round(spot.starts * FULL)} of ${FULL} games`
      : `would play about ${time(spot.minutes)} a night`;
  const there = !farm?.gp
    ? ""
    : goalie
      ? ` Has ${farm.gp} games with the affiliate.`
      : ` Plays ${time(farm.toi / farm.gp / 60)} a night with the affiliate.`;
  return {
    yes,
    why: `At ${age}, ${here}. ${yes ? "That teaches more than the affiliate." : "Regular games with the affiliate teach more."}${there}`,
    unsure:
      `The ${goalie ? "starts" : "minutes"} are an estimate from your best lines.` +
      (lessons(p, age).includes(weak) ? ` Coaching ${weak} is this coach's weak point.` : ""),
    again,
  };
}
function trainer(l: League, p: Player): View {
  const kind = kindOf(p),
    all = roster(l, l.user).filter((x) => kindOf(x) === kind),
    fit = all.filter((x) => available(l, x)).length,
    need = wanted[kind];
  const hurt = all.flatMap((x) => (healthy(l, x) ? [] : { name: x.name, m: medical(l, x)! }));
  const soon = hurt.filter(({ m }) => m.main.days <= SOON),
    yes = fit + soon.length < need;
  const count = `You have ${fit} ${many[kind]} who can play`;
  const why = !yes
    ? fit >= need
      ? `${count}. That is enough.`
      : `${count}, and ${soon.map((x) => x.name).join(" and ")} should be back within a week.`
    : `${count}${soon.length ? `, and ${soon.length} more should be back within a week` : ""}. ` +
      (kind === "G" ? "You need two." : "One more would cover the next injury.");
  const off = Math.round(doubt(skillAt(l, l.user, "Trainer", ["injury estimates"])) * 100);
  return {
    yes,
    why,
    unsure: hurt.length
      ? `Expected return dates are usually off by about ${off}%.`
      : "Nobody can say who gets hurt next.",
    again: hurt.map(({ m }) => m.next).sort()[0] ?? addDays(l.date, PAUSE),
  };
}

/** Whose advice counts for this player. The goalie coach speaks for goalies. */
export const advisers = (p: Player): StaffRole[] => [
  "Head coach",
  p.position === "G" ? "Goalie coach" : "Assistant coach",
  "Trainer",
];
/** What everyone thinks, in the order of `advisers`. An empty post gives no advice. */
export function recallAdvice(l: League, playerId: string): Advice[] {
  const p = l.players[playerId];
  if (p?.clubId !== l.user || p.status !== "minors") return [];
  const staff = advisers(p).flatMap(
    (role) => l.staff.find((s) => s.clubId === l.user && s.role === role && !isYou(s)) ?? [],
  );
  if (!available(l, p)) {
    const m = medical(l, p);
    const no: View = {
      yes: false,
      why: m ? "Is hurt and cannot play yet." : "Is suspended and cannot play yet.",
      unsure: m ? "The return date is only an estimate." : "The games have to be served first.",
      again: m?.next ?? gamesOn(l, p.suspension?.games ?? 1),
    };
    return staff.map((s) => ({ staff: s, ...no }));
  }
  const spot = spotOf(l, p);
  const view = (s: Staff) =>
    s.role === "Head coach"
      ? headCoach(l, p, spot)
      : s.role === "Trainer"
        ? trainer(l, p)
        : teacher(l, p, spot, s);
  return staff.map((s) => ({ staff: s, ...view(s) }));
}
/** The answers in a few words, for the heading */
export function verdict(list: Advice[]): string {
  const yes = list.filter((a) => a.yes).length;
  if (!list.length) return "You have nobody to ask";
  if (yes && yes < list.length) return `They disagree: ${yes} yes, ${list.length - yes} no`;
  return list.length === 1 ? (yes ? "Yes" : "No") : yes ? "Everyone says yes" : "Everyone says no";
}
