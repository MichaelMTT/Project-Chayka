import { ageOf, clubName, hit } from "./core.mts";
import { bidFor, canTalk, payroll, restricted } from "./market.mts";
import { moraleOf } from "./morale.mts";
import { atPosition, type PositionFilter } from "./positions.mts";
import { visibleOverall } from "./viewerKnowledge.mts";
import { rolesAt } from "./tradeRole.mts";
import type { League, Player } from "./types.mts";
import { wantsOf, wantText, type Want } from "./wants.mts";

/**
 * What a list can be filtered by, and how. Every filter narrows the list: they always all apply.
 * Nothing here may use what the user cannot know, such as the ratings of a draft prospect.
 */
export type Choice<T> = { id: string; name: string; fits: (row: T) => boolean };
export type Facet<T> = {
  key: string;
  label: string;
  /** The words for no filter */
  any: string;
  /** What the list starts with, where no filter would mislead. Clear goes back to it. */
  usual?: string;
  choices: Choice<T>[];
};
/** One question with a yes: a button beside the menus */
export type Quick<T> = { key: string; name: string; title: string; fits: (row: T) => boolean };
export type Kit<T> = {
  /** The text the search looks in */
  search?: (row: T) => string;
  facets?: Facet<T>[];
  quick?: Quick<T>[];
};
export type Picked = Record<string, string>;
export type Active = {
  key: string;
  name: string;
  /** Rows that only this one hides */ hides: number;
};
export type Sifted<T> = {
  rows: T[];
  active: Active[];
  /** Rows a choice would leave, with every other filter as it is */
  left: (key: string, id: string) => number;
  /** How many rows a choice fits when it is the only filter */
  all: (key: string, id: string) => number;
};

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
/** Whether a name contains what was typed, whatever the accents and capitals */
export const matches = (s: string, q: string) => plain(s).includes(plain(q));

const SEARCH = "search",
  YES = "yes";
/** What is chosen in a menu. A choice the list no longer has counts as none. */
export const chosenIn = <T,>(f: Facet<T>, picked: Picked) => {
  const v = picked[f.key] ?? f.usual ?? "";
  return !v || f.choices.some((c) => c.id === v) ? v : (f.usual ?? "");
};

export function sift<T>(list: T[], kit: Kit<T>, picked: Picked): Sifted<T> {
  const facets = kit.facets ?? [],
    quick = kit.quick ?? [],
    q = (picked[SEARCH] ?? "").trim();
  const groups = [
    ...facets.map((f) => ({ key: f.key, choices: f.choices, chosen: chosenIn(f, picked) })),
    ...quick.map((x) => ({
      key: x.key,
      choices: [{ id: YES, name: x.name, fits: x.fits }],
      chosen: picked[x.key] === YES ? YES : "",
    })),
  ];
  const left = new Map<string, number>(),
    all = new Map<string, number>(),
    hides = new Map<string, number>(),
    rows: T[] = [];
  const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const row of list) {
    const fits = groups.map((g) => new Set(g.choices.filter((c) => c.fits(row)).map((c) => c.id)));
    const fails = groups.filter((g, i) => g.chosen && !fits[i].has(g.chosen)).map((g) => g.key);
    if (q && kit.search && !matches(kit.search(row), q)) fails.push(SEARCH);
    if (!fails.length) rows.push(row);
    if (fails.length === 1) add(hides, fails[0]);
    groups.forEach((g, i) => {
      // A row counts for a menu when nothing but that menu hides it.
      const counts = !fails.length || (fails.length === 1 && fails[0] === g.key);
      if (counts) add(left, g.key + "\n");
      for (const id of fits[i]) {
        add(all, g.key + "\n" + id);
        if (counts) add(left, g.key + "\n" + id);
      }
    });
  }
  const active: Active[] = [];
  if (q && kit.search) active.push({ key: SEARCH, name: `“${q}”`, hides: hides.get(SEARCH) ?? 0 });
  groups.forEach((g, i) => {
    const usual = facets[i]?.usual ?? "";
    if (g.chosen === usual) return;
    const name = g.choices.find((c) => c.id === g.chosen)?.name ?? facets[i].any;
    active.push({ key: g.key, name, hides: hides.get(g.key) ?? 0 });
  });
  return {
    rows,
    active,
    left: (key, id) => left.get(key + "\n" + id) ?? 0,
    all: (key, id) => all.get(key + "\n" + id) ?? 0,
  };
}

// What people look for in a player
type Has = { p: Player };
const spots: [PositionFilter, string][] = [
  ["F", "Forwards"],
  ["C", "Centres"],
  ["W", "Wingers"],
  ["LW", "Left wings"],
  ["RW", "Right wings"],
  ["D", "Defensemen"],
  ["LD", "Left defence"],
  ["RD", "Right defence"],
  ["G", "Goalies"],
];
export const byPosition = <T extends Has>(
  kind: "all" | "skaters" | "goalies" = "all",
): Facet<T> => ({
  key: "position",
  label: "Position",
  any: kind === "skaters" ? "All skaters" : "All positions",
  choices: spots
    .filter(([id]) => kind === "all" || (kind === "goalies") === (id === "G"))
    .map(([id, name]) => ({ id, name, fits: (r) => atPosition(r.p, id) })),
});
/** Ages overlap on purpose: "under 30" is one choice, not three. 27 is when a player can leave. */
export const byAge = <T extends Has>(l: League): Facet<T> => ({
  key: "age",
  label: "Age",
  any: "Any age",
  choices: [
    ...[23, 27, 30].map((n) => ({
      id: "u" + n,
      name: "Under " + n,
      fits: (r: T) => ageOf(l, r.p) < n,
    })),
    { id: "o30", name: "30 or older", fits: (r) => ageOf(l, r.p) >= 30 },
  ],
});
export const byPrice = <T,>(label: string, price: (row: T) => number | null): Facet<T> => ({
  key: "price",
  label,
  any: "Any price",
  choices: [
    ...[1, 3, 6].map((n) => ({
      id: "u" + n,
      name: `Under $${n}M`,
      fits: (r: T) => {
        const v = price(r);
        return v !== null && v < n * 1e6;
      },
    })),
    { id: "o6", name: "$6M or more", fits: (r) => (price(r) ?? 0) >= 6e6 },
  ],
});
export const byHit = <T extends Has>() =>
  byPrice<T>("Cap hit", (r) => (r.p.contract ? hit(r.p) : null));
export const byContract = <T extends Has>(): Facet<T> => ({
  key: "contract",
  label: "Contract",
  any: "Any contract",
  choices: [
    { id: "last", name: "Last season", fits: (r) => r.p.contract?.years === 1 },
    { id: "some", name: "2 or 3 seasons", fits: (r) => [2, 3].includes(r.p.contract?.years ?? 0) },
    { id: "long", name: "4 seasons or more", fits: (r) => (r.p.contract?.years ?? 0) >= 4 },
    { id: "ahl", name: "AHL only", fits: (r) => !!r.p.ahlDeal },
    { id: "none", name: "Unsigned", fits: (r) => !r.p.contract && !r.p.ahlDeal },
  ],
});
/** Where the player would stand at a club, by overall alone */
export const byRole = <T extends Has>(l: League, clubId = l.user): Facet<T> => {
  const role = rolesAt(l, clubId, (p) => visibleOverall(l, p));
  return {
    key: "role",
    label: "In your lineup",
    any: "Any role",
    choices: [
      { id: "1", name: "First line or pair", fits: (r) => role(r.p).unit === 1 },
      { id: "2", name: "Second or better", fits: (r) => role(r.p).unit <= 2 },
      {
        id: "in",
        name: "Would dress",
        fits: (r) => !["Unconfirmed", "Extra"].includes(role(r.p).text),
      },
    ],
  };
};
export const byClub = <T,>(
  l: League,
  at: (row: T) => string | null | undefined | string[],
): Facet<T> => ({
  key: "club",
  label: "Club",
  any: "All clubs",
  choices: clubsOf(l).map(({ id, name }) => ({
    id,
    name: id === l.user ? `Yours, ${name}` : name,
    fits: (r) => {
      const v = at(r);
      return Array.isArray(v) ? v.includes(id) : v === id;
    },
  })),
});
/** Yours first, then from A to Z, which is how people look for one */
export const clubsOf = (l: League) =>
  l.clubs
    .map((c) => ({ id: c.id, name: clubName(c) }))
    .sort(
      (a, b) => Number(b.id === l.user) - Number(a.id === l.user) || a.name.localeCompare(b.name),
    );
/** A choice for each thing a list has, from A to Z */
export const byWord = <T,>(
  key: string,
  label: string,
  any: string,
  list: T[],
  word: (row: T) => string | null | undefined,
): Facet<T> => ({
  key,
  label,
  any,
  choices: [...new Set(list.flatMap((r) => word(r) || []))]
    .sort((a, b) => a.localeCompare(b))
    .map((w) => ({ id: w, name: w, fits: (r) => word(r) === w })),
});
/** The two things that count most for the player */
export const byWant = <T extends Has>(l: League): Facet<T> => {
  const kept = new Map<string, Want[]>();
  const top = (p: Player) => {
    if (!kept.has(p.id))
      kept.set(
        p.id,
        wantsOf(l, p)
          .slice(0, 2)
          .map((w) => w.want),
      );
    return kept.get(p.id)!;
  };
  return {
    key: "want",
    label: "Looks for",
    any: "Looks for anything",
    choices: (Object.keys(wantText) as Want[]).map((w) => ({
      id: w,
      name: wantText[w],
      fits: (r) => top(r.p).includes(w),
    })),
  };
};
export const byStatus = <T extends Has>(l: League): Facet<T> => ({
  key: "status",
  label: "Becomes",
  any: "Restricted or not",
  choices: [
    { id: "r", name: "Restricted", fits: (r) => restricted(l, r.p) },
    { id: "u", name: "Unrestricted", fits: (r) => !restricted(l, r.p) },
  ],
});
export const byPlace = <T extends Has>(): Facet<T> => ({
  key: "place",
  label: "Plays",
  any: "Roster and affiliate",
  choices: [
    { id: "club", name: "Roster", fits: (r) => r.p.status === "club" },
    { id: "minors", name: "Affiliate", fits: (r) => r.p.status === "minors" },
    { id: "rights", name: "Unsigned", fits: (r) => r.p.status === "rights" },
  ],
});
/** Players your cap space can take now, for what they cost */
export const inBudget = <T,>(l: League, price: (row: T) => number): Quick<T> => {
  const { space } = payroll(l, l.user);
  return {
    key: "budget",
    name: "Fits your cap",
    title: "Costs no more than the cap space you have now",
    fits: (r) => price(r) <= space,
  };
};
export const hasOffer = <T extends Has>(l: League): Quick<T> => ({
  key: "offer",
  name: "Has an offer",
  title: "Another club has made an offer, so the player decides soon",
  fits: (r) => !!bidFor(l, r.p.id),
});
export const willTalk = <T extends Has>(l: League): Quick<T> => ({
  key: "talk",
  name: "Will talk",
  title: "Leaves out players who ended the talks with you",
  fits: (r) => !canTalk(l, r.p, l.user),
});
/** Below this a player is a worry. moodText calls the same players unhappy. */
const LOW = 45;
export const unhappy = <T extends Has>(): Quick<T> => ({
  key: "unhappy",
  name: "Unhappy",
  title: "Low morale, or asked for a trade",
  fits: (r) => !!r.p.request || moraleOf(r.p) < LOW,
});
