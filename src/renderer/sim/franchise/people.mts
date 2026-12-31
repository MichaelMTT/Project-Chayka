import { mainOf, isTryout } from "./affiliate.mts";
import { affiliateIdentity } from "./affiliateClubs.mts";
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

export type Sweater = Pick<Portrait, "field" | "trim">;

/** The AHL view swaps the roster statuses. Read the actual assignment from the main career.
 * Draft rights and Alpine placements without a recorded palette are not a team uniform. */
export function playingTeam(l: League, p: Player) {
  const main = mainOf(l);
  if (l.level && isTryout(p.id) && p.status === "club") {
    const team = l.clubs.find((c) => c.id === p.clubId);
    return team ?? null;
  }
  const player = l.level ? main.players[p.id] : p;
  if (player?.ahlDeal) {
    const team = main.clubs.find((c) => c.id === player.ahlDeal!.clubId);
    return team ? { id: team.id, ...affiliateIdentity(main, team) } : null;
  }
  if (!player?.contract || (player.status !== "club" && player.status !== "minors")) return null;
  const club = main.clubs.find((c) => c.id === player.clubId);
  if (!club) return null;
  return player.status === "minors" ? { id: club.id, ...affiliateIdentity(main, club) } : club;
}

export function playerLook(
  seed: string,
  age: number,
  colours: Sweater | null,
  face: Look,
): Portrait {
  const look: Look = { ...face, wears: colours ? "Team sweater" : "Suit" };
  return { look, age, ...(colours ? { field: colours.field, trim: colours.trim } : suitFor(seed)) };
}

/** Version one. Keep legacy faces and edited GM looks unchanged. The frame of
 * the head varies together, while smaller features keep their own variation. */
export function prospectLook(k: string, age: number): Look {
  const base = lookOf(k);
  const frame = Math.round((trait(k, 901) + trait(k, 902) - 1) * 3);
  const cut = (v: number) => Math.min(5, Math.max(-5, v));
  base.width = cut(Math.round(base.width * 0.75) + frame);
  base.jaw = cut(Math.round(base.jaw * 0.75) + frame);
  base.chinWidth = cut(base.chinWidth + Math.sign(frame));
  base.cheeks = cut(base.cheeks - Math.sign(frame));
  // Allow the same range of longer styles across skin tones.
  const style = trait(k, 903);
  if (style < 0.12) base.hair = "Hockey flow";
  else if (style < 0.2) base.hair = "Swept back";
  else if (style < 0.27) base.hair = "Curly";
  else if (style < 0.31) base.hair = "Long";
  const look = aged(base, age, k);
  // Facial hair comes in at different ages. Keep the underlying sculpt fixed.
  const onset = 18 + Math.floor(trait(k, 904) * 4);
  if (age < onset) look.beard = "None";
  else if (age < onset + 2 && base.beard !== "None") look.beard = "Stubble";
  return look;
}

/** Recorded games supply their own colours even when the player has since moved. */
export function portraitOf(l: League, p: Player, game?: Sweater | null): Portrait | null {
  const generated = p.prospectFace === 1;
  if (p.real || (!generated && !says(l))) return null;
  const k = key(l, p.id),
    age = ageOf(l, p);
  return playerLook(
    k,
    age,
    game === undefined ? playingTeam(l, p) : game,
    generated ? prospectLook(k, age) : aged(lookOf(k), age, k),
  );
}
export function staffPortrait(l: League, s: Staff): Portrait | null {
  if (isYou(s) && l.coach)
    return {
      look: l.coach.look,
      age: ageAt(l.coach.birth, l.date),
      ...colours(l, l.user),
    };
  const was = s.playerId ? l.players[s.playerId] : undefined;
  if (was) return portraitOf(l, was, null);
  // Real head coaches came with their name in careers that do not say who is real.
  if (s.real || !says(l)) return null;
  const k = key(l, s.id),
    age = 35 + Math.floor(trait(k, 795) * 30);
  return { look: aged(lookOf(k), age, k), age, ...suitFor(k) };
}
