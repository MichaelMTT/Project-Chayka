import { qualityOf } from "../../engine/curve.mts";
import { proKnowledge } from "../franchise/proKnowledge.mts";
import { roomAfter } from "../franchise/friends.mts";
import type { Deal, League } from "../franchise/types.mts";

/** Who on the user's team would mind a trade, before it is made */
export function Room({ l, d }: { l: League; d: Deal }) {
  const i = d.clubs.indexOf(l.user);
  if (i < 0) return null;
  const { lines } = roomAfter(l, l.user, d.players[i], d.players[1 - i], (p) => {
    const grade = proKnowledge(l, p)?.midpoint;
    return grade == null ? null : qualityOf(grade);
  });
  return lines.length ? (
    <p className="fx-muted">Estimated room reaction. {lines.join(" ")}</p>
  ) : null;
}
