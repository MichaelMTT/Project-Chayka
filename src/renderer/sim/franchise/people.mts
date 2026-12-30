import { ageOf, clubOf } from "./core.mts";
import { isYou, ageAt } from "./coach.mts";
import { trait } from "./form.mts";
import { aged, lookOf, type Look } from "./look.mts";
import type { League, Player, Staff } from "./types.mts";

/**
 * Who gets a drawn face: invented people, and the user's own coach. A real person without a photo keeps
 * the club's sweater or crest, because a drawn face would claim to be theirs.
 */
export type Portrait = { look: Look; age: number; field: string; trim: string; shirt?: string };

/** Tailored combinations of jacket, shirt and tie. These follow the person through trades,
 * independent of appearance, skill, team and age. No wardrobe data is stored in a save. */
const suits = [
  ["#182a45", "#f1f4fa", "#872642"],
  ["#303643", "#dceafa", "#284873"],
  ["#283951", "#f3f1eb", "#38615b"],
  ["#202730", "#eee9f2", "#5e386c"],
  ["#423c3c", "#f4f1e9", "#314f73"],
  ["#26384a", "#e2eff5", "#874334"],
  ["#3b4555", "#f3f5f9", "#452f57"],
  ["#1d2636", "#dde6f8", "#31598d"],
] as const;
export function suitFor(key: string) {
  const [field, shirt, trim] = suits[Math.floor(trait(key, 822) * suits.length)];
  return { field, shirt, trim };
}

const marked = new WeakMap<League["players"], boolean>();
/** Whether the career says who is real. One from an earlier version with a real roster does not. */
function says(l: League) {
  if (l.source.kind === "original") return true;
  let yes = marked.get(l.players);
  if (yes === undefined) {
    yes = Object.values(l.players).some((p) => p.real);
    marked.set(l.players, yes);
  }
  return yes;
}
const colours = (l: League, clubId: string | null) => {
  const c = clubId ? clubOf(l, clubId) : null;
  return { field: c?.field ?? "#3b4657", trim: c?.trim ?? "#c9ced6" };
};
const key = (l: League, id: string) => `${l.config.seed} ${id}`;

/** Generated players keep their portrait on becoming a pro, changing clubs or joining staff. */
export function portraitOf(l: League, p: Player): Portrait | null {
  if (p.real || !says(l)) return null;
  const k = key(l, p.id),
    age = ageOf(l, p);
  return { look: aged(lookOf(k), age, k), age, ...suitFor(k) };
}
export function staffPortrait(l: League, s: Staff): Portrait | null {
  if (isYou(s) && l.coach)
    return {
      look: l.coach.look,
      age: ageAt(l.coach.birth, l.date),
      ...colours(l, l.user),
    };
  const was = s.playerId ? l.players[s.playerId] : undefined;
  if (was) return portraitOf(l, was);
  // Real head coaches came with their name in careers that do not say who is real.
  if (s.real || !says(l)) return null;
  const k = key(l, s.id),
    age = 35 + Math.floor(trait(k, 795) * 30);
  return { look: aged(lookOf(k), age, k), age, ...suitFor(k) };
}
