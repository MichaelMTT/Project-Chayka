import {
  quality,
  addDays,
  ageOf,
  clamp,
  clubName,
  clubOf,
  daysBetween,
  group,
  overall,
  roster,
  tell,
} from "./core.mts";
import { service, titles, trait } from "./form.mts";
import type { Clause, ClauseKind, League, Player } from "./types.mts";

/**
 * Contract clauses. A player can agree to one move without giving the clause up, so an answer is
 * kept beside the contract and names the club it is for.
 */
export const clauseNames: Record<ClauseKind, string> = {
  NMC: "No-movement clause",
  NTC: "No-trade clause",
  "M-NTC": "Modified no-trade clause",
};
/** A clause starts at this age. One signed earlier waits until the player reaches it. */
export const clauseAge = 27;
/** The clause that counts this season */
export function activeClause(l: League, p: Player): Clause | null {
  const c = p.contract?.clause;
  return c && (c.from ?? -Infinity) <= l.season ? c : null;
}
/** A no-movement clause also stops waivers and the affiliate. */
export const cannotMoveDown = (l: League, p: Player) => {
  const c = activeClause(l, p);
  return !!c && (c.kind === "NMC" || !!c.noMove);
};
export function clauseText(l: League, p: Player): string {
  const c = p.contract?.clause;
  if (!c) return "";
  const list =
    c.kind !== "M-NTC"
      ? ""
      : c.clubs
        ? `, blocks ${c.clubs.length} club${c.clubs.length === 1 ? "" : "s"}`
        : `, blocks ${c.size ?? "some"} clubs that are not recorded`;
  const later = (c.from ?? -Infinity) > l.season ? `, from ${c.from}` : "";
  return clauseNames[c.kind] + (c.noMove ? " with no movement" : "") + list + later;
}
const waiverDays = 14;
export const consent = (l: League, id: string, to: string) =>
  l.waives.find((w) => w.playerId === id && w.to === to);
/** Why a clause stops this move, or null when it does not. */
export function clauseStops(
  l: League,
  p: Player,
  to: string,
): "blocked" | "listed" | "unknown" | null {
  const c = activeClause(l, p);
  // Someone who asked to leave accepts any club.
  if (!c || p.request) return null;
  if (c.kind === "M-NTC" && c.clubs && !c.clubs.includes(to)) return null;
  const said = consent(l, p.id, to);
  if (said?.yes && l.date <= said.until) return null;
  return c.kind !== "M-NTC" ? "blocked" : c.clubs ? "listed" : "unknown";
}

export type Answer = { yes: boolean; score: number; reasons: { label: string; by: number }[] };
/** How a player feels about one move. The same question always gets the same answer. */
export function willing(l: League, p: Player, to: string): Answer {
  const reasons: Answer["reasons"] = [];
  const add = (label: string, by: number) =>
    void (Math.abs(by) >= 0.01 && reasons.push({ label, by }));
  const here = clubOf(l, p.clubId),
    there = clubOf(l, to),
    age = ageOf(l, p),
    mood = p.morale ?? 60;
  if (there.plan === "Contending")
    add(
      "The new club can win",
      here.plan === "Contending" ? 0.05 : age >= 30 && !titles(l, p) ? 0.45 : 0.25,
    );
  if (there.plan === "Rebuilding") add("The new club is rebuilding", age >= 28 ? -0.3 : -0.15);
  if (here.plan === "Rebuilding" && there.plan !== "Rebuilding")
    add("Wants out of a rebuild", 0.15);
  if (p.home === to) add("Going home", 0.35);
  if (p.home === p.clubId) add("Is home already", -0.25);
  add(mood < 60 ? "Unhappy here" : "Happy here", (60 - mood) * 0.01);
  const ahead = (id: string) =>
    roster(l, id).filter(
      (q) => q !== p && group(q.position) === group(p.position) && quality(q) > quality(p),
    ).length;
  const role = clamp((ahead(p.clubId!) - ahead(to)) * 0.05, -0.2, 0.2);
  add(role > 0 ? "A bigger role there" : "A smaller role there", role);
  if (service(p) >= 5) add("Settled with the club", -0.12);
  if (activeClause(l, p)?.kind === "M-NTC") add("The club is on the player's list", -0.1);
  add("Personality", (trait(p.id, 61) - 0.5) * 0.3 + (trait(p.id + to, 62) - 0.5) * 0.16);
  const score = reasons.reduce((n, r) => n + r.by, -0.2);
  return {
    yes: score > 0,
    score,
    reasons: reasons.sort((a, b) => Math.abs(b.by) - Math.abs(a.by)),
  };
}
/** Asks one of the user's players to accept a move to one club. The contract stays as it is. */
export function askToWaive(
  l: League,
  playerId: string,
  to: string,
): { league: League; answer: Answer; text: string } {
  const p = l.players[playerId];
  if (!p || p.clubId !== l.user) throw Error("Only your own players can be asked.");
  if (!clubOf(l, to) || to === l.user) throw Error("Choose the club the player would go to.");
  if (!clauseStops(l, p, to)) throw Error(`${p.name} does not have to agree to this move.`);
  const said = consent(l, playerId, to);
  if (said && daysBetween(said.date, l.date) < 30)
    throw Error(
      `${p.name} already said ${said.yes ? "yes, but that answer has run out" : "no"}. Ask again after ${addDays(said.date, 30)}.`,
    );
  const answer = willing(l, p, to),
    n = structuredClone(l),
    q = n.players[playerId];
  n.waives = n.waives.filter((w) => !(w.playerId === playerId && w.to === to));
  n.waives.push({
    playerId,
    to,
    yes: answer.yes,
    date: l.date,
    until: addDays(l.date, waiverDays),
  });
  if (!answer.yes) q.morale = Math.max(5, (q.morale ?? 60) - 3);
  const name = clubName(clubOf(l, to));
  const why = answer.reasons.find((r) => r.by > 0 === answer.yes && r.label !== "Personality");
  const text = answer.yes
    ? `${p.name} agrees to join ${name}. The answer holds for ${waiverDays} days and only for this club.`
    : `${p.name} will not go to ${name}.${why ? ` ${why.label}.` : ""}`;
  tell(n, "Trade", answer.yes ? `${p.name} would accept a move` : `${p.name} says no`, text, p.id);
  return { league: n, answer, text };
}

/** Clubs a player would rather not join. The list comes from the player, not from chance. */
export function noGoList(l: League, p: Player): string[] {
  const size = Math.max(2, Math.round(l.clubs.length * 0.31));
  const dread = (id: string) => {
    const c = clubOf(l, id);
    return (
      (c.plan === "Rebuilding" ? 0.5 : c.plan === "Contending" ? -0.3 : 0) +
      (p.home === id ? -2 : 0) +
      trait(p.id + id, 51)
    );
  };
  return l.clubs
    .map((c) => c.id)
    .filter((id) => id !== p.clubId)
    .sort((a, b) => dread(b) - dread(a) || a.localeCompare(b))
    .slice(0, size)
    .sort();
}
/** Builds the clause a deal promises. `starts` is the first season of the deal. */
export function makeClause(l: League, p: Player, kind: ClauseKind, starts = l.season): Clause {
  const from = starts + Math.max(0, clauseAge - ageOf(l, p) - (starts - l.season));
  return {
    kind,
    ...(kind === "M-NTC" && { clubs: noGoList(l, p) }),
    ...(from > l.season && { from }),
  };
}
/** Better players get stronger protection. */
export const usualClause = (p: Player): ClauseKind => {
  const v = quality(p) + (trait(p.id, 52) - 0.5) * 6;
  return v >= 89 ? "NMC" : v >= 86 ? "NTC" : "M-NTC";
};
/** Players hand in a new list each summer. A list that was never recorded stays unknown. */
export function newLists(l: League) {
  for (const p of Object.values(l.players)) {
    const c = p.contract?.clause;
    if (c?.kind === "M-NTC" && c.clubs && p.clubId) c.clubs = noGoList(l, p);
  }
  l.waives = [];
}
/** Commissioner tool: changes or removes a clause for good. A manager uses askToWaive instead. */
export function editClause(l: League, playerId: string, clause: Clause | null): League {
  if (!l.config.commissioner) throw Error("Turn on commissioner tools in Settings first.");
  const p = l.players[playerId];
  if (!p?.contract) throw Error("That player has no contract.");
  if (clause) {
    if (!(clause.kind in clauseNames)) throw Error("Choose a clause.");
    if (clause.clubs && clause.kind !== "M-NTC")
      throw Error("Only a modified no-trade clause has a list of clubs.");
    if (clause.clubs?.some((id) => !clubOf(l, id) || id === p.clubId))
      throw Error("The list names a club that cannot be blocked.");
  }
  const n = structuredClone(l),
    q = n.players[playerId];
  if (clause)
    q.contract!.clause = {
      ...clause,
      ...(clause.clubs && { clubs: [...new Set(clause.clubs)].sort() }),
    };
  else delete q.contract!.clause;
  n.waives = n.waives.filter((w) => w.playerId !== playerId);
  return n;
}
