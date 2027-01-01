import { clubOf, money } from "../franchise/core.mts";
import { termsText } from "../franchise/conditions.mts";
import { judge, needsWaivers, pickLabel } from "../franchise/market.mts";
import type { Deal, League } from "../franchise/types.mts";
import { askFirst } from "./store";

export function reviewTrade(
  l: League,
  d: Deal,
  origin: HTMLElement,
  run: () => unknown,
  proposal = false,
) {
  const v = judge(l, d);
  const side = d.clubs.indexOf(l.user);
  const assets = (i: number) =>
    [
      ...d.players[i].map(
        (id) =>
          l.players[id].name +
          (d.retain?.[id] ? " (" + Math.round(d.retain[id] * 100) + "% retained)" : ""),
      ),
      ...d.picks[i].map((id) => {
        const k = l.picks.find((x) => x.id === id);
        return (
          (k ? pickLabel(l, k) : "Draft pick") +
          (d.terms?.[id] ? " (" + termsText(l, d.terms[id]) + ")" : "")
        );
      }),
    ].join(", ") || "Nothing";
  const caps = v.caps[side];
  const moves = Object.entries(d.moves ?? {}).map(
    ([id, to]) =>
      l.players[id].name +
      (to === "minors"
        ? needsWaivers(l, l.players[id])
          ? " must clear waivers and could be claimed"
          : " to the AHL"
        : " to the NHL"),
  );
  askFirst(
    {
      text: [
        proposal
          ? "Submit this offer to " +
            clubOf(l, d.clubs[1 - side]).nickname +
            "? If accepted, the trade is final."
          : "Trade with " + clubOf(l, d.clubs[1 - side]).nickname + "? This cannot be undone.",
        "You send • " + assets(side),
        "You receive • " + assets(1 - side),
        ...moves,
        caps &&
          "Cap space " +
            money(caps.before.space) +
            " → " +
            money(caps.after.space) +
            "   |   Roster " +
            caps.before.count +
            " → " +
            caps.after.count,
      ]
        .filter(Boolean)
        .join("\n"),
      yes: proposal ? "Submit offer" : "Confirm trade",
      run,
    },
    origin,
  );
}
