import type { League, StaffRole } from "./types.mts";

/** The usual rating of anyone on a club's staff. At this rating nobody is better or worse off. */
export const AVERAGE = 66;
/** Whoever stands in while a post is empty */
export const STAND_IN = 45;
export const ratingOf = (l: League, clubId: string | null, role: StaffRole) =>
  l.staff.find((s) => s.clubId === clubId && s.role === role)?.rating ?? STAND_IN;

/** How much of a skater's coaching comes from each of the two */
export const teach = { head: 0.4, assistant: 0.6, span: 240 } as const;
/** Points of quality a year that a head coach moves a young skater's ceiling, for one rating point */
const CEILING = 0.012;
/** Share by which a trainer slows the decline of older players, for one rating point */
const DECLINE = 0.004;
export const ceilingFrom = (coach: number) => (coach - AVERAGE) * CEILING;
export const declineWith = (trainer: number) => 1 - (trainer - AVERAGE) * DECLINE;
/**
 * Goals against a game for one rating point of the goalie coach. Measured, not a rule: 400 pairs of games
 * on live 0.10.0 with 95 against 60 gave 0.35 ± 0.06 fewer. scripts/effects.mjs measures it again.
 */
const GOALS = 0.01;

/**
 * What a rating brings compared with another one, in words for the page. Only effects that are rules
 * or were measured are named.
 */
export function brings(role: StaffRole, rating: number, against = AVERAGE): string[] {
  const by = rating - against,
    out: string[] = [];
  const signed = (v: number, digits = 0) => {
    const n = Math.abs(v).toFixed(digits);
    return Number(n) ? (v > 0 ? "+" : "−") + n : null;
  };
  const say = (v: string | null, text: string) => void (v && out.push(v + text));
  const percent = (v: number, noun: string, more: string, less: string) => {
    const n = Math.round(Math.abs(v) * 100);
    if (n) out.push(`${noun} ${n}% ${v > 0 ? more : less}`);
  };
  // Growth is 0.75 + rating / span, about 1.025 with average coaching.
  const growth = (share: number) => ((by * share) / teach.span / 1.025) * 100;
  if (role === "Head coach") {
    say(signed(by * CEILING, 1), " potential a year");
    say(signed(growth(teach.head)), "% growth");
    say(signed(by * 0.2), " morale");
  } else if (role === "Assistant coach") say(signed(growth(teach.assistant)), "% growth");
  else if (role === "Goalie coach") {
    say(signed(-by * GOALS, 2), " goals against");
    say(signed(growth(1)), "% growth");
  } else if (role === "Trainer") {
    percent(by / 250 / (1.2 - AVERAGE / 250), "injuries", "shorter", "longer");
    percent(by * DECLINE, "decline", "slower", "faster");
  } else percent(by / AVERAGE, "scouts", "faster", "slower");
  return out;
}
