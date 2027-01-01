import { addDays } from "./core.mts";
import type { League, Deal } from "./types.mts";

/** Order and serials have no value. Preserve each asset's actual conditions. */
export function proposalKey(d: Deal) {
  return JSON.stringify(
    d.clubs.map((club, i) => [
      club,
      [...d.players[i]].sort().map((id) => [id, d.retain?.[id] ?? 0, d.moves?.[id] ?? null]),
      [...d.picks[i]].sort().map((id) => {
        const t = d.terms?.[id];
        return [id, t && [t.kind, t.subject, t.target]];
      }),
    ]),
  );
}

export function closeOffers(l: League, closed: Deal[]) {
  return [...closed, ...(l.closedOffers ?? [])].filter(
    (o) => o.clubs[1] === l.user && o.date > addDays(l.date, -90),
  );
}

export function cooling(l: League, buyer: string, id: string) {
  const recent = addDays(l.date, -28);
  const seen = (l.closedOffers ?? []).filter(
    (o) => o.clubs[1] === l.user && o.date > recent && o.players[1].includes(id),
  );
  if (seen.some((o) => o.clubs[0] === buyer)) return true;
  if (
    l.offers.some(
      (o) =>
        o.clubs[1] === l.user &&
        o.clubs[0] === buyer &&
        o.date > addDays(l.date, -7) &&
        o.players[1].includes(id),
    )
  )
    return true;
  // A second club can pursue the same player. Don't keep flooding the GM.
  return (
    new Set(
      [...seen, ...l.offers]
        .filter(
          (o) =>
            o.clubs[1] === l.user && o.date > addDays(l.date, -14) && o.players[1].includes(id),
        )
        .map((o) => o.clubs[0]),
    ).size >= 2
  );
}

export function repeatedProposal(l: League, d: Deal) {
  const key = proposalKey(d);
  return (
    d.players[1].some((id) => cooling(l, d.clubs[0], id)) ||
    [...l.offers, ...(l.closedOffers ?? [])].some(
      (o) => o.date > addDays(l.date, -90) && proposalKey(o) === key,
    )
  );
}
