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
  /**
   * How far the ratings have to stand out before it suits a centre, winger or defender. Higher is
   * rarer. In the player's own spread, see `fit`. Left out means 0.
   */
  rare?: Partial<Record<"C" | "W" | "D", number>>;
};
export const abilities: Record<AbilityKey, Kind> = {
  burst: {
    name: "Burst",
    about: "Skates faster than the rating says.",
    who: "CWD",
    from: ["skating"],
    rare: { D: 0.2 },
  },
  edges: {
    name: "Edge work",
    about: "Harder to check off the puck.",
    who: "CWD",
    from: ["skating", "puck"],
    rare: { C: 0.2, W: 0.2, D: 0.2 },
  },
  release: {
    name: "Quick release",
    about: "Wrist and snap shots beat goalies more often.",
    who: "CWD",
    from: ["shooting"],
    rare: { C: 0.3, D: 1.3 },
  },
  cannon: {
    name: "Heavy shot",
    about: "Slap shots and one-timers beat goalies more often.",
    who: "CWD",
    from: ["shooting", "physical"],
    rare: { C: 0.8, W: 0.4, D: 0.3 },
  },
  net: {
    name: "Net-front touch",
    about: "Better on tips and rebounds.",
    who: "CW",
    from: ["physical", "shooting"],
    rare: { C: 0.6 },
  },
  tape: {
    name: "Tape to tape",
    about: "More accurate passes.",
    who: "CWD",
    from: ["passing"],
    rare: { C: 0.3, W: 0.5, D: 0.35 },
  },
  hands: {
    name: "Soft hands",
    about: "Keeps the puck when an opponent reaches.",
    who: "CWD",
    from: ["puck"],
    rare: { D: 0.3 },
  },
  power: {
    name: "Power forward",
    about: "Wins loose pucks and shoots through pressure.",
    who: "CW",
    from: ["physical", "puck"],
    rare: { C: 0.6 },
  },
  draws: { name: "Faceoff ace", about: "Wins more draws.", who: "C", from: ["faceoffs"] },
  leader: {
    name: "Leader",
    about: "Linemates play better together.",
    who: "CWD",
    from: ["defence", "physical", "passing"],
    rare: { C: 0.5, W: 0.5, D: 0.7 },
  },
  hitter: {
    name: "Big hitter",
    about: "Hits more often and wins more of them.",
    who: "CWD",
    from: ["physical"],
    rare: { C: 0.5, W: 0.1 },
  },
  stick: {
    name: "Active stick",
    about: "Takes away more pucks and passes.",
    who: "CWD",
    from: ["defence"],
    rare: { C: 0.3, W: 0.5, D: 0.3 },
  },
  block: {
    name: "Shot blocker",
    about: "More likely to block a shot when already in its shooting lane.",
    who: "CWD",
    from: ["defence", "physical"],
    rare: { C: 0.9, W: 0.9, D: 0.6 },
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
    about:
      "More likely to cover the puck after a save and less likely to leave a dangerous rebound.",
    who: "G",
    from: ["goaltending"],
  },
};
export const abilityKeys = Object.keys(abilities) as AbilityKey[];
export const tierNames = ["", "Bronze", "Silver", "Gold"];

/** Expected count for rarity and valuation. Individual players can exceed this average. */
export const usual = (good: number) => clamp((good - gifts.from) * gifts.each, 0, 3);
/** Some have more than their rating suggests and some have none. */
const taste = (p: Player) => (trait(p.id, 21) - 0.5) * 2.2;
const usualTier = (good: number) => clamp(1.1 + (good - gifts.tierFrom) * gifts.tierEach, 1, 2.7);

const skills = ["skating", "shooting", "passing", "puck", "defence", "physical"] as const;
/**
 * Faceoffs do not count towards the spread, because wingers and defenders hardly take any. From this
 * rating on a centre stands out, up to `most`, so centres with very high ones do not all choose it.
 */
const draws = { from: 84, span: 4, most: 0.7 };
/**
 * How well an ability suits a player: own strengths, what the position needs and a little luck.
 * Strengths are measured against the player's own spread, so they also show when the ratings are
 * close together.
 */
export function fit(p: Player, key: AbilityKey) {
  const { from, rare } = abilities[key],
    kind = group(p.position),
    luck = trait(p.id, abilityKeys.indexOf(key) + 40);
  if (kind === "G") return luck;
  const base = overall(p);
  const spread = Math.max(
    2,
    Math.sqrt(skills.reduce((n, k) => n + (p.ratings[k] - base) ** 2, 0) / skills.length),
  );
  const strength =
    key === "draws"
      ? Math.min(draws.most, (p.ratings.faceoffs - draws.from) / draws.span)
      : // Being good at two things at once is less common than at one.
        from.reduce((n, k) => n + p.ratings[k] - base, 0) / Math.sqrt(from.length) / spread;
  return strength - (rare?.[kind as "C" | "W" | "D"] ?? 0) + luck;
}
/** Eligible abilities in order of fit, excluding those already held at annual review. */
function ranked(p: Player, existing: Ability[]): AbilityKey[] {
  const held = new Set(existing.map((a) => a.key)),
    kind = group(p.position);
  return abilityKeys
    .filter((k) => abilities[k].who.includes(kind) && !held.has(k))
    .map((k) => ({ k, fit: fit(p, k) }))
    .sort((a, b) => b.fit - a.fit)
    .map(({ k }) => k);
}
/** What a player brings into a new league. Uses only the player's own id, so it never changes. */
export function starting(p: Player): Ability[] {
  const ovr = quality(p),
    want = usual(ovr) + taste(p);
  const n = Math.max(0, Math.floor(want + trait(p.id, 22)));
  if (!n) return [];
  const keys = ranked(p, []).slice(0, n);
  // The highest tier goes to what suits the player best.
  const tiers = keys
    .map((_, i) => clamp(Math.round(usualTier(ovr) + (trait(p.id, 23 + i) - 0.5) * 1.9), 1, 3))
    .sort((a, b) => b - a);
  return keys.map((key, i) => ({ key, tier: tiers[i] as Ability["tier"] }));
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
    const key = want > held + 0.6 ? ranked(p, p.abilities)[0] : undefined;
    if (key && roll(l) < 0.3 + shape * 0.12 + won * 0.6) {
      p.abilities.push({ key, tier: 1 });
      what = `${p.name} earns ${abilities[key].name}`;
    } else if (held && tiers / held < usualTier(ovr) + shape * 0.25 + won * 0.6 + bell(l) * 0.4) {
      const a = p.abilities
        .filter((x) => x.tier < 3)
        .sort((x, y) => x.tier - y.tier || fit(p, y.key) - fit(p, x.key))[0];
      if (a && roll(l) < 0.4 + won * 0.5) {
        a.tier++;
        what = `${p.name}: ${abilities[a.key].name} is now ${tierNames[a.tier].toLowerCase()}`;
      }
    } else if (held && (want < held - 1.1 || tiers / held > usualTier(ovr) + 1) && roll(l) < 0.45) {
      // Of two at the same tier, the one that suits the player least goes first.
      const a = [...p.abilities].sort(
        (x, y) => x.tier - y.tier || fit(p, x.key) - fit(p, y.key),
      )[0];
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
