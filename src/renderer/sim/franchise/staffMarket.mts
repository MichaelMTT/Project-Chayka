import { addDays, clamp, clubName, clubOf, logMove, money, pick, roll, tell } from "./core.mts";
import { isYou } from "./coach.mts";
import { trait } from "./form.mts";
import { strength } from "./lift.mts";
import { staffBudget } from "./office.mts";
import { standings } from "./records.mts";
import { startStaffCareers } from "./secondCareers.mts";
import { AVERAGE } from "./staff.mts";
import type { League, Staff, StaffRole } from "./types.mts";

/**
 * Coaches, scouts and trainers choose where they work. They weigh the pay, the years, the standings and
 * the post. Other clubs go through the same rules when they fire and hire. All of it is our own design.
 */
export type Terms = { salary: number; years: number; role: StaffRole };
export type Reason = { text: string; by: number };
export type Answer = {
  kind: "Signs" | "Counters" | "Refuses";
  text: string;
  /** What would be enough */
  terms?: Terms;
};
/** The longest contract a club can offer */
export const LONGEST = 5;
/** Offers a person listens to before the talks end, and for how many days */
const PATIENCE = 3,
  PAUSE = 30;
const pay = { weight: 60, best: 15, worst: -60 } as const;
/** More than this over the usual pay changes nobody's mind */
const TOP = 1 + pay.best / pay.weight;

/** The usual pay for a rating, as in makeStaff */
export const wage = (role: StaffRole, rating: number) =>
  Math.round(
    (250 + (Math.max(0, rating - 40) / 55) ** 2 * (role === "Head coach" ? 4200 : 900)) / 25,
  ) * 25000;
/** Years a person would like. Good ones want to be sure of the job for longer. */
export const wishes = (s: Staff) => 1 + Math.floor(trait(s.id, 82) * 3) + Number(s.rating >= 80);
/** The posts a person can take */
export const posts = (s: Staff): StaffRole[] =>
  s.role === "Head coach" || s.role === "Assistant coach"
    ? ["Head coach", "Assistant coach"]
    : [s.role];
/** Asking terms for the post they have now */
export const asks = (s: Staff, role = s.role): Terms => ({
  salary: wage(role, s.rating),
  years: wishes(s),
  role,
});

/**
 * Where clubs stand, from 0 for the best to 1 for the worst: this season once 15 games are played, else
 * last season, and before the first one by the strength of the roster.
 */
export function placesOf(l: League): Map<string, number> {
  const now = standings(l);
  const order =
    Math.min(...now.map((r) => r.gp)) >= 15
      ? now.map((r) => r.clubId)
      : l.history[0]
        ? [...l.history[0].standings].sort((a, b) => b.pts - a.pts).map((r) => r.clubId)
        : l.clubs
            .map((c) => [c.id, strength(l, c.id)] as const)
            .sort((a, b) => b[1] - a[1])
            .map(([id]) => id);
  return new Map(order.map((id, i) => [id, i / Math.max(1, order.length - 1)]));
}

/** What speaks for and against an offer, the strongest reason first. They sign when it adds up to 0. */
export function weigh(s: Staff, clubId: string, terms: Terms, place: number): Reason[] {
  const out: Reason[] = [];
  const add = (by: number, up: string, down: string) => {
    const n = Math.round(by * 10) / 10;
    if (n) out.push({ text: n > 0 ? up : down, by: n });
  };
  // The better they are, the more they can choose whom they work for.
  add(
    (0.5 - place) * (16 + Math.max(0, s.rating - AVERAGE) * 2.4),
    "Your place in the standings",
    "Your place in the standings",
  );
  add(
    clamp((terms.salary / wage(terms.role, s.rating) - 1) * pay.weight, pay.worst, pay.best),
    "The pay",
    "The pay",
  );
  const short = wishes(s) - terms.years;
  add(-5 * Math.abs(short), "", short > 0 ? "Wants a longer contract" : "Wants a shorter contract");
  if (terms.role !== s.role)
    add(
      terms.role === "Head coach" ? 10 : -30,
      "A step up to head coach",
      "A step down to assistant",
    );
  add(s.clubId === clubId ? 8 : 0, "Works for you already", "");
  add((trait(s.id + clubId, 83) - 0.5) * 16, "Likes the city", "Would rather live elsewhere");
  return out.sort((a, b) => Math.abs(b.by) - Math.abs(a.by));
}
const total = (list: Reason[]) => list.reduce((n, r) => n + r.by, 0);
/** What they say to an offer. It has no luck in it, so the page can show the reasons beforehand. */
export function answer(s: Staff, clubId: string, terms: Terms, place: number): Answer {
  if (total(weigh(s, clubId, terms, place)) >= 0)
    return { kind: "Signs", text: `${s.name} signs.` };
  const wish = { ...asks(s, terms.role) },
    open = weigh(s, clubId, wish, place),
    need = -total(open);
  if (need > pay.best) {
    const [worst] = open.filter((r) => r.by < 0);
    return {
      kind: "Refuses",
      text: `${s.name} does not want to work for you. ${worst.text}.`,
    };
  }
  const salary = Math.ceil((wish.salary * (1 + Math.max(0, need) / pay.weight)) / 25000) * 25000;
  return {
    kind: "Counters",
    text: `${s.name} asks for ${money(salary)} a season over ${wish.years} year${wish.years > 1 ? "s" : ""}.`,
    terms: { ...wish, salary },
  };
}
/** How a person feels about the club before anyone makes an offer */
export function interest(s: Staff, clubId: string, place: number): Answer["kind"] {
  return answer(s, clubId, asks(s), place).kind;
}

/** Why the user cannot make this offer, or null */
export function hindered(l: League, s: Staff, terms: Terms): string | null {
  const own = s.clubId === l.user;
  if (isYou(s)) return "This is you.";
  if (s.clubId && !own) return `${s.name} works for ${clubName(clubOf(l, s.clubId))}.`;
  if (own && s.years > 1) return "Extensions open in the last season of a contract.";
  if (s.talks?.until && s.talks.until > l.date) return `${s.name} has ended the talks for now.`;
  if (!posts(s).includes(terms.role)) return `${s.name} cannot do that job.`;
  if (!Number.isInteger(terms.years) || terms.years < 1 || terms.years > LONGEST)
    return `Offer 1 to ${LONGEST} years.`;
  if (!Number.isFinite(terms.salary) || terms.salary < 250_000) return "Offer at least $250,000.";
  const mine = l.staff.filter((x) => x.clubId === l.user && x.id !== s.id);
  if (mine.filter((x) => x.role === terms.role).length >= (terms.role === "Scout" ? 3 : 1))
    return `Release your current ${terms.role.toLowerCase()} first.`;
  const cost = mine.reduce((n, x) => n + x.salary, 0) + terms.salary,
    budget = staffBudget(l);
  if (cost > budget)
    return `The owner allows ${money(budget)} for staff. ${s.name} would bring it to ${money(cost)}.`;
  return null;
}
/** Makes an offer, to someone without a club or to your own staff in the last year. */
export function approach(
  l: League,
  staffId: string,
  terms: Terms,
): { league: League; answer: Answer } {
  const old = l.staff.find((x) => x.id === staffId);
  if (!old) throw Error("That person is not available.");
  const no = hindered(l, old, terms);
  if (no) throw Error(no);
  const said = answer(old, l.user, terms, placesOf(l).get(l.user) ?? 0.5),
    league = structuredClone(l),
    s = league.staff.find((x) => x.id === staffId)!;
  if (said.kind === "Signs") {
    const stays = s.clubId === l.user;
    // An extension begins when the contract of this season ends.
    Object.assign(s, terms, { clubId: l.user, years: terms.years + Number(stays) });
    delete s.talks;
    delete s.former;
    logMove(
      league,
      "Staff",
      stays
        ? `${s.name} extended for ${terms.years} year${terms.years > 1 ? "s" : ""}`
        : `${s.name} hired as ${terms.role.toLowerCase()}`,
      l.user,
    );
    return { league, answer: said };
  }
  const tries = (s.talks?.until ? 0 : (s.talks?.tries ?? 0)) + 1;
  const over = said.kind === "Refuses" || tries >= PATIENCE;
  s.talks = over ? { tries, until: addDays(l.date, PAUSE) } : { tries };
  return {
    league,
    answer:
      over && said.kind === "Counters"
        ? { kind: "Refuses", text: `${s.name} has heard enough and ends the talks.` }
        : said,
  };
}
export function dismiss(l: League, staffId: string): League {
  const n = structuredClone(l);
  const s = n.staff.find((x) => x.id === staffId && x.clubId === n.user);
  if (!s) throw Error("That person does not work for you.");
  if (isYou(s)) throw Error("You cannot release yourself.");
  leave(n, s);
  logMove(n, "Staff", `${s.name} released`, n.user);
  return n;
}
function leave(l: League, s: Staff) {
  if (s.clubId === l.user) {
    s.former = true;
    delete l.scouting.assigned[s.id];
    if (
      l.scouting.secondOpinionScout?.clubId === s.clubId &&
      l.scouting.secondOpinionScout.scoutId === s.id
    )
      delete l.scouting.secondOpinionScout;
  }
  s.clubId = null;
  s.years = 2;
  delete s.talks;
}

// The other clubs
type Make = (l: League, role: StaffRole, clubId: string | null) => Staff;
/** One of each, and three scouts */
const full: StaffRole[] = [
  "Head coach",
  "Assistant coach",
  "Goalie coach",
  "Trainer",
  "Scout",
  "Scout",
  "Scout",
];
const chance = {
  /** Head coach of one of the weakest clubs, at the start of each month from December to March */
  season: 0.12,
  /** Head coach of a club in the lower half, on July 1 */
  summer: 0.2,
  /** A day until an empty post is filled */
  fill: 0.12,
  /** People who stop working every summer */
  stop: 0.04,
} as const;
/** How far a club can misjudge someone. Without it, the best would always find work and ratings would climb. */
const DOUBT = 60;

function fire(l: League, s: Staff) {
  const club = clubOf(l, s.clubId);
  logMove(l, "Staff", `${s.name} released`, club.id);
  tell(
    l,
    "League",
    `${clubName(club)} fire ${s.name}`,
    "The club is looking for a new head coach.",
  );
  leave(l, s);
}
export const expiringStaff = (l: League) =>
  l.staff.filter((s) => s.clubId === l.user && s.years === 1 && !isYou(s));

/** Days with a decision: the season's firings, reminders, and every empty post of another club */
export function staffDay(l: League, make: Make) {
  const month = l.date.slice(5, 7);
  if (l.phase === "Regular season" && l.date.endsWith("-01") && "12 01 02 03".includes(month)) {
    const at = placesOf(l);
    for (const s of l.staff)
      if (s.role === "Head coach" && s.clubId && s.clubId !== l.user)
        if (at.get(s.clubId)! > 0.84 && roll(l) < chance.season) fire(l, s);
    const ends = expiringStaff(l);
    if (month === "03" && ends.length)
      tell(
        l,
        "Club",
        "Staff contracts run out",
        `${ends.map((s) => `${s.name} (${s.role.toLowerCase()})`).join(", ")}. Extend them in the Front office, under Staff, before July 1, or other clubs can hire them.`,
      );
  }
  const has = new Map<string, StaffRole[]>(l.clubs.map((c) => [c.id, []]));
  for (const s of l.staff) if (s.clubId) has.get(s.clubId)?.push(s.role);
  let at: Map<string, number> | null = null;
  for (const c of l.clubs) {
    if (c.id === l.user || has.get(c.id)!.length >= full.length) continue;
    const left = [...has.get(c.id)!];
    for (const role of full) {
      const i = left.indexOf(role);
      if (i >= 0) left.splice(i, 1);
      else if (roll(l) < chance.fill) fill(l, c.id, role, (at ??= placesOf(l)).get(c.id)!, make);
    }
  }
}
/** The person a club likes best among those who would come. When nobody would, it finds someone new. */
function fill(l: League, clubId: string, role: StaffRole, place: number, make: Make) {
  const free = l.staff
    .filter(
      (s) =>
        !s.clubId && (s.role === role || (role === "Head coach" && s.role === "Assistant coach")),
    )
    .map((s) => ({ s, looks: s.rating + (roll(l) - 0.5) * DOUBT }))
    .sort((a, b) => b.looks - a.looks);
  for (const { s } of free) {
    const wish = asks(s, role),
      said = answer(s, clubId, wish, place);
    if (said.kind === "Refuses") continue;
    const terms = said.terms ?? wish;
    const { former } = s;
    Object.assign(s, terms, { clubId });
    delete s.talks;
    delete s.former;
    announce(l, s, former);
    return;
  }
  const s = make(l, role, clubId);
  l.staff.push(s);
  announce(l, s);
}
function announce(l: League, s: Staff, former = false) {
  const club = clubOf(l, s.clubId);
  logMove(l, "Staff", `${s.name} hired as ${s.role.toLowerCase()}`, club.id);
  if (former)
    tell(
      l,
      "Club",
      `${s.name} joins ${clubName(club)}`,
      `Your former ${s.role.toLowerCase()} works for another club now.`,
    );
  else if (s.role === "Head coach")
    tell(l, "League", `${clubName(club)} name a head coach`, `${s.name} takes over.`);
}
/** July 1: contracts end, clubs part with coaches, and some people stop. */
export function staffYears(l: League) {
  const at = placesOf(l);
  for (const s of [...l.staff]) {
    if (!s.clubId || isYou(s)) continue;
    const ends = --s.years <= 0;
    if (s.clubId === l.user) {
      if (!ends) continue;
      tell(
        l,
        "Club",
        `${s.name}'s contract is over`,
        `${s.role}. Offer a new one in the Front office, under Staff, or hire a replacement.`,
      );
      leave(l, s);
      continue;
    }
    const place = at.get(s.clubId)!;
    if (roll(l) < chance.stop) l.staff.splice(l.staff.indexOf(s), 1);
    else if (s.role === "Head coach" && place > 0.5 && roll(l) < chance.summer) fire(l, s);
    else if (ends) {
      const wish = asks(s),
        said = answer(s, s.clubId, wish, place);
      if (said.kind === "Refuses" || roll(l) < 0.12) leave(l, s);
      else Object.assign(s, said.terms ?? wish);
    }
  }
}
/** Training camp: some of those without work give up, and new people come. */
export function staffCamp(l: League, make: Make) {
  l.staff = l.staff.filter((s) => s.clubId || roll(l) > 0.3);
  for (const s of l.staff) if (!s.clubId) delete s.former;
  const before = l.staff.length;
  while (l.staff.filter((s) => !s.clubId).length < 38)
    l.staff.push(
      make(
        l,
        pick(l, [
          "Head coach",
          "Assistant coach",
          "Goalie coach",
          "Scout",
          "Scout",
          "Trainer",
        ] as const),
        null,
      ),
    );
  startStaffCareers(l, l.staff.slice(before));
}
