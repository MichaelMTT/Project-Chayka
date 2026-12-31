import { clubTradeReports } from "./clubHistory.mts";
import type { League, PastTrade, TradedPick } from "./types.mts";

type TradeLink = Pick<PastTrade, "id" | "date" | "clubs"> & {
  direction: "Earlier" | "Later";
  assets: string[];
};

const selectionLabel = (pick: TradedPick) =>
  `${pick.label} → ${pick.taken?.name || "drafted player"}`;

const originalKnown = (pick: TradedPick) => !pick.terms || !!pick.instead;

/** Links between saved reports. An intervening move may be missing from the archive. */
export function tradeLinks(l: League, root: PastTrade): TradeLink[] {
  // The archive is oldest first. Stable sorting preserves the order of same-day trades.
  const reports = clubTradeReports(l)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((report) => ({
      report,
      players: new Set(report.players.flat().map((p) => p.id)),
      picks: new Set(
        report.picks
          .flat()
          .filter(originalKnown)
          .map((p) => p.id),
      ),
      selections: new Set(report.picks.flat().flatMap((p) => (p.taken ? [p.taken.id] : []))),
    }));

  const index = reports.findIndex(({ report }) => report.id === root.id);
  if (index < 0) return [];

  const earlier = reports.slice(0, index).reverse();
  const later = reports.slice(index + 1);
  const links = new Map<string, TradeLink>();
  const add = (
    match: (typeof reports)[number] | undefined,
    direction: TradeLink["direction"],
    asset: string,
  ) => {
    if (!match) return;
    const { id, date, clubs } = match.report;
    const link = links.get(id);
    if (link) link.assets.push(asset);
    else links.set(id, { id, date, clubs: [...clubs], direction, assets: [asset] });
  };

  // Use the canonical report so a stale copy cannot contribute assets.
  const from = reports[index].report;
  for (const side of [0, 1] as const) {
    const withSide = (asset: string) => (side === 0 ? "Sent " : "Received ") + asset;
    for (const { id, name } of from.players[side]) {
      add(
        earlier.find((r) => r.players.has(id) || r.selections.has(id)),
        "Earlier",
        withSide(name),
      );
      add(
        later.find((r) => r.players.has(id)),
        "Later",
        withSide(name),
      );
    }
    for (const pick of from.picks[side]) {
      // Protection can replace the stored pick ID. Its saved selection remains evidence.
      const samePick = (r: (typeof reports)[number]) => originalKnown(pick) && r.picks.has(pick.id);
      add(earlier.find(samePick), "Earlier", withSide(pick.label));
      const next = later.find((r) => samePick(r) || (pick.taken && r.players.has(pick.taken.id)));
      if (next) add(next, "Later", withSide(samePick(next) ? pick.label : selectionLabel(pick)));
    }
  }

  return [...earlier, ...later].flatMap(({ report }) => {
    const link = links.get(report.id);
    return link ? [link] : [];
  });
}
