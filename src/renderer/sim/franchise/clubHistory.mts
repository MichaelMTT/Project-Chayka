import type { League, PastTrade } from "./types.mts";

/**
 * recordTrade always puts the then-controlled club first, even on an incoming offer.
 * Old saves either have this ordering or no archive. Never infer ownership from
 * today's roster. A club's original reports and notes stay in its own file.
 */
export const clubTradeReports = (l: League): PastTrade[] =>
  (l.pastTrades ?? []).filter((t) => t.clubs[0] === l.user);

/**
 * Public record across GM jobs. Player IDs describe the original exchange.
 * Pick IDs reflect the saved record at snapshot time. If protection rolls a pick over,
 * settlePicks replaces its ID and the original is no longer available.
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
        recordedSentPickIds: Object.freeze(t.picks[0].map((p) => p.id)),
        recordedReceivedPickIds: Object.freeze(t.picks[1].map((p) => p.id)),
      }),
    ),
  );
}
