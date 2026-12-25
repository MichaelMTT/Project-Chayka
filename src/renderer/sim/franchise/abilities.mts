import type { Ability, AbilityKey } from "../engine/contract.mts";
import { quality, bell, clamp, group, overall, roll, tell } from "./core.mts";
import { awardsOf, form, trait } from "./form.mts";
import type { League, Player, Ratings } from "./types.mts";
import { gifts } from "./scale.mts";

/**
 * Special abilities. The engine decides what they do in a game; this file decides who has them.
 * How many a player holds for his rating follows what NHL 27 rosters show. How they are won and
 * lost over the years is Project Chayka's own rule, because the game's is not known.
 */
type Kind = {
  name: string;
  about: string;
  who: string;
  /** Ratings that suit it */
  from: (keyof Ratings)[];
  /** Added to the fit, so some are rarer than others */
  rare?: number;
};
export const abilities: Record<AbilityKey, Kind> = {
  burst: {
    name: "Burst",
    about: "Skates faster than the rating says.",
    who: "CWD",
    from: ["skating"],
  },
  edges: {
    name: "Edge work",
    about: "Harder to check off the puck.",
    who: "CWD",
    from: ["skating", "puck"],
  },
  release: {
    name: "Quick release",
    about: "Wrist and snap shots beat goalies more often.",
    who: "CWD",
    from: ["shooting"],
  },
  cannon: {
    name: "Heavy shot",
    about: "Slap shots and one-timers beat goalies more often.",
    who: "CWD",
    from: ["shooting", "physical"],
    rare: 1,
  },
  net: {
    name: "Net-front touch",
    about: "Better on tips and rebounds.",
    who: "CW",
    from: ["physical", "shooting"],
  },
  tape: { name: "Tape to tape", about: "More accurate passes.", who: "CWD", from: ["passing"] },
  hands: {
    name: "Soft hands",
    about: "Keeps the puck when a defender reaches.",
    who: "CWD",
    from: ["puck"],
  },
  power: {
    name: "Power forward",
    about: "Wins loose pucks and shoots through pressure.",
    who: "CW",
    from: ["physical", "puck"],
  },
  draws: { name: "Faceoff ace", about: "Wins more draws.", who: "C", from: ["faceoffs"], rare: 2 },
  leader: {
    name: "Leader",
    about: "Linemates play better together.",
    who: "CWD",
    from: ["defence", "physical", "passing"],
    rare: 5,
  },
  hitter: {
    name: "Big hitter",
    about: "Hits more often and wins more of them.",
    who: "CWD",
    from: ["physical"],
  },
  stick: {
    name: "Active stick",
    about: "Takes away more pucks and passes.",
    who: "CWD",
    from: ["defence"],
    rare: 1,
  },
  block: {
    name: "Shot blocker",
    about: "Gets in front of more shots.",
    who: "CWD",
    from: ["defence", "physical"],
    rare: 1,
  },
  reflex: {
    name: "Reflexes",
    about: "Stops more of every kind of shot.",
    who: "G",
    from: ["goaltending"],
  },
  cross: { name: "Post to post", about: "Stops more one-timers.", who: "G", from: ["goaltending"] },
  smother: {
    name: "Smother",
    about: "Covers more pucks and gives fewer rebounds.",
    who: "G",
    from: ["goaltending"],
  },
};
export const abilityKeys = Object.keys(abilities) as AbilityKey[];
export const tierNames = ["", "Bronze", "Silver", "Gold"];

/** Abilities a player of this quality usually has, 0 to 3 */
export const usual = (good: number) => clamp((good - gifts.from) * gifts.each, 0, 3);
/** Some have more than their rating suggests and some have none. */
const taste = (p: Player) => (trait(p.id, 21) - 0.5) * 2.2;
const usualTier = (good: number) => clamp(1.1 + (good - gifts.tierFrom) * gifts.tierEach, 1, 2.7);

/** The ability that suits the player best and is not held yet */
function next(p: Player): AbilityKey | undefined {
  const held = new Set(p.abilities?.map((a) => a.key));
  const kind = group(p.position),
    base = overall(p);
  return abilityKeys
    .filter((k) => abilities[k].who.includes(kind) && !held.has(k))
    .map((k) => {
      const { from, rare = 0 } = abilities[k];
      const fit = from.reduce((n, r) => n + p.ratings[r], 0) / from.length - base;
      return { k, fit: fit - rare + trait(p.id, abilityKeys.indexOf(k) + 40) * 9 };
    })
    .sort((a, b) => b.fit - a.fit)[0]?.k;
}
/** What a player brings into a new league. Uses only the player's own id, so it never changes. */
export function starting(p: Player): Ability[] {
  const ovr = quality(p),
    want = usual(ovr) + taste(p);
  const n = clamp(Math.floor(want + trait(p.id, 22)), 0, 3);
  const q = { ...p, abilities: [] as Ability[] };
  for (let i = 0; i < n; i++) {
    const key = next(q);
    if (!key) break;
    const tier = clamp(Math.round(usualTier(ovr) + (trait(p.id, 23 + i) - 0.5) * 1.9), 1, 3);
    q.abilities.push({ key, tier: tier as Ability["tier"] });
  }
  return q.abilities;
}
/**
 * Once a year. A good season or an award earns a new ability or a higher tier. A player whose level
 * has dropped slowly loses them.
 */
export function reviewAbilities(l: League) {
  const news: string[] = [],
    stars: string[] = [];
  for (const p of Object.values(l.players)) {
    if (p.status === "retired" || p.status === "pool") continue;
    if (!p.abilities) {
      p.abilities = starting(p);
      continue;
    }
    const ovr = quality(p),
      won = awardsOf(l, p.id, 1).length,
      shape = form(l, p);
    const want = usual(ovr) + taste(p) + shape * 0.25 + won * 0.6;
    const held = p.abilities.length,
      tiers = p.abilities.reduce((n, a) => n + a.tier, 0);
    let what = "";
    if (held < 3 && want > held + 0.6 && roll(l) < 0.3 + shape * 0.12 + won * 0.6) {
      const key = next(p);
      if (key) {
        p.abilities.push({ key, tier: 1 });
        what = `${p.name} earns ${abilities[key].name}`;
      }
    } else if (held && tiers / held < usualTier(ovr) + shape * 0.25 + won * 0.6 + bell(l) * 0.4) {
      const a = p.abilities.filter((x) => x.tier < 3).sort((x, y) => x.tier - y.tier)[0];
      if (a && roll(l) < 0.4 + won * 0.5) {
        a.tier++;
        what = `${p.name}: ${abilities[a.key].name} is now ${tierNames[a.tier].toLowerCase()}`;
      }
    } else if (held && (want < held - 1.1 || tiers / held > usualTier(ovr) + 1) && roll(l) < 0.45) {
      const a = [...p.abilities].sort((x, y) => x.tier - y.tier)[0];
      if (a.tier > 1) a.tier--;
      else p.abilities = p.abilities.filter((x) => x !== a);
      what = `${p.name}: ${abilities[a.key].name} fades`;
    }
    if (what && p.clubId === l.user) news.push(what);
    else if (won && what) stars.push(what);
  }
  if (news.length) tell(l, "Club", "Player abilities", news.join(". ") + ".");
  if (stars.length) tell(l, "League", "Award winners improve", stars.join(". ") + ".");
}
/** Tier points above or below what the rating alone suggests. Used for pay and trade value. */
export function extra(p: Player) {
  if (!p.abilities) return 0;
  const ovr = quality(p);
  return (
    (p.abilities.length - usual(ovr)) * 0.65 +
    (p.abilities.reduce((n, a) => n + a.tier, 0) - usual(ovr) * usualTier(ovr)) * 0.2
  );
}
