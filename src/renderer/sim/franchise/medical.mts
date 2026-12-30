import { addDays, clamp, daysBetween, healthy, shortDate } from "./core.mts";
import { trait } from "./form.mts";
import { natureOf } from "./morale.mts";
import { skillAt } from "./specialities.mts";
import type { League, Player } from "./types.mts";

/**
 * What the medical staff say about an injury. The true return date is p.injury.until, and only rules
 * read it. Pages show the report. Everything here follows from the seed and the injury, so a career
 * needs no new field and no result changes. The numbers are our own choice, not medical advice.
 */

type Place = "Head" | "Upper body" | "Lower body";
/**
 * Where an injury is, and how much of it may be left when a player could play through it: 1 from the
 * first day, 0 only once it is healed.
 */
const kinds: [RegExp, Place, number][] = [
  [/concussion|head/i, "Head", 0],
  [/torn/i, "Lower body", 0],
  [/bruised ribs/i, "Upper body", 1],
  [/bruise|cut/i, "Lower body", 1],
  [/broken/i, "Upper body", 0.25],
  [/shoulder/i, "Upper body", 0.35],
  [/knee/i, "Lower body", 0.3],
  [/upper|hand|wrist|ribs/i, "Upper body", 0.5],
  [/groin|lower|foot/i, "Lower body", 0.5],
];
const kindOf = (text: string) => kinds.find(([k]) => k.test(text)) ?? [/$/, "Upper body", 0.3];

export type Condition = {
  description: string;
  place: Place;
  /** The day it is healed */
  until: string;
  /** Before this day nobody may play with it. The same as `until` when it has to heal completely. */
  clearedFrom: string;
};
/** Length of an injury from a career that did not keep it */
const UNKNOWN = 14;
/** One in seven injuries of ten days or more comes with a second, smaller one. */
const SECOND = 1 / 7;
const smaller = ["Bruised ribs", "Bruised foot", "Sprained wrist", "Facial cut"];
const lengthOf = (p: Player) => p.injury!.days ?? UNKNOWN;
/** Changes when the date slips, because the staff then look at the player again. */
const keyOf = (l: League, p: Player) => `${l.config.seed} ${p.id} ${p.injury!.until}`;
const startOf = (p: Player) => addDays(p.injury!.until, -lengthOf(p));

/**
 * Everything a player has, the injury that keeps him out first. These are the true dates, for rules
 * such as playing hurt (M47). Pages use `medical`.
 */
export function conditionsOf(l: League, p: Player): Condition[] {
  if (healthy(l, p)) return [];
  if (!p.injury?.overlapping) return episodeConditions(l, p);
  const { overlapping, ...primary } = p.injury;
  return [primary, ...overlapping]
    .filter((x) => x.until > l.date)
    .flatMap((injury) => episodeConditions(l, { ...p, injury }));
}

function episodeConditions(l: League, p: Player): Condition[] {
  const x = p.injury!,
    days = lengthOf(p),
    [, place, left] = kindOf(x.description);
  const list: Condition[] = [
    {
      description: x.description,
      place: place as Place,
      until: x.until,
      clearedFrom: addDays(x.until, -Math.floor(days * (left as number))),
    },
  ];
  const at = (n: number) => trait(keyOf(l, p), n);
  // It heals first, so it never changes when a player is back.
  if (x.days && x.days >= 10 && !x.slipped && at(1) < SECOND) {
    const description = smaller[Math.floor(at(2) * smaller.length)],
      until = addDays(startOf(p), 4 + Math.floor(at(3) * 5));
    if (until > l.date && description !== x.description)
      list.push({
        description,
        place: kindOf(description)[1] as Place,
        until,
        clearedFrom: startOf(p),
      });
  }
  return list;
}

/** Rating of the doctor every club works with. Not a person you hire. */
export const DOCTOR = 74;
/** What is known about other clubs' players: less than any trainer of your own would say. */
const OUTSIDE = 40;
/** How far an estimate usually lies from the truth, as a share of the time that is left */
export const doubt = (rating: number) => clamp(0.1 + (95 - rating) * 0.006, 0.08, 0.45);
/** Half of the window in units of doubt. About five in six windows hold the day, before a setback. */
const HALF = 1.15;
/** Nobody expects a longer absence than nine months, or is wrong by more than this many doubts. */
const LONGEST = 270,
  WORST = 1.5;
const bell = (key: string, n: number) =>
  (trait(key, n) + trait(key, n + 1) + trait(key, n + 2) + trait(key, n + 3) - 2) * 1.73;

export type Opinion = {
  /** Days from today, at least 1 */
  days: number;
  /** First and last likely day back */
  window: [string, string];
};
/** What someone thought on the day of a check, and nothing learned since */
function opinion(l: League, p: Player, who: number, rating: number, day: string, check: number) {
  const key = keyOf(l, p) + " " + who,
    off = doubt(rating);
  // Half of a mistake stays with the person, the other half is new at each check.
  const wrong = off * clamp(0.71 * (bell(key, 10) + bell(key, 20 + check * 4)), -WORST, WORST);
  const guess = Math.max(1, daysBetween(day, p.injury!.until)) * Math.exp(wrong);
  const from = (n: number) => {
    const d = addDays(day, clamp(Math.round(n), 1, LONGEST));
    return d > l.date ? d : addDays(l.date, 1);
  };
  const middle = from(guess);
  return {
    guess,
    days: daysBetween(l.date, middle),
    window: [from(guess * Math.exp(-HALF * off)), from(guess * Math.exp(HALF * off))] as [
      string,
      string,
    ],
  };
}
export type Medical = {
  /** The user's trainer, or what is known about a player of another club */
  main: Opinion;
  /** Only for the user's players */
  doctor?: Opinion;
  /** The two are days apart and more than a fifth of the time */
  split: boolean;
  /** Last and next day on which the staff look at him */
  checked: string;
  next: string;
  term: "Day-to-day" | "Week-to-week" | "Long-term";
  /** Whether he could play through it at all, as of the last check */
  cleared: boolean;
  /** Everything known at the last check */
  conditions: string[];
};
/** Days until the next check: often for a short injury, every two weeks for a long one */
const pause = (guess: number) => clamp(Math.round(guess / 4), 2, 14);
export function medical(l: League, p: Player): Medical | null {
  if (healthy(l, p)) return null;
  const mine = p.clubId === l.user,
    rating = mine ? skillAt(l, l.user, "Trainer", ["injury estimates"]) : OUTSIDE;
  let day = startOf(p),
    check = 0;
  if (day > l.date) day = l.date;
  let main = opinion(l, p, 1, rating, day, check),
    next = addDays(day, pause(main.guess));
  // The checks follow from the estimates, so their dates give nothing away.
  while (next <= l.date) {
    day = next;
    main = opinion(l, p, 1, rating, day, ++check);
    next = addDays(day, pause(main.guess));
  }
  const doctor = mine ? opinion(l, p, 2, DOCTOR, day, check) : undefined;
  const all = conditionsOf(l, p);
  const apart = doctor ? Math.abs(doctor.days - main.days) : 0;
  const plain = ({ days, window }: Opinion): Opinion => ({ days, window });
  return {
    main: plain(main),
    ...(doctor && { doctor: plain(doctor) }),
    split: apart >= 3 && apart > 0.2 * Math.max(main.days, doctor!.days),
    checked: day,
    next,
    term: main.days <= 7 ? "Day-to-day" : main.days <= 42 ? "Week-to-week" : "Long-term",
    cleared: all.every((c) => c.clearedFrom <= day && c.clearedFrom < c.until),
    conditions: all.map((c) => c.description),
  };
}
/** "Oct 12–20", "Oct 28 to Nov 9" or one day */
export const windowText = ([a, b]: [string, string]) =>
  a === b
    ? shortDate(a)
    : a.slice(0, 7) === b.slice(0, 7)
      ? `${shortDate(a)}–${+b.slice(8)}`
      : `${shortDate(a)} to ${shortDate(b)}`;
/** When a player is expected back, for every list. Empty when he can play. */
export function backText(l: League, p: Player) {
  const m = medical(l, p);
  return m ? windowText(m.main.window) : "";
}

export type Talk = {
  /** What the player wants */
  wish: string;
  /** What the medical staff answer */
  advice: string;
};
const eager = ["Ambitious", "Competitive", "Hot-headed"];
/** The player's wish and the answer of the staff. Until M47 nobody plays hurt, whatever they want. */
export function talk(p: Player, m: Medical): Talk {
  const nature = natureOf(p),
    keen = eager.includes(nature);
  if (!m.cleared)
    return {
      wish: keen
        ? "Wants to be back as soon as possible."
        : nature === "Loyal"
          ? "Leaves it to the medical staff."
          : "Is in no hurry to come back.",
      advice: keen
        ? "The trainer says no. This has to heal further first."
        : "The trainer agrees that this has to heal further first.",
    };
  return {
    wish: keen
      ? "Wants to play through it."
      : nature === "Loyal"
        ? "Would play if the club needs him."
        : "Would rather be fully healthy first.",
    advice: keen
      ? "He could, but the trainer advises against it."
      : "The trainer agrees that waiting is better.",
  };
}
