import { ageOf, clubOf } from "./core.mts";
import { isYou } from "./coach.mts";
import { trait } from "./form.mts";
import { aged, lookOf, type Look } from "./look.mts";
import type { League, Player, Staff } from "./types.mts";

/**
 * Who gets a drawn face: invented people, and the user's own coach. A real person without a photo keeps
 * the club's sweater or crest, because a drawn face would claim to be theirs.
 */
export type Portrait = { look: Look; age: number; field: string; trim: string };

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

/** Prospects and players without a club wear a suit, and everyone with a club or its affiliate its sweater. */
export function portraitOf(l: League, p: Player): Portrait | null {
  if (p.real || !says(l)) return null;
  const k = key(l, p.id),
    age = ageOf(l, p),
    plays = p.status === "club" || p.status === "minors";
  return {
    look: aged(lookOf(k, plays ? "Team sweater" : "Suit"), age, k),
    age,
    ...colours(l, p.clubId),
  };
}
export function staffPortrait(l: League, s: Staff): Portrait | null {
  if (isYou(s) && l.coach)
    return {
      look: l.coach.look,
      age: +l.date.slice(0, 4) - +l.coach.birth.slice(0, 4),
      ...colours(l, l.user),
    };
  const was = s.playerId ? l.players[s.playerId] : undefined;
  if (was) {
    const drawn = portraitOf(l, was);
    return drawn && { ...drawn, look: { ...drawn.look, wears: "Suit" }, ...colours(l, s.clubId) };
  }
  // Real head coaches came with their name in careers that do not say who is real.
  if (s.real || !says(l)) return null;
  const k = key(l, s.id),
    age = 35 + Math.floor(trait(k, 795) * 30);
  return { look: aged(lookOf(k, "Suit"), age, k), age, ...colours(l, s.clubId) };
}
