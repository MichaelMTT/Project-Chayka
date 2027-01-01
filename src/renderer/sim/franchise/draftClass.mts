import { availableAtDraft } from "./draftEligibility.mts";
import { group } from "./core.mts";
import type { League, Player } from "./types.mts";

export type Word = "Strong" | "Usual" | "Weak";
export type ClassView = {
  top: Word;
  depth: Word;
  positions: { name: string; word: Word }[];
};
/**
 * What is usual, measured over 600 classes of 248: the average potential of the first 32 and of the next
 * 64, and how many of each position have a potential of 82 or more. An eighth to a fifth of
 * all classes lie below the first number, and as many above the second.
 */
const usual = {
  top: [85.3, 89.3],
  depth: [71.3, 76],
  C: [3, 10],
  W: [5, 14],
  D: [6, 15],
  G: [2, 6],
} satisfies Record<string, [number, number]>;
const size = 248;
const names = { C: "Centres", W: "Wingers", D: "Defensemen", G: "Goalies" } as const;
const mean = (list: Player[]) =>
  list.reduce((n, p) => n + p.potential, 0) / Math.max(1, list.length);

/** The class of the next draft, with those already taken in it */
export const classOf = (l: League) =>
  Object.values(l.players).filter(
    (p) => availableAtDraft(l, p) || (p.status === "rights" && p.drafted?.year === l.season + 1),
  );
/** The numbers behind the words. They are true ratings, so pages show only the words. */
export function classNumbers(l: League) {
  const all = classOf(l).sort((a, b) => b.potential - a.potential),
    part = all.length / size,
    at = (n: number) => Math.round(n * part);
  const good = (kind: string) =>
    all.filter((p) => p.potential >= 82 && group(p.position) === kind).length /
    Math.max(0.01, part);
  return {
    top: mean(all.slice(0, at(32))),
    depth: mean(all.slice(at(32), at(96))),
    C: good("C"),
    W: good("W"),
    D: good("D"),
    G: good("G"),
  };
}
/**
 * What everyone in the game says about a draft class: how good its best and its next players are, and
 * where it is strong. It names no player and gives no ratings.
 */
export function classView(l: League): ClassView | null {
  if (!classOf(l).length) return null;
  const n = classNumbers(l);
  const word = (key: keyof typeof usual): Word =>
    n[key] < usual[key][0] ? "Weak" : n[key] > usual[key][1] ? "Strong" : "Usual";
  return {
    top: word("top"),
    depth: word("depth"),
    positions: (["C", "W", "D", "G"] as const).map((k) => ({ name: names[k], word: word(k) })),
  };
}
/** The same in a sentence or two */
export function classText(v: ClassView): string {
  const list = (word: Word) =>
    v.positions.filter((p) => p.word === word).map((p) => p.name.toLowerCase());
  const and = (a: string[]) =>
    a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
  const many = list("Strong"),
    few = list("Weak");
  const top = {
    Strong: "Strong at the top",
    Usual: "An ordinary first round",
    Weak: "Weak at the top",
  };
  const depth = {
    Strong: "with good depth",
    Usual: "with the usual depth",
    Weak: "with little depth",
  };
  const where = [
    many.length ? `many good ${and(many)}` : "",
    few.length ? `few good ${and(few)}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    `${top[v.top]}, ${depth[v.depth]}.` +
    (where ? ` ${where[0].toUpperCase()}${where.slice(1)}.` : "")
  );
}
