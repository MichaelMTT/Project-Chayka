import type { League, PastTrade } from "./types.mts";

/**
 * recordTrade always puts the then-controlled club first, even on an incoming offer.
 * Old saves either have this ordering or no archive. Never infer ownership from
 * today's roster. A club's original reports and notes stay in its own file.
 */
export const clubTradeReports = (l: League): PastTrade[] =>
  (l.pastTrades ?? []).filter((t) => t.clubs[0] === l.user);

/**
 * Public record across GM jobs. Copy only the assets actually exchanged on the day.
 * Later pick resolutions, scout reports and private reasons belong to the full file.
 * This is historical evidence only, never an editable report or proof of authority.
 */
export function careerTradeHistory(l: League) {
  return Object.freeze(
    (l.pastTrades ?? []).map((t) =>
      Object.freeze({
        id: t.id,
        date: t.date,
        managedClubId: t.clubs[0],
        partnerId: t.clubs[1],
        sentPlayers: Object.freeze(t.players[0].map((p) => p.id)),
        receivedPlayers: Object.freeze(t.players[1].map((p) => p.id)),
        sentPicks: Object.freeze(t.picks[0].map((p) => p.id)),
        receivedPicks: Object.freeze(t.picks[1].map((p) => p.id)),
      }),
    ),
  );
}
