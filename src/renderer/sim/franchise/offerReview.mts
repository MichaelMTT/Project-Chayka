import { closeOffers } from "./offerCooldown.mts";
import { offerLastDay } from "./agenda.mts";
import { trade } from "./market.mts";
import type { Deal, League } from "./types.mts";

/** The rendered decision expires with its league snapshot, including a reload or
 * a return to the same club. Neither a stale league nor the UI's terms are
 * ever submitted to the market. A newly rendered review uses the fresh offer. */
export function reviewOffer(shown: League, deal: Deal) {
  const terms = JSON.stringify(deal),
    id = deal.id,
    user = shown.user,
    slot = shown.id;
  return (l: League, choice: "accept" | "decline") => {
    const matches = l.offers.filter((o) => o.id === id),
      current = matches[0];
    if (
      l !== shown ||
      l.level ||
      l.id !== slot ||
      l.user !== user ||
      matches.length !== 1 ||
      current.clubs[1] !== l.user ||
      current.clubs[0] === l.user ||
      current.date > l.date ||
      offerLastDay(l, current) < l.date ||
      JSON.stringify(current) !== terms
    )
      throw Error("This offer is no longer current. Check the offers to your club.");
    if (choice === "accept") return trade(l, current, false);
    if (choice === "decline")
      return {
        ...l,
        closedOffers: closeOffers(l, [current]),
        offers: l.offers.filter((o) => o !== current),
      };
    throw Error("Choose whether to accept or decline the offer.");
  };
}
