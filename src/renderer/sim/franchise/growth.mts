import { ageOf, bell, clamp, group, overall, roll, tell, promise, quality } from "./core.mts";
import { form, trait } from "./form.mts";
import { activeMentor, mentorLean, mentorSkill } from "./mentors.mts";
import { lessons, skillAt, type Area } from "./specialities.mts";
import { ceilingFrom, declineWith, teach } from "./staff.mts";
import type { Focus, League, Player, Ratings } from "./types.mts";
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
// Skaters
type Skill = Exclude<keyof Ratings, "goaltending">;
type Shares = Partial<Record<Skill, number>>;
export type ForwardKind = "Skill" | "Power" | "Defensive" | "All-round";
export type DefenderKind = "Offensive" | "Defensive" | "Two-way";
const isForward = (p: Player) => "CW".includes(group(p.position));
const isDefender = (p: Player) => group(p.position) === "D";
/** How far a player's skills lie apart */
function spreadOf(r: Ratings, base: number) {
  const main = [r.skating, r.shooting, r.passing, r.puck, r.defence, r.physical];
  return Math.max(2, Math.sqrt(main.reduce((n, v) => n + (v - base) ** 2, 0) / main.length));
}
/**
 * What kind of forward a player is, read from the ratings, so it needs no saved field and can change
 * over a career. Strengths are measured against the player's own spread, as for abilities.
 */
export function forwardKind(p: Player): ForwardKind {
  const r = p.ratings,
    base = overall(p),
    spread = spreadOf(r, base);
  // Forwards are weaker at the last two, so less is enough to stand out there.
  const fits: [ForwardKind, number][] = [
    ["Skill", ((r.passing + r.puck) / 2 - base) / spread],
    ["Power", (r.physical - base) / spread + 0.1],
    ["Defensive", (r.defence - base) / spread + 0.2],
  ];
  const [first, second] = fits.sort((a, b) => b[1] - a[1]);
  return first[1] > 0.3 && first[1] - second[1] > 0.2 ? first[0] : "All-round";
}
/** How much better a defender is with the puck than without it */
const lean = ({ ratings: r }: Player) =>
  (r.shooting + r.passing + r.puck) / 3 - (r.defence + r.physical) / 2;
export type Kind = ForwardKind | DefenderKind;
/**
 * The kinds of all skaters in this league. Defenders are compared with the other defenders, because
 * supplied and invented lineups place their skills differently.
 */
export function kinds(l: League): (p: Player) => Kind | null {
  const every = Object.values(l.players).filter(isDefender),
    clubs = every.filter((p) => p.status === "club"),
    all = (clubs.length < 12 ? every : clubs).map(lean);
  const mean = all.reduce((n, v) => n + v, 0) / Math.max(1, all.length),
    sd = Math.max(1, Math.sqrt(all.reduce((n, v) => n + (v - mean) ** 2, 0) / all.length || 0));
  return (p) => {
    if (isForward(p)) return forwardKind(p);
    if (!isDefender(p)) return null;
    const by = (lean(p) - mean) / sd;
    return by > 0.6 ? "Offensive" : by < -0.6 ? "Defensive" : "Two-way";
  };
}
/** Shares of a skater's growth by skill. 1 is an even share. */
const bySpot: Record<"C" | "W" | "D", Shares> = {
  C: { passing: 1.1, defence: 1.1, faceoffs: 1.25, shooting: 0.9 },
  W: { shooting: 1.12, skating: 1.05, defence: 0.9, faceoffs: 0.5 },
  D: { defence: 1.1, physical: 1.05, shooting: 0.9, faceoffs: 0.3 },
};
/** What a position is ahead at by nature. It does not count as a strength that slows down. */
const natural: Record<"C" | "W" | "D", Shares> = { C: {}, W: {}, D: { defence: 5, physical: 3 } };
const byDefender: Record<DefenderKind, Shares> = {
  Offensive: { passing: 1.12, puck: 1.15, shooting: 1.15, defence: 0.92, physical: 0.85 },
  Defensive: { defence: 1.1, physical: 1.12, passing: 0.9, puck: 0.88, shooting: 0.85 },
  "Two-way": {},
};
const byForward: Record<ForwardKind, Shares> = {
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
/**
 * How fast each kind comes along before 22, how much of that is made up later (all of it unless
 * `late` says otherwise), and by how many years the decline starts later
 */
type Timing = { early: number; late?: number; peak: number };
const forwardTiming: Record<ForwardKind, Timing> = {
  Skill: { early: 0.06, peak: 0 },
  Power: { early: -0.1, peak: -0.6 },
  Defensive: { early: -0.03, peak: 0.6 },
  "All-round": { early: 0, peak: 0 },
};
/**
 * Defenders take longer. In the supplied NHL lineups 9% of the best quarter of defenders are under 25,
 * against 20% of the forwards, and they are 0.8 years older. That is one set of 686 players, so the
 * step is small.
 */
const defenderTiming: Record<DefenderKind, Timing> = {
  Offensive: { early: -0.06, late: 0.02, peak: -0.2 },
  Defensive: { early: -0.18, late: 0.08, peak: 0.4 },
  "Two-way": { early: -0.12, late: 0.04, peak: 0.1 },
};
const FOCUS = 2.2;
/**
 * How a skater's growth is divided. The overall grows as fast with every division, so neither the
 * kind of player nor the focus makes anyone better, only different.
 */
export function shares(
  p: Player,
  type: Kind,
  age: number,
  mentored?: Skill,
  lessonLean = 1.4,
): Record<Skill, number> {
  const spot = group(p.position) as "C" | "W" | "D",
    use = weights[spot],
    kind = isDefender(p) ? byDefender[type as DefenderKind] : byForward[type as ForwardKind],
    focus = focusKeys[p.focus],
    base = overall(p),
    late = clamp((age - 22) / 4, -1, 1);
  const out = {} as Record<Skill, number>;
  let sum = 0;
  for (const k of Object.keys(p.ratings) as (keyof Ratings)[]) {
    if (k === "goaltending") continue;
    // A skill far ahead of the rest, or close to the top, is harder to improve.
    const ahead =
      clamp(1 - (p.ratings[k] - base - (natural[spot][k] ?? 0) - 4) / 10, 0.15, 1) *
      clamp((99 - p.ratings[k]) / 12, 0.1, 1);
    out[k] =
      (bySpot[spot][k] ?? 1) *
      (kind[k] ?? 1) *
      (1 + (byAge[k] ?? 0) * late) *
      (focus.includes(k) ? FOCUS : 1) *
      ahead;
    if (k === mentored) out[k] *= lessonLean;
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
/**
 * What another club has a young skater work on. Mostly the weakest skill: when two in three trained their
 * strength, the kinds drifted three times as far apart as in the NHL lineups within ten years.
 */
export function clubFocus(p: Player, kind: Kind): Focus {
  const taste = trait(p.id, 61),
    strength = trait(p.id, 62) < 0.25;
  if (isDefender(p)) {
    if (kind === "Offensive" && strength) return taste < 0.6 ? "Playmaking" : "Shooting";
    if (kind === "Defensive" && !strength) return taste < 0.5 ? "Skating" : "Playmaking";
    if (kind !== "Two-way") return taste < 0.6 ? "Defence" : "Strength";
    return taste < 0.35
      ? "Skating"
      : taste < 0.65
        ? "Defence"
        : taste < 0.9
          ? "Playmaking"
          : "Strength";
  }
  if (strength) {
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

// Goalies
export type GoalieKind = "Late" | "Streaky" | "Steady";
/**
 * Goalies have one skill, so what sets them apart is when they arrive and how much they change from
 * year to year. It is fixed for each goalie and needs no saved field.
 */
export function goalieKind(p: Player): GoalieKind {
  const t = trait(p.id, 71);
  return t < 0.3 ? "Late" : t < 0.6 ? "Streaky" : "Steady";
}
/** From this age a club knows what kind of goalie it has. Before, nobody can tell. */
export const GOALIE_KNOWN = 23;
/**
 * `grown` is the age by which the ceiling is reached, `from` moves the years of fastest growth, and
 * `swing` is how far a season can lie from the goalie's level, in points of quality.
 */
const goalieTiming: Record<GoalieKind, Timing & { grown: number; from: number; swing: number }> = {
  Late: { early: -0.5, late: 0.1, peak: 0.5, grown: 31.5, from: 4, swing: 1 },
  Streaky: { early: 0, peak: 0, grown: 29, from: 0.5, swing: 3 },
  Steady: { early: 0, peak: 0, grown: 29, from: 0.5, swing: 0 },
};
/** How far from the usual level a goalie is this season. It averages out over a career. */
function swing(p: Player, season: number) {
  if (p.position !== "G") return 0;
  return Math.round((trait(p.id, 1000 + season) * 2 - 1) * goalieTiming[goalieKind(p)].swing);
}

/** Other clubs choose when a player has no focus yet, and again at each camp. */
function letClubChoose(l: League, p: Player, kind: Kind | null, age: number) {
  if (kind && p.clubId && p.clubId !== l.user && age < GROWN - 1) p.focus = clubFocus(p, kind);
}

/** How well a club teaches skaters or goalies. `on` narrows it to the lessons of one player. */
export function coaching(
  l: League,
  clubId: string | null,
  goalie: boolean,
  on: readonly Area[] = [],
) {
  if (goalie) return skillAt(l, clubId, "Goalie coach", on);
  return (
    skillAt(l, clubId, "Head coach", on) * teach.head +
    skillAt(l, clubId, "Assistant coach", on) * teach.assistant
  );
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
/** From this age a player is what he is. Late goalies improve for longer. */
export const settled = (p: Player) => (p.position === "G" && goalieKind(p) === "Late" ? 32 : 29);
/** Half of the players still have room above their likely level at 27 and 28 */
const lateRoom = (p: Player) => trait(p.id, 91) >= 0.5;
/** Points of quality between the likely level and the ceiling. The younger, the less is certain. */
function headroom(p: Player, age: number) {
  if (age >= settled(p) || (age >= 27 && !lateRoom(p))) return 0;
  return scale.above + trait(p.id, 92) * scale.spread + Math.max(0, JUDGED - age) * scale.unsure;
}
/** The level a player will probably reach */
export const likely = (l: League, p: Player) =>
  ageOf(l, p) >= settled(p) ? overall(p) : Math.max(overall(p), p.potential);
/** The best a player can still become, if everything goes right. Nobody grows past it after 24. */
export function ceilingOf(l: League, p: Player) {
  const room = headroom(p, ageOf(l, p)),
    level = likely(l, p);
  if (!room) return level;
  return Math.max(level, p.ceiling ?? Math.round(raised(p.potential, room)));
}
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
  const taught = (id: string | null, p: Player, age: number) => {
    const on = lessons(p, age),
      key = id + on.join();
    if (!coach.has(key)) coach.set(key, coaching(l, id, p.position === "G", on));
    return coach.get(key)!;
  };
  const trainers = new Map(
    l.clubs.map((c) => [c.id, declineWith(skillAt(l, c.id, "Trainer", ["older players"]))]),
  );
  const kindIn = kinds(l);
  const mentored = new Map<string, { skill: Skill; lean: number }>();
  // Use the mentor's ratings at the start of the update, regardless of player order.
  for (const p of Object.values(l.players)) {
    const mentor = activeMentor(l, p);
    const skill = mentor && mentorSkill(p, mentor);
    if (mentor && skill)
      mentored.set(p.id, {
        skill,
        lean: mentorLean(l, p, mentor, focusKeys[p.focus].includes(skill)),
      });
  }
  for (const p of Object.values(l.players)) {
    if (p.status === "retired") continue;
    const age = ageOf(l, p),
      ovr = overall(p),
      goalie = p.position === "G",
      kind = kindIn(p),
      own = ageing(p);
    if (p.focus === "Balanced") letClubChoose(l, p, kind, age);
    const staff = p.clubId ? 0.75 + taught(p.clubId, p, age) / teach.span : 0.85;
    // Before 22 an early developer moves faster, and later the others catch up.
    const net = goalie ? goalieTiming[goalieKind(p)] : null,
      time: Timing | null =
        net ?? (kind && (isDefender(p) ? defenderTiming : forwardTiming)[kind as "Defensive"]),
      early = time?.early ?? 0,
      grown = net?.grown ?? GROWN;
    const pace = age < 22 ? own.early + early : 2 - own.early + (time?.late ?? -early);
    const mood = 1 + ((p.morale ?? 60) - 60) * 0.004;
    const grow =
      age < grown - 1
        ? ((p.potential - ovr) / (Math.max(1, grown - age) * 12)) *
          staff *
          pace *
          // Most of the climb comes by 23, as in NHL 27.
          clamp(1.75 - (age - 18 - (net?.from ?? 0)) * 0.14, 0.9, 1.75) *
          playing(l, p, age) *
          (1 + form(l, p) * 0.08) *
          mood *
          1.15 *
          months
        : 0;
    const past = Math.max(0, age - own.peak - (time?.peak ?? 0));
    // A good trainer keeps older players fit for longer.
    const fit = trainers.get(p.clubId!) ?? 1;
    const fade = (Math.min(2.6, past * 0.4) * own.fade * fit * months * step(ovr)) / 12;
    const lesson = mentored.get(p.id);
    const share = kind && grow ? shares(p, kind, age, lesson?.skill, lesson?.lean) : null;
    for (const k of Object.keys(p.ratings) as (keyof Ratings)[]) {
      if (goalie !== (k === "goaltending")) continue;
      const up = grow * (share ? share[k as Skill] : 1);
      const moved = whole(up) - whole(fade * (fades[k] ?? 1));
      p.ratings[k] = clamp(p.ratings[k] + moved, 5, 99);
    }
  }
}
/** Average minutes a night. More teaches a young skater faster, less slower. */
const usualMinutes = (p: Player) => (isDefender(p) ? 19.5 : 15);
/** Days of a regular season */
const SEASON = 190;
/** Share of the season a player was hurt. Those games are not held against him. */
const hurtShare = (p: Player) => clamp((p.away ?? 0) / SEASON, 0, 1);
/** A whole season out costs a young player this share of a year's growth. */
const LOST = 0.25;
/** Last age at which it matters for growth where and how much somebody plays */
export const LEARNS_BY_PLAYING = 25;
/** What playing is worth to a young player: with the affiliate, by minutes a night, by share of starts */
export const affiliateTeaches = 1.08;
/**
 * What the AHL teaches one player. An average role is worth `affiliateTeaches`, a first line more and
 * a fourth line less, but the range is half that of the NHL. A goalie learns by starting.
 */
export function farmTeaches(l: League, p: Player) {
  const s = l.affiliate.stats[p.id];
  if (!s || s.gp < 5) return affiliateTeaches;
  if (p.position !== "G")
    return clamp(affiliateTeaches + (s.toi / s.gp / 60 - usualMinutes(p)) * 0.012, 1.01, 1.14);
  const played = l.affiliate.schedule.filter((g) => g.result && !g.series).length;
  if (!played) return affiliateTeaches;
  const share = (s.gp * l.clubs.length) / (played * 2);
  return clamp(0.99 + share * 0.18, 1, 1.14);
}
export const minutesTeach = (p: Player, minutes: number) =>
  clamp(1.06 + (minutes - usualMinutes(p)) * 0.024, 0.92, 1.18);
export const startsTeach = (share: number) => clamp(0.88 + share * 0.45, 0.88, 1.15);
/** Regular games help a young player, with the club or its affiliate. Watching from the stands does not. */
function playing(l: League, p: Player, age: number) {
  if (age > LEARNS_BY_PLAYING) return 1;
  const out = hurtShare(p);
  return deployed(l, p, 1 - out) * (1 - out * LOST);
}
/** `fit` is the share of the season the player could play. */
function deployed(l: League, p: Player, fit: number) {
  const games = l.stats[p.id]?.gp ?? 0,
    farm = l.affiliate.stats[p.id]?.gp ?? 0;
  if (p.status === "minors") return farm >= 5 ? farmTeaches(l, p) : 1;
  if (p.status !== "club") return 1;
  const most = Math.max(
    1,
    ...Object.values(l.stats)
      .slice(0, 60)
      .map((s) => s.gp),
  );
  if (most < 15) return 1;
  // A young goalie learns by playing. A backup who sees every fifth game would learn more on the farm.
  if (p.position === "G") return startsTeach((games + farm) / (most * Math.max(fit, 0.25)));
  if (fit < 0.25) return 1;
  if (games + farm < most * fit * 0.4) return 0.82;
  // Ten minutes a night on a fourth line, or fifteen on a third pair, teach less than the affiliate
  // does, and a first line or pair much more.
  if (games >= 10) return minutesTeach(p, l.stats[p.id].toi / games / 60);
  return 1.06;
}

/**
 * Chance each year that a young player with a low ceiling turns out to be a late bloomer. Raising the
 * ceilings at which it can happen was measured too: fourth lines climbed again. See LEAGUE_BEHAVIOUR.
 */
const blooms = 0.09;
/**
 * What a yearly review takes off a ceiling on average. The step for goalies keeps starters and backups
 * at their level for 30 seasons. At 0.8 starters fell by a point,
 * and at 0.6 by half a point once ceilings held older goalies back. J25 moved both, from 0.55 and 0.5,
 * so that its rules leave the league as strong as before.
 */
const REVIEW = { skater: 0.6, goalie: 0.68 } as const;
/**
 * Points of quality a ceiling moves by chance at a yearly review. It was 1.9 while learning was fixed
 * for life. More luck keeps as many surprises now that learning evens out over the years.
 */
const LUCK = 3.2;
/** Last age at which a ceiling is judged every year */
export const JUDGED = 24;
/** How quickly a player tends to learn, from -1 to 1. Fixed for each player. Scouts can tell. */
export const learning = (p: Player) => trait(p.id, 81) * 2 - 1;
/**
 * How quickly a player learns in one season. The tendency is half of it and the rest is new each year,
 * so nobody's path is settled at 18. It follows from the player and the season and is not saved.
 */
export const learnsIn = (p: Player, season: number) =>
  clamp(learning(p) * 0.5 + (trait(p.id, 5000 + season) * 2 - 1) * 0.85, -1, 1);
export type Reason = { text: string; by: number };
/**
 * Why a young player's ceiling will move at the next camp, in points of quality, the strongest reason
 * first. The yearly loss that everyone has is not a reason.
 */
export function outlooks(
  l: League,
  opinion: (p: Player) => { learns: number; peak: number } = (p) => ({
    learns: learnsIn(p, l.season),
    peak: p.potential,
  }),
): (p: Player) => Reason[] {
  const most = (book: League["stats"]) =>
    Object.values(book).reduce((n, s) => Math.max(n, s.gp), 0);
  const club = most(l.stats),
    farm = most(l.affiliate.stats),
    coach = new Map<string, number>();
  const raises = (p: Player) => {
    const on = lessons(p, ageOf(l, p)),
      key = p.clubId + on.join();
    if (!coach.has(key)) coach.set(key, ceilingFrom(l, p.clubId, p.position === "G", on));
    return coach.get(key)!;
  };
  return (p) => {
    if (ageOf(l, p) > JUDGED) return [];
    const out: Reason[] = [],
      add = (by: number, up: string, down: string) => {
        if (Math.abs(by) >= 0.05) out.push({ text: by > 0 ? up : down, by });
      };
    // The last points below the top are the hardest, even for the quickest learner.
    const { learns, peak } = opinion(p);
    const room = learns > 0 ? clamp((scale.most - peak) / 12, 0, 1) : 1;
    add(learns * room * scale.learning, "learned quickly", "learned slowly");
    add(form(l, p) * 0.4, "had a strong season", "had a weak season");
    if (p.status === "club" || p.status === "minors") {
      const by = raises(p);
      if (p.position === "G") add(by, "has a good goalie coach", "has a weak goalie coach");
      else add(by, "has good coaches", "has weak coaches");
    }
    const hurt = hurtShare(p),
      fit = Math.max(0.25, 1 - hurt);
    if (hurt >= 0.2) add(-0.6 * hurt, "", "lost time to injury");
    // Shares of the games a player was fit for, so a call-up from the affiliate counts for both.
    const line = l.stats[p.id],
      above = club >= 20 ? (line?.gp ?? 0) / (club * fit) : 0,
      below = farm >= 20 ? (l.affiliate.stats[p.id]?.gp ?? 0) / (farm * fit) : 0;
    const known = p.status === "club" ? club >= 20 : p.status === "minors" && farm >= 20;
    // Goalies share the net, so half as many games are a full season for them.
    const full = p.position === "G" ? 0.5 : 1;
    if (known) {
      if (above >= 0.6 * full) add(0.4, "played regularly in the league", "");
      else if (above + below < 0.3 * full && hurt < 0.75) add(-0.8, "", "hardly played");
      if (p.position !== "G" && line?.toi && line.gp >= 20)
        add(
          clamp((line.toi / line.gp / 60 - usualMinutes(p)) * 0.06, -0.3, 0.4),
          "had a big role",
          "had a small role",
        );
    }
    return out.sort((a, b) => Math.abs(b.by) - Math.abs(a.by));
  };
}
/** What the next camp will probably do to a ceiling, with the loss everyone has taken off */
export function trend(p: Player, reasons: Reason[]): "Rising" | "Steady" | "Falling" {
  const by =
    reasons.reduce((n, r) => n + r.by, 0) - (p.position === "G" ? REVIEW.goalie : REVIEW.skater);
  return by > 0.35 ? "Rising" : by < -0.95 ? "Falling" : "Steady";
}
/**
 * At camp ceilings are judged again. Until 24 they move for the reasons above and a little by chance,
 * and each year a few players break out or stall. Good seasons and quick learning make a breakout likelier.
 */
export function reconsider(l: League) {
  const up: Player[] = [],
    down: Player[] = [],
    kindIn = kinds(l),
    why = outlooks(l),
    said = new Map<string, string>();
  for (const p of Object.values(l.players)) {
    if (p.status === "retired" || p.status === "pool") continue;
    const age = ageOf(l, p),
      ovr = overall(p),
      shape = form(l, p),
      reasons = why(p),
      quick = age <= JUDGED ? learnsIn(p, l.season) : 0;
    const say = (by: 1 | -1) => {
      const r = reasons.find((x) => x.by * by >= 0.3);
      if (r) said.set(p.id, r.text);
    };
    letClubChoose(l, p, kindIn(p), age);
    // A streaky goalie has better and worse years. The ceiling moves along, so nothing is lost.
    const by = swing(p, l.season) - swing(p, l.season - 1);
    if (by && age > 20) {
      const now = p.ratings.goaltending;
      p.ratings.goaltending = Math.round(clamp(raised(now, by), 5, 99));
      p.potential = clamp(p.potential + p.ratings.goaltending - now, 5, 99);
      if (p.ceiling) p.ceiling = clamp(p.ceiling + p.ratings.goaltending - now, 5, 99);
    }
    if (age <= JUDGED)
      p.potential = Math.round(
        Math.max(
          ovr,
          raised(
            p.potential,
            bell(l) * LUCK -
              (p.position === "G" ? REVIEW.goalie : REVIEW.skater) +
              reasons.reduce((n, r) => n + r.by, 0),
          ),
        ),
      );
    // Late bloomers. Many NHL regulars were late picks nobody expected much from at 18.
    if (
      age >= 19 &&
      age <= JUDGED &&
      promise(p) < scale.bloomFrom &&
      roll(l) < blooms * (1 + quick)
    ) {
      p.potential = Math.round(Math.max(ovr, raised(p.potential, 6 + roll(l) * 8, scale.bloomTo)));
      shift(l, p, 2);
      say(1);
      if (p.clubId === l.user) up.push(p);
      continue;
    }
    if (p.status !== "club" && p.status !== "minors") continue;
    const luck = roll(l);
    const top = ceilingOf(l, p),
      grownUp = age > JUDGED;
    if (grownUp && !headroom(p, age)) delete p.ceiling;
    // After 24 only players with room can break out, so the few who have it late do so more often.
    const chance = !grownUp
      ? 0.045
      : top <= p.potential
        ? 0
        : age >= 27
          ? scale.lateBreakout
          : scale.breakout;
    if (age <= 28 && chance && luck < chance + shape * 0.015 + quick * 0.02) {
      const by = 2 + Math.floor(roll(l) * 3);
      p.potential = Math.max(ovr, Math.round(raised(p.potential, by)));
      if (grownUp) {
        p.ceiling = top;
        p.potential = Math.min(p.potential, top);
      }
      shift(l, p, Math.min(by, qualityOf(p.potential) - qualityOf(ovr)));
      // Each rating moves with a little luck, which must not carry a player over his ceiling.
      if (grownUp && overall(p) > top)
        for (const k of Object.keys(p.ratings) as (keyof Ratings)[])
          if ((p.position === "G") === (k === "goaltending"))
            p.ratings[k] = Math.max(5, p.ratings[k] - 1);
      say(1);
      up.push(p);
    } else if (luck > 0.955 + shape * 0.01 + quick * 0.02) {
      if (age <= JUDGED)
        p.potential = Math.max(ovr, Math.round(raised(p.potential, -3 - Math.floor(roll(l) * 3))));
      else shift(l, p, -1 - Math.floor(roll(l) * (age >= 31 ? 3 : 2)));
      say(-1);
      down.push(p);
    }
  }
  const list = (some: Player[]) =>
    some
      .map((p) => `${p.name} (${overall(p)}${said.has(p.id) ? `, ${said.get(p.id)}` : ""})`)
      .join(", ");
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
