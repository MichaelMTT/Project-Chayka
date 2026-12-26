import { ageOf, bell, clamp, group, overall, roll, tell, promise, quality } from "./core.mts";
import { form, trait } from "./form.mts";
import type { Focus, League, Player, Ratings, Staff } from "./types.mts";
import { growth as scale } from "./scale.mts";
import { qualityOf, ratingFor, weights } from "../../engine/curve.mts";

const focusKeys: Record<Focus, (keyof Ratings)[]> = {
  Balanced: [],
  Skating: ["skating"],
  Shooting: ["shooting"],
  Playmaking: ["passing", "puck"],
  Defence: ["defence"],
  Strength: ["physical"],
  Faceoffs: ["faceoffs"],
  Goaltending: ["goaltending"],
};
// Forwards
type Skill = Exclude<keyof Ratings, "goaltending">;
type Shares = Partial<Record<Skill, number>>;
export type ForwardKind = "Skill" | "Power" | "Defensive" | "All-round";
const isForward = (p: Player) => "CW".includes(group(p.position));
/**
 * What kind of forward a player is, read from the ratings, so it needs no saved field and can change
 * over a career. Strengths are measured against the player's own spread, as for abilities.
 */
export function forwardKind(p: Player): ForwardKind {
  const r = p.ratings,
    base = overall(p);
  const main = [r.skating, r.shooting, r.passing, r.puck, r.defence, r.physical];
  const spread = Math.max(
    2,
    Math.sqrt(main.reduce((n, v) => n + (v - base) ** 2, 0) / main.length),
  );
  // Forwards are weaker at the last two, so less is enough to stand out there.
  const fits: [ForwardKind, number][] = [
    ["Skill", ((r.passing + r.puck) / 2 - base) / spread],
    ["Power", (r.physical - base) / spread + 0.1],
    ["Defensive", (r.defence - base) / spread + 0.2],
  ];
  const [first, second] = fits.sort((a, b) => b[1] - a[1]);
  return first[1] > 0.3 && first[1] - second[1] > 0.2 ? first[0] : "All-round";
}
/** Shares of a forward's growth by skill. 1 is an even share. */
const bySpot: Record<"C" | "W", Shares> = {
  C: { passing: 1.1, defence: 1.1, faceoffs: 1.25, shooting: 0.9 },
  W: { shooting: 1.12, skating: 1.05, defence: 0.9, faceoffs: 0.5 },
};
const byKind: Record<ForwardKind, Shares> = {
  Skill: { passing: 1.25, puck: 1.3, shooting: 1.1, defence: 0.7, physical: 0.6 },
  Power: { physical: 1.5, shooting: 1.15, puck: 0.95, defence: 0.9, passing: 0.8 },
  Defensive: { defence: 1.4, faceoffs: 1.15, physical: 1.1, shooting: 0.8, puck: 0.8 },
  "All-round": {},
};
/** Legs and hands come first, strength and reading the game later. Per four years around 22. */
const byAge: Shares = {
  skating: -0.25,
  puck: -0.1,
  passing: 0.1,
  defence: 0.25,
  faceoffs: 0.3,
  physical: 0.4,
};
/** How fast each kind comes along before 22, and by how many years the decline starts later */
const timing: Record<ForwardKind, { early: number; peak: number }> = {
  Skill: { early: 0.06, peak: 0 },
  Power: { early: -0.1, peak: -0.6 },
  Defensive: { early: -0.03, peak: 0.6 },
  "All-round": { early: 0, peak: 0 },
};
const FOCUS = 2.2;
/**
 * How a forward's growth is divided. The overall grows as fast with every division, so neither the
 * kind of player nor the focus makes anyone better, only different.
 */
export function shares(p: Player, age: number): Record<Skill, number> {
  const spot = group(p.position) as "C" | "W",
    use = weights[spot],
    kind = byKind[forwardKind(p)],
    focus = focusKeys[p.focus],
    base = overall(p),
    late = clamp((age - 22) / 4, -1, 1);
  const out = {} as Record<Skill, number>;
  let sum = 0;
  for (const k of Object.keys(p.ratings) as (keyof Ratings)[]) {
    if (k === "goaltending") continue;
    // A skill far ahead of the rest, or close to the top, is harder to improve.
    const ahead =
      clamp(1 - (p.ratings[k] - base - 4) / 10, 0.15, 1) * clamp((99 - p.ratings[k]) / 12, 0.1, 1);
    out[k] =
      (bySpot[spot][k] ?? 1) *
      (kind[k] ?? 1) *
      (1 + (byAge[k] ?? 0) * late) *
      (focus.includes(k) ? FOCUS : 1) *
      ahead;
    sum += out[k] * (use[k] ?? 0);
  }
  for (const k of Object.keys(out) as Skill[]) out[k] /= sum;
  return out;
}
const focusOn: Record<Exclude<Skill, "puck">, Focus> = {
  skating: "Skating",
  shooting: "Shooting",
  passing: "Playmaking",
  defence: "Defence",
  physical: "Strength",
  faceoffs: "Faceoffs",
};
/** What another club has a young forward work on: more often the strength, else the weakest skill */
export function clubFocus(p: Player): Focus {
  const taste = trait(p.id, 61);
  if (trait(p.id, 62) < 0.65) {
    const kind = forwardKind(p);
    if (kind === "Power") return taste < 0.75 ? "Strength" : "Shooting";
    if (kind === "Defensive") return "Defence";
    if (kind === "Skill") return taste < 0.6 ? "Playmaking" : "Shooting";
    if (p.position === "C")
      return taste < 0.4 ? "Playmaking" : taste < 0.75 ? "Skating" : "Faceoffs";
    return taste < 0.55 ? "Shooting" : "Skating";
  }
  const useful = ["skating", "shooting", "passing", "defence"] as const;
  return focusOn[[...useful].sort((a, b) => p.ratings[a] - p.ratings[b])[0]];
}

/** Other clubs choose when a player has no focus yet, and again at each camp. */
function letClubChoose(l: League, p: Player, age: number) {
  if (isForward(p) && p.clubId && p.clubId !== l.user && age < GROWN - 1) p.focus = clubFocus(p);
}

export function coaching(l: League, clubId: string | null, goalie: boolean) {
  const of = (role: Staff["role"]) =>
    l.staff.find((s) => s.clubId === clubId && s.role === role)?.rating ?? 45;
  return goalie ? of("Goalie coach") : of("Head coach") * 0.4 + of("Assistant coach") * 0.6;
}
/** Everyone ages differently: when the decline starts, how fast it goes and how early growth comes. */
export const ageing = (p: Player) => ({
  peak: 28.6 + trait(p.id, 1) * 4.5 + (p.position === "G" ? 1.5 : 0),
  fade: 0.65 + trait(p.id, 2) * 0.8,
  early: 0.7 + trait(p.id, 3) * 0.6,
});
/** Legs and strength go first. Reading the game and handling the puck last longest. */
const fades: Partial<Record<keyof Ratings, number>> = {
  skating: 1.5,
  physical: 1.2,
  shooting: 0.9,
  puck: 0.7,
  defence: 0.6,
  passing: 0.45,
  faceoffs: 0.2,
};
const GROWN = 28.5;
/** A rating after its quality has changed */
const raised = (rating: number, by: number, most: number = scale.most) =>
  ratingFor(Math.min(most, qualityOf(rating) + by));
/** Rating points for one point of quality at this level */
const step = (rating: number) =>
  (ratingFor(qualityOf(rating) + 1) - ratingFor(qualityOf(rating) - 1)) / 2;
/**
 * Young players close the gap to their ceiling by 28. How fast depends on their own timing, coaching,
 * ice time, form and morale. After their peak, skills fade.
 */
export function develop(l: League, months = 1) {
  const whole = (n: number) => Math.floor(n) + Number(roll(l) < n - Math.floor(n));
  const coach = new Map<string, number>();
  const taught = (id: string | null, goalie: boolean) => {
    const key = id + (goalie ? "g" : "s");
    if (!coach.has(key)) coach.set(key, coaching(l, id, goalie));
    return coach.get(key)!;
  };
  for (const p of Object.values(l.players)) {
    if (p.status === "retired") continue;
    const age = ageOf(l, p),
      ovr = overall(p),
      goalie = p.position === "G",
      forward = isForward(p),
      own = ageing(p);
    if (p.focus === "Balanced") letClubChoose(l, p, age);
    const staff = p.clubId ? 0.75 + taught(p.clubId, goalie) / 240 : 0.85;
    // Before 22 an early developer moves faster, and later the others catch up.
    const kind = forward ? timing[forwardKind(p)] : null,
      early = own.early + (kind?.early ?? 0);
    const pace = age < 22 ? early : 2 - early;
    const mood = 1 + ((p.morale ?? 60) - 60) * 0.004;
    const grow =
      age < GROWN - 1
        ? ((p.potential - ovr) / (Math.max(1, GROWN - age) * 12)) *
          staff *
          pace *
          // Most of the climb comes by 23, as in NHL 27.
          clamp(1.75 - (age - 18) * 0.14, 0.9, 1.75) *
          playing(l, p, age) *
          (1 + form(l, p) * 0.08) *
          mood *
          1.15 *
          months
        : 0;
    const past = Math.max(0, age - own.peak - (kind?.peak ?? 0));
    const fade = (Math.min(2.6, past * 0.4) * own.fade * months * step(ovr)) / 12;
    const focus = focusKeys[p.focus],
      share = forward && grow ? shares(p, age) : null;
    for (const k of Object.keys(p.ratings) as (keyof Ratings)[]) {
      if (goalie !== (k === "goaltending")) continue;
      const up =
        grow * (share ? share[k as Skill] : focus.length ? (focus.includes(k) ? 2 : 0.88) : 1);
      const moved = whole(up) - whole(fade * (fades[k] ?? 1));
      p.ratings[k] = clamp(p.ratings[k] + moved, 5, 99);
    }
  }
}
/** Regular games help a young player, with the club or its affiliate. Watching from the stands does not. */
function playing(l: League, p: Player, age: number) {
  if (age > 25) return 1;
  const games = l.stats[p.id]?.gp ?? 0,
    farm = l.affiliate.stats[p.id]?.gp ?? 0;
  if (p.status === "minors") return farm >= 5 ? 1.08 : 1;
  if (p.status !== "club") return 1;
  const most = Math.max(
    1,
    ...Object.values(l.stats)
      .slice(0, 60)
      .map((s) => s.gp),
  );
  if (most < 15) return 1;
  if (games + farm < most * 0.4 && group(p.position) !== "G") return 0.82;
  // Ten minutes a night on a fourth line teach less than the affiliate does, and twenty much more.
  if (isForward(p) && games >= 10)
    return clamp(1.06 + (l.stats[p.id].toi / games / 60 - 15) * 0.024, 0.92, 1.18);
  return 1.06;
}

/**
 * Chance each year that a young player with a low ceiling turns out to be a late bloomer. Raising the
 * ceilings at which it can happen was measured too: fourth lines climbed again. See LEAGUE_BEHAVIOUR.
 */
const blooms = 0.09;
/**
 * At camp ceilings are judged again. Most move a little until 24, and each year a few players break
 * out or stall. A good season makes a breakout more likely.
 */
export function reconsider(l: League) {
  const up: Player[] = [],
    down: Player[] = [];
  for (const p of Object.values(l.players)) {
    if (p.status === "retired" || p.status === "pool") continue;
    const age = ageOf(l, p),
      ovr = overall(p),
      shape = form(l, p);
    letClubChoose(l, p, age);
    if (age <= 24)
      p.potential = Math.round(
        Math.max(ovr, raised(p.potential, bell(l) * 1.9 - 0.55 + shape * 0.4)),
      );
    // Late bloomers. Many NHL regulars were late picks nobody expected much from at 18.
    if (age >= 19 && age <= 24 && promise(p) < scale.bloomFrom && roll(l) < blooms) {
      p.potential = Math.round(Math.max(ovr, raised(p.potential, 6 + roll(l) * 8, scale.bloomTo)));
      shift(l, p, 2);
      if (p.clubId === l.user) up.push(p);
      continue;
    }
    if (p.status !== "club" && p.status !== "minors") continue;
    const luck = roll(l);
    if (age <= 28 && luck < 0.045 + shape * 0.015) {
      const by = 2 + Math.floor(roll(l) * 3);
      p.potential = Math.max(ovr, Math.round(raised(p.potential, by)));
      shift(l, p, Math.min(by, qualityOf(p.potential) - qualityOf(ovr)));
      up.push(p);
    } else if (luck > 0.955 + shape * 0.01) {
      if (age <= 24)
        p.potential = Math.max(ovr, Math.round(raised(p.potential, -3 - Math.floor(roll(l) * 3))));
      else shift(l, p, -1 - Math.floor(roll(l) * (age >= 31 ? 3 : 2)));
      down.push(p);
    }
  }
  const list = (some: Player[]) => some.map((p) => `${p.name} (${overall(p)})`).join(", ");
  const mine = (some: Player[]) => some.filter((p) => p.clubId === l.user);
  if (mine(up).length || mine(down).length)
    tell(
      l,
      "Club",
      "Surprises at camp",
      [
        mine(up).length ? `Took a big step: ${list(mine(up))}.` : "",
        mine(down).length ? `Behind where you hoped: ${list(mine(down))}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
  const others = up.filter((p) => p.clubId !== l.user && quality(p) >= 82).slice(0, 8);
  if (others.length) tell(l, "League", "Breakout players", `${list(others)}.`);
}
/** `by` is in quality. Everyone moves by whole points. */
function shift(l: League, p: Player, by: number) {
  const now = overall(p),
    points = Math.round(raised(now, by) - now);
  for (const k of Object.keys(p.ratings) as (keyof Ratings)[])
    if ((p.position === "G") === (k === "goaltending"))
      p.ratings[k] = clamp(p.ratings[k] + points + Math.round(bell(l) * 0.4), 5, 99);
}
