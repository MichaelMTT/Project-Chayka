import { clamp, clubName, clubOf, overall, tell, quality } from "./core.mts";
import { logConditionalSettlement, type SettlementStage } from "./transactions.mts";
import { conferenceOf, points, standings } from "./records.mts";
import type { Condition, League, Pick, PickTerms } from "./types.mts";
import { scoring } from "./scale.mts";

/**
 * Picks that change hands only if something happens. Until then the pick stays with its owner and
 * nobody can trade it.
 */
/** The season a condition made today is about */
export const conditionSeason = (l: League) =>
  l.season + Number(l.phase === "Draft" || l.phase === "Free agency");
export const protectedPlaces = (l: League) => Math.max(2, Math.round(l.clubs.length / 3.2));
const pickOf = (l: League, id: string) => l.picks.find((k) => k.id === id);
/** The same round a year later, which moves when a protected pick stays home */
export const laterPick = (l: League, k: Pick) =>
  l.picks.find((x) => x.original === k.original && x.round === k.round && x.year === k.year + 1);

export function termsText(l: League, t: PickTerms) {
  const who = l.players[t.subject]?.name ?? "the player";
  return t.kind === "playoffs"
    ? `if ${clubOf(l, t.subject).short} make the playoffs`
    : t.kind === "games"
      ? `if ${who} plays ${t.target} games`
      : t.kind === "points"
        ? `if ${who} gets ${t.target} points`
        : `top ${t.target} protected`;
}
const logistic = (v: number) => 1 / (1 + Math.exp(-v));
/** A club's guess at how likely it is, for judging a trade */
export function chance(l: League, t: PickTerms, k: Pick): number {
  if (t.kind === "playoffs" || t.kind === "lottery") {
    const table = standings(l).map((r) => r.clubId);
    const started = l.schedule.some((g) => g.result);
    const place = (id: string) =>
      started
        ? table.indexOf(id)
        : { Contending: 0.25, Building: 0.5, Rebuilding: 0.75 }[clubOf(l, id).plan] * table.length;
    return t.kind === "playoffs"
      ? clamp(
          logistic((l.config.playoffClubs - 0.5 - place(t.subject)) / (table.length / 9)),
          0.03,
          0.97,
        )
      : // The pick moves when it falls outside the protected places.
        clamp(
          logistic((table.length - t.target - 0.5 - place(k.original)) / (table.length / 9)),
          0.05,
          0.97,
        );
  }
  const p = l.players[t.subject];
  if (!p) return 0;
  const now = conditionSeason(l) === l.season ? l.stats[p.id] : undefined,
    last = now?.gp ? now : p.career.filter((s) => !s.playoffs).at(-1),
    left = now
      ? l.schedule.filter((g) => !g.result && !g.series && [g.home, g.away].includes(p.clubId!))
          .length
      : l.config.games;
  const games = (now?.gp ?? 0) + left * (p.status === "club" ? 0.9 : 0.3);
  const rate = last?.gp
    ? points(last) / last.gp
    : Math.max(0, (quality(p) - scoring.from) / scoring.span);
  const expected = t.kind === "games" ? games : (now ? points(now) : 0) + left * 0.9 * rate;
  return clamp(logistic((expected - t.target) / (t.target * 0.12 + 1)), 0.02, 0.98);
}
/** Terms that make sense for this pick in a trade where the given players go the other way. */
export function termChoices(
  l: League,
  k: Pick,
  from: string,
  to: string,
  players: string[],
  mode: "proposal" | "cpu" = "proposal",
): PickTerms[] {
  const season = conditionSeason(l),
    n = l.config.games,
    out: PickTerms[] = [];
  if (k.year <= season || (l.draft && k.year === l.season + 1)) return out;
  if (k.round === 1 && laterPick(l, k)?.owner === from)
    out.push({ kind: "lottery", subject: k.original, target: protectedPlaces(l) });
  out.push(
    { kind: "playoffs", subject: from, target: 1 },
    { kind: "playoffs", subject: to, target: 1 },
  );
  for (const id of players) {
    const p = l.players[id];
    out.push({ kind: "games", subject: id, target: Math.round(n * 0.7) });
    if (p.position === "G") continue;
    // Suggested terms are visible before any offer. Use recorded production,
    // never the private quality score. Keep CPU-generated contracts unchanged.
    const stats = l.stats[id];
    if (
      mode === "proposal" &&
      (!stats ||
        stats.season !== l.season ||
        stats.playoffs ||
        !Number.isSafeInteger(stats.gp) ||
        stats.gp < 8 ||
        !Number.isSafeInteger(stats.g) ||
        !Number.isSafeInteger(stats.a) ||
        stats.g < 0 ||
        stats.a < 0)
    )
      continue;
    const rate =
      mode === "cpu" ? (quality(p) - scoring.from) / scoring.span : points(stats) / stats.gp;
    out.push({
      kind: "points",
      subject: id,
      target: Math.max(5, Math.round((n * Math.max(0.15, rate)) / 5) * 5),
    });
  }
  return out;
}
export function badTerms(
  l: League,
  k: Pick,
  t: PickTerms,
  from: string,
  locked: Set<string>,
): string | null {
  if (!Number.isInteger(t.target) || t.target < 1) return "A condition needs a whole number.";
  if (t.kind === "lottery") {
    const later = laterPick(l, k);
    if (l.draft && k.year === l.season + 1) return "The draft order is already known.";
    if (t.target >= l.clubs.length) return "Too many places are protected.";
    if (!later || later.owner !== from || locked.has(later.id))
      return "A protected pick needs the same round a year later behind it.";
  } else if (k.year <= conditionSeason(l))
    return "That draft comes before the condition is settled.";
  if (t.kind === "playoffs" ? !clubOf(l, t.subject) : t.kind !== "lottery" && !l.players[t.subject])
    return "The condition is about someone who is not in the league.";
  return null;
}
export function addCondition(l: League, k: Pick, t: PickTerms, from: string, to: string) {
  l.conditions.push({
    ...t,
    id: "c" + ++l.serial,
    pick: k.id,
    from,
    to,
    season: t.kind === "lottery" ? k.year - 1 : conditionSeason(l),
    ...(t.kind === "lottery" && { otherwise: laterPick(l, k)!.id }),
  });
}
const label = (k: Pick) => `${k.year} round ${k.round} pick`;
/** Settles what is known at this point of the year. */
export function settleConditions(l: League, at: SettlementStage) {
  const due = (c: Condition) =>
    c.season <= l.season &&
    (at === "playoffs" ? c.kind === "playoffs" : at === "season" ? c.kind !== "lottery" : true);
  for (const c of l.conditions.filter(due)) {
    const k = pickOf(l, c.pick);
    const rank = c.kind === "lottery" && k ? (l.draft?.order.indexOf(k.original) ?? -1) + 1 : 0;
    const line = l.stats[c.subject];
    const observed =
      c.kind === "playoffs"
        ? Number(l.series.some((s) => s.clubs.includes(c.subject)))
        : c.kind === "lottery"
          ? rank || null
          : c.kind === "games"
            ? (line?.gp ?? 0)
            : line
              ? points(line)
              : 0;
    const met =
      observed !== null &&
      (c.kind === "lottery"
        ? observed > c.target
        : c.kind === "playoffs"
          ? observed === 1
          : observed >= c.target);
    const moves = met ? k : c.otherwise ? pickOf(l, c.otherwise) : undefined;
    if (moves) moves.owner = c.to;
    const text = moves
      ? `${clubName(clubOf(l, c.to))} get the ${label(moves)} from ${clubName(clubOf(l, c.from))}`
      : `${clubName(clubOf(l, c.from))} keep the ${k ? label(k) : "pick"}`;
    logConditionalSettlement(
      l,
      c,
      {
        stage: at,
        observed,
        conditionMet: met,
        protection:
          c.kind !== "lottery"
            ? null
            : observed === null
              ? "unknown"
              : met
                ? "cleared"
                : "exercised",
        originalOwnerId: k?.owner ?? null,
        ...(moves && { award: { pickId: moves.id, clubId: moves.owner } }),
      },
      `${text} (${termsText(l, c)})`,
    );
    if ([c.from, c.to].includes(l.user))
      tell(l, "Trade", "A condition is settled", `${text}, ${termsText(l, c)}.`);
  }
  l.conditions = l.conditions.filter((c) => !due(c));
}
