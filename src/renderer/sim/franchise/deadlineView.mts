import { offerLastDay, offersForClub } from "./agenda.mts";
import { addDays } from "./core.mts";
import { pickLabel } from "./draftInventory.mts";
import { transactionRows } from "./transactions.mts";
import type { League } from "./types.mts";

type Target = { key: string; name: string };

export function deadlineView(l: League) {
  const players = (ids: readonly string[]): Target[] =>
    [...new Set(ids)].flatMap((id) => {
      const player = l.players[id];
      return player?.clubId === l.user ? [{ key: "player/" + id, name: player.name }] : [];
    });
  const picks = new Map(
    l.picks.filter((pick) => pick.owner === l.user).map((pick) => [pick.id, pick]),
  );

  const offers = offersForClub(l)
    .filter((offer) => offer.date <= l.date && l.clubs.some((club) => club.id === offer.clubs[0]))
    .map((offer) => ({
      id: offer.id,
      club: offer.clubs[0],
      until: offerLastDay(l, offer),
      targets: [
        ...players(offer.players[1]),
        ...[...new Set(offer.picks[1])].flatMap((id) => {
          const pick = picks.get(id);
          return pick ? [{ key: "pick/" + id, name: pickLabel(l, pick) }] : [];
        }),
      ],
    }))
    .sort((a, b) => a.until.localeCompare(b.until));
  const bids = new Map<string, { name: string; clubs: Set<string> }>();
  for (const offer of offers)
    for (const { key, name } of offer.targets) {
      const target = bids.get(key) ?? { name, clubs: new Set<string>() };
      target.clubs.add(offer.club);
      bids.set(key, target);
    }
  const competition = [...bids].flatMap(([key, { name, clubs }]) =>
    clubs.size > 1 ? [{ key, name, count: clubs.size }] : [],
  );
  const since = addDays(l.date, -6);
  const completed = transactionRows(l).filter(
    (move) => move.kind === "Trade" && move.date >= since && move.date <= l.date,
  );
  return { offers, competition, listed: players(l.block), completed };
}
